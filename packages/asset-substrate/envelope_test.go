package substrate

import (
	"bytes"
	"errors"
	"testing"
)

// ── Memory Store (test double) ─────────────────────────────────────

// memoryStore implements Store backed by AuditChain for in-memory testing.
type memoryStore struct {
	chain *AuditChain
}

func newMemoryStore() *memoryStore {
	return &memoryStore{chain: NewAuditChain()}
}

// Append delegates to AuditChain.Append and returns a pointer.
func (ms *memoryStore) Append(eventType, actor, target, summary string, data []byte) (*AuditEntry, error) {
	entry := ms.chain.Append(eventType, actor, target, summary, data)
	return &entry, nil
}

// GetByHash scans the chain for an entry with the given hash.
// Returns (nil, nil) when no match is found (same contract as PGStore).
func (ms *memoryStore) GetByHash(hash string) (*AuditEntry, error) {
	for i := range ms.chain.entries {
		if ms.chain.entries[i].Hash == hash {
			return &ms.chain.entries[i], nil
		}
	}
	return nil, nil
}

// tamper overwrites an entry's Data field without recomputing the hash,
// simulating tampered storage.
func (ms *memoryStore) tamper(index int) {
	if index >= 0 && index < len(ms.chain.entries) {
		ms.chain.entries[index].Data = []byte("tampered!")
	}
}

// entry returns a pointer to the entry at the given index (for convenience).
func (ms *memoryStore) entry(index int) *AuditEntry {
	if index >= 0 && index < len(ms.chain.entries) {
		return &ms.chain.entries[index]
	}
	return nil
}

// ── Tests ──────────────────────────────────────────────────────────

func TestWriteRead_RoundTrip(t *testing.T) {
	t.Parallel()

	store := newMemoryStore()
	key := DeriveKey("round-trip-test-key")
	plaintext := []byte("Hello, Asset Substrate envelope!")

	entry, err := WriteAsset(store, key, "key-001", "alice", "asset-001", plaintext)
	if err != nil {
		t.Fatalf("WriteAsset failed: %v", err)
	}
	if entry == nil {
		t.Fatal("expected non-nil entry from WriteAsset")
	}
	if entry.Hash == "" {
		t.Fatal("entry hash is empty")
	}

	// Read back using the returned hash
	got, err := ReadAsset(store, key, entry.Hash)
	if err != nil {
		t.Fatalf("ReadAsset failed: %v", err)
	}

	if !bytes.Equal(got, plaintext) {
		t.Errorf("round-trip mismatch:\n  want: %s\n  got:  %s", string(plaintext), string(got))
	}
}

func TestRead_HashMismatch(t *testing.T) {
	t.Parallel()

	store := newMemoryStore()
	key := DeriveKey("hash-mismatch-test-key")
	plaintext := []byte("data that will be tampered")

	entry, err := WriteAsset(store, key, "key-001", "bob", "asset-002", plaintext)
	if err != nil {
		t.Fatalf("WriteAsset failed: %v", err)
	}

	// Tamper with the stored entry's data (simulate storage corruption)
	store.tamper(0)

	// ReadAsset must detect the hash mismatch
	_, err = ReadAsset(store, key, entry.Hash)
	if err == nil {
		t.Fatal("expected error for tampered hash, got nil")
	}
	if !errors.Is(err, ErrHashMismatch) {
		t.Errorf("expected ErrHashMismatch, got %v", err)
	}
}

func TestRead_WrongKey(t *testing.T) {
	t.Parallel()

	store := newMemoryStore()
	correctKey := DeriveKey("correct-key")
	wrongKey := DeriveKey("wrong-key")
	plaintext := []byte("secret data")

	entry, err := WriteAsset(store, correctKey, "key-001", "carol", "asset-003", plaintext)
	if err != nil {
		t.Fatalf("WriteAsset failed: %v", err)
	}

	// Read with wrong key must fail
	_, err = ReadAsset(store, wrongKey, entry.Hash)
	if err == nil {
		t.Fatal("expected error for wrong key, got nil")
	}
	if !errors.Is(err, ErrDecryptFailed) {
		t.Errorf("expected ErrDecryptFailed, got %v", err)
	}
}

func TestRead_NotFound(t *testing.T) {
	t.Parallel()

	store := newMemoryStore()
	key := DeriveKey("notfound-test-key")

	// Non-existent hash
	_, err := ReadAsset(store, key, "0000000000000000000000000000000000000000000000000000000000000000")
	if err == nil {
		t.Fatal("expected error for non-existent hash, got nil")
	}
	if !errors.Is(err, ErrEntryNotFound) {
		t.Errorf("expected ErrEntryNotFound, got %v", err)
	}
}
