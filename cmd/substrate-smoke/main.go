// substrate-smoke performs a WriteAsset → ReadAsset round-trip against
// a real PostgreSQL database, validating the full encryption + audit chain
// + persistence pipeline end-to-end.
//
// Usage:
//
//	set SUBSTRATE_DSN=postgres://user:pass@host:5432/db
//	go run ./cmd/substrate-smoke/
//
// The connection string is never printed; placeholder notation is used in output.
package main

import (
	"bytes"
	"database/sql"
	"fmt"
	"os"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate"
)

func main() {
	dsn := os.Getenv("SUBSTRATE_DSN")
	if dsn == "" {
		fmt.Fprintln(os.Stderr, "FATAL: SUBSTRATE_DSN environment variable is not set")
		fmt.Fprintln(os.Stderr, "Usage: set SUBSTRATE_DSN=postgres://user:pass@host:5432/db && substrate-smoke")
		os.Exit(1)
	}

	// ── Connect ──────────────────────────────────────────────────
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		fmt.Fprintf(os.Stderr, "FATAL: failed to open database: %v\n", err)
		os.Exit(1)
	}
	defer db.Close()

	if err := db.Ping(); err != nil {
		fmt.Fprintf(os.Stderr, "FATAL: failed to ping database: %v\n", err)
		os.Exit(1)
	}
	fmt.Println("[smoke] connected to PostgreSQL (DSN=<redacted>)")

	// ── Init PGStore ─────────────────────────────────────────────
	store, err := substrate.NewPGStore(db)
	if err != nil {
		fmt.Fprintf(os.Stderr, "FATAL: NewPGStore: %v\n", err)
		os.Exit(1)
	}
	fmt.Println("[smoke] PGStore ready (schema ensured)")

	// ── Generate key ─────────────────────────────────────────────
	passphrase := fmt.Sprintf("smoke-test-%d", time.Now().UnixNano())
	key := substrate.DeriveKey(passphrase)
	keyID := "smoke-key-001"
	fmt.Printf("[smoke] key derived (passphrase=<redacted>, keyID=%s)\n", keyID)

	// ── WriteAsset ───────────────────────────────────────────────
	plaintext := []byte("smoke-test: hello from asset-substrate envelope at " + time.Now().UTC().Format(time.RFC3339))
	entry, err := substrate.WriteAsset(store, key, keyID, "smoke-actor", "smoke-target", plaintext)
	if err != nil {
		fmt.Fprintf(os.Stderr, "FATAL: WriteAsset: %v\n", err)
		os.Exit(1)
	}
	fmt.Printf("[smoke] WriteAsset OK: index=%d hash=%s\n", entry.Index, entry.Hash)

	// ── ReadAsset ────────────────────────────────────────────────
	got, err := substrate.ReadAsset(store, key, entry.Hash)
	if err != nil {
		fmt.Fprintf(os.Stderr, "FATAL: ReadAsset: %v\n", err)
		os.Exit(1)
	}

	if !bytes.Equal(got, plaintext) {
		fmt.Fprintf(os.Stderr, "FATAL: round-trip mismatch!\n  wrote: %s\n  read:  %s\n", string(plaintext), string(got))
		os.Exit(1)
	}

	fmt.Println("[smoke] ReadAsset OK: plaintext matches")
	fmt.Println("[smoke] === WriteAsset → ReadAsset round-trip PASSED ===")
	fmt.Printf("[smoke] wrote %d bytes, read %d bytes, hash verified\n", len(plaintext), len(got))
}
