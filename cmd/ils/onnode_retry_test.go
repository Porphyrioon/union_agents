package main

import (
	"errors"
	"testing"
	"time"
)

// Step 4 / spec §5.4: bounded retry + fallback. The headline guarantee is
// "永不无限 spin" — an operation that keeps failing must stop after a
// bounded number of attempts, try a fallback, and if that also fails return a
// clear error. No infinite loops anywhere in the apply path.

// TestBoundedRetrySucceedsOnTransientFailure: a transient failure (succeeds on
// the 2nd attempt) is retried within bounds and returns success. This is the
// self-heal path — spec §5.4 "on-node agent 先本地自愈（重试瞬断）".
func TestBoundedRetrySucceedsOnTransientFailure(t *testing.T) {
	calls := 0
	op := func() error {
		calls++
		if calls < 2 {
			return errors.New("transient connection refused")
		}
		return nil
	}
	policy := RetryPolicy{Attempts: 3, Backoff: time.Millisecond}
	err := BoundedRetry(op, policy)
	if err != nil {
		t.Fatalf("expected success after retry, got %v", err)
	}
	if calls != 2 {
		t.Errorf("expected 2 calls (1 fail + 1 success), got %d", calls)
	}
}

// TestBoundedRetryGivesUpAfterAttemptsAndTriesFallback: when the primary op
// exhausts retries, the fallback is attempted. If the fallback succeeds, the
// whole step succeeds (spec §5.4 "fallback（换镜像源）"). If the fallback also
// fails, the step fails with a clear reason — never infinite.
func TestBoundedRetryGivesUpAfterAttemptsAndTriesFallback(t *testing.T) {
	primaryCalls := 0
	primary := func() error {
		primaryCalls++
		return errors.New("image pull: registry timeout")
	}
	fallbackCalled := false
	fallback := func() error {
		fallbackCalled = true
		return nil // fallback (mirror source) works
	}
	policy := RetryPolicy{Attempts: 2, Backoff: time.Millisecond}
	err := BoundedRetryWithFallback(primary, fallback, policy)
	if err != nil {
		t.Fatalf("fallback should have succeeded, got %v", err)
	}
	if primaryCalls != 2 {
		t.Errorf("expected primary to be tried 2x then give up, got %d", primaryCalls)
	}
	if !fallbackCalled {
		t.Error("fallback was not called after primary exhausted")
	}
}

// TestBoundedRetryFailsWhenBothPrimaryAndFallbackFail: the deadlock-killing
// case. If primary fails N times AND fallback fails, return a clear error
// immediately — do NOT loop forever retrying.
func TestBoundedRetryFailsWhenBothPrimaryAndFallbackFail(t *testing.T) {
	primaryCalls := 0
	primary := func() error {
		primaryCalls++
		return errors.New("primary: timeout")
	}
	fallbackCalls := 0
	fallback := func() error {
		fallbackCalls++
		return errors.New("fallback: also timeout")
	}
	policy := RetryPolicy{Attempts: 3, Backoff: time.Millisecond}
	start := time.Now()
	err := BoundedRetryWithFallback(primary, fallback, policy)
	elapsed := time.Since(start)
	if err == nil {
		t.Fatal("expected error when both primary and fallback fail, got nil")
	}
	// Bounded: with 3 attempts + backoff of ~ms each + 1 fallback, total must
	// be well under a few seconds. If it were unbounded this would hang.
	if elapsed > 2*time.Second {
		t.Errorf("retry took %v, expected bounded to sub-2s — looks unbounded", elapsed)
	}
	if primaryCalls != 3 {
		t.Errorf("expected primary tried exactly 3 times, got %d", primaryCalls)
	}
	if fallbackCalls != 1 {
		t.Errorf("expected fallback tried exactly once, got %d", fallbackCalls)
	}
	if !containsStr(err.Error(), "primary") || !containsStr(err.Error(), "fallback") {
		t.Errorf("error %q should mention both primary and fallback reasons", err.Error())
	}
}

// TestBoundedRetryRespectsAttemptCapEvenIfAlwaysFailing: defensive — confirms
// the policy cap is the actual bound, not "tries forever". With Attempts=2
// and an always-failing op + no fallback, exactly 2 calls happen then error.
func TestBoundedRetryRespectsAttemptCapEvenIfAlwaysFailing(t *testing.T) {
	calls := 0
	op := func() error {
		calls++
		return errors.New("nope")
	}
	policy := RetryPolicy{Attempts: 2, Backoff: time.Millisecond}
	err := BoundedRetry(op, policy)
	if err == nil {
		t.Fatal("expected error, got nil")
	}
	if calls != 2 {
		t.Errorf("expected exactly 2 attempts (the cap), got %d", calls)
	}
}
