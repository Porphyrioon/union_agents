// Package protocol provides the minimal op subsets for the four protocols:
// Asset, Memory, Spark, and Seat.
package protocol

import (
	"errors"
	"time"
)

// ── Asset Protocol ──────────────────────────────────────────────────
//
// Asset Protocol defines the vault.read operation: retrieving an asset
// ledger entry by its ID.

// AssetType enumerates the supported asset types.
type AssetType string

const (
	AssetCredential    AssetType = "credential"
	AssetIdentity      AssetType = "identity"
	AssetPolicy        AssetType = "policy"
	AssetDocument      AssetType = "document"
	AssetMemoryNote    AssetType = "memory-note"
)

// AssetLedgerEntry is a minimal asset ledger entry.
type AssetLedgerEntry struct {
	AssetID     string    `json:"asset_id"`
	AssetType   AssetType `json:"asset_type"`
	Title       string    `json:"title"`
	Owner       string    `json:"owner"`
	ContentHash string    `json:"content_hash"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// AssetStore is the interface for vault.read.
type AssetStore interface {
	Read(assetID string) (*AssetLedgerEntry, error)
}

// ── Errors ─────────────────────────────────────────────────────────

var (
	ErrAssetNotFound = errors.New("protocol: asset not found")
)

// ── In-Memory Asset Store ───────────────────────────────────────────

// MemAssetStore is an in-memory implementation for testing.
type MemAssetStore struct {
	assets map[string]*AssetLedgerEntry
}

func NewMemAssetStore() *MemAssetStore {
	return &MemAssetStore{assets: make(map[string]*AssetLedgerEntry)}
}

func (s *MemAssetStore) Read(assetID string) (*AssetLedgerEntry, error) {
	a, ok := s.assets[assetID]
	if !ok {
		return nil, ErrAssetNotFound
	}
	return a, nil
}

func (s *MemAssetStore) Put(entry *AssetLedgerEntry) {
	s.assets[entry.AssetID] = entry
}
