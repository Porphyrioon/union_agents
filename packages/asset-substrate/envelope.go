package substrate

import (
	"encoding/json"
	"errors"
	"fmt"
)

// ── Errors ─────────────────────────────────────────────────────────

var (
	// ErrEntryNotFound is returned when GetByHash returns nil (no matching entry).
	ErrEntryNotFound = errors.New("substrate: audit entry not found")
	// ErrHashMismatch is returned when an entry's hash fails verification.
	ErrHashMismatch = errors.New("substrate: hash chain verification failed")
)

// ── Store Interface ────────────────────────────────────────────────

// Store abstracts the audit-entry persistence layer so WriteAsset/ReadAsset
// work against both *PGStore (real Postgres) and in-memory test doubles.
type Store interface {
	Append(eventType, actor, target, summary string, data []byte) (*AuditEntry, error)
	GetByHash(hash string) (*AuditEntry, error)
}

// ── Asset Envelope ─────────────────────────────────────────────────
//
// WriteAsset and ReadAsset tie together encryption (crypto.go), audit
// chain recording (audit.go), and persistence (pgmeta.go / Store interface)
// into the minimal vault.write / vault.read single-op substrate.

// WriteAsset encrypts plaintext, serializes the EncryptedPayload, and appends
// it as an "asset.write" audit entry via the Store. It returns the audit entry
// whose Hash field can be used to read the asset back with ReadAsset.
func WriteAsset(store Store, key []byte, keyID string, actor string, target string, plaintext []byte) (*AuditEntry, error) {
	payload, err := Encrypt(plaintext, key, keyID)
	if err != nil {
		return nil, fmt.Errorf("substrate: write asset encrypt: %w", err)
	}

	data, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("substrate: write asset marshal: %w", err)
	}

	entry, err := store.Append("asset.write", actor, target, "Asset written", data)
	if err != nil {
		return nil, fmt.Errorf("substrate: write asset append: %w", err)
	}

	return entry, nil
}

// ReadAsset retrieves an audit entry by hash, verifies the hash chain
// integrity, and decrypts the payload to recover the original plaintext.
//
// Errors:
//   - ErrEntryNotFound if no entry matches the hash
//   - ErrHashMismatch if the entry's stored hash does not match recomputed hash
//   - ErrDecryptFailed (from crypto.go) if the key is wrong or data is corrupted
func ReadAsset(store Store, key []byte, hash string) ([]byte, error) {
	entry, err := store.GetByHash(hash)
	if err != nil {
		return nil, fmt.Errorf("substrate: read asset get: %w", err)
	}
	if entry == nil {
		return nil, ErrEntryNotFound
	}

	if !entry.VerifyHash() {
		return nil, ErrHashMismatch
	}

	var payload EncryptedPayload
	if err := json.Unmarshal(entry.Data, &payload); err != nil {
		return nil, fmt.Errorf("substrate: read asset unmarshal: %w", err)
	}

	plaintext, err := Decrypt(&payload, key)
	if err != nil {
		return nil, fmt.Errorf("substrate: read asset decrypt: %w", err)
	}

	return plaintext, nil
}
