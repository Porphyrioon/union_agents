package main

import (
	"fmt"
	"time"
)

// onnode_retry.go — spec §5.4 bounded retry + fallback.
//
// Every mutating step in the apply path that can fail transiently (image pull,
// DB connect, systemd reload) is wrapped in BoundedRetry / BoundedRetryWithFallback.
// The hard guarantee: an operation that keeps failing stops after a bounded
// number of attempts, tries one fallback, and if that also fails returns a
// clear error. Never infinite spin. The on-node agent self-heals transient
// failures locally (retry); only persistent failures bubble up as a status
// card for the operator.

// RetryPolicy bounds a retry loop. Attempts is the total tries of the primary
// op (including the first). Backoff is the sleep between attempts — kept
// constant for simplicity (the spec asks for bounded, not exponential; we
// avoid speculative backoff curves).
type RetryPolicy struct {
	Attempts int
	Backoff  time.Duration
}

// DefaultRetryPolicy is the apply path's default bound. Tight enough that a
// stuck node reports within seconds, loose enough to ride out a transient
// hiccup. Operators with a flaky link can override via env (not wired yet —
// YAGNI until a real need appears).
func DefaultRetryPolicy() RetryPolicy {
	return RetryPolicy{Attempts: 3, Backoff: 2 * time.Second}
}

// BoundedRetry runs op up to policy.Attempts times, sleeping Backoff between
// tries. Returns nil on first success, or the last error after the cap.
// Never loops forever.
func BoundedRetry(op func() error, policy RetryPolicy) error {
	if policy.Attempts < 1 {
		policy.Attempts = 1
	}
	var lastErr error
	for i := 0; i < policy.Attempts; i++ {
		if i > 0 && policy.Backoff > 0 {
			time.Sleep(policy.Backoff)
		}
		lastErr = op()
		if lastErr == nil {
			return nil
		}
	}
	return lastErr
}

// BoundedRetryWithFallback runs the primary op under the retry policy. If the
// primary exhausts its attempts, the fallback is tried once. Success of
// either returns nil; only if both fail is an error returned — and that error
// names both the primary and fallback reasons so the status card is actionable.
func BoundedRetryWithFallback(primary, fallback func() error, policy RetryPolicy) error {
	primaryErr := BoundedRetry(primary, policy)
	if primaryErr == nil {
		return nil
	}
	if fallback == nil {
		return primaryErr
	}
	if fbErr := fallback(); fbErr == nil {
		return nil
	} else {
		return fmt.Errorf("primary failed after %d attempts: %v; fallback also failed: %v", policy.Attempts, primaryErr, fbErr)
	}
}
