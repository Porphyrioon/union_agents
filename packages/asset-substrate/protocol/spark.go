package protocol

import (
	"errors"
	"sync"
	"time"
)

// ── Spark Protocol ──────────────────────────────────────────────────
//
// Spark Protocol defines the spark.recall operation: recalling a
// thinking spark (insight) based on a context query.

// Spark represents a single thinking spark (insight/recall).
type Spark struct {
	ID        string    `json:"id"`
	Context   string    `json:"context"`
	Insight   string    `json:"insight"`
	CreatedAt time.Time `json:"created_at"`
	Score     float64   `json:"score,omitempty"` // relevance score 0.0-1.0
}

// SparkStore is the interface for spark.recall.
type SparkStore interface {
	Recall(context string) (*Spark, error)
}

// ── Errors ─────────────────────────────────────────────────────────

var (
	ErrSparkNotFound = errors.New("protocol: no spark found for context")
)

// ── In-Memory Spark Store ──────────────────────────────────────────

// MemSparkStore is an in-memory implementation for testing.
type MemSparkStore struct {
	mu      sync.RWMutex
	sparks  []Spark
}

func NewMemSparkStore() *MemSparkStore {
	return &MemSparkStore{sparks: make([]Spark, 0)}
}

func (s *MemSparkStore) Recall(context string) (*Spark, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	// Simple keyword-match recall for testing
	for i := len(s.sparks) - 1; i >= 0; i-- {
		if s.sparks[i].Context == context {
			return &s.sparks[i], nil
		}
	}
	return nil, ErrSparkNotFound
}

func (s *MemSparkStore) Put(spark Spark) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sparks = append(s.sparks, spark)
}
