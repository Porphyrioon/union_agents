package protocol

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestAssetLedgerEntryFixturesMatchSchema(t *testing.T) {
	tests := []struct {
		name  string
		valid bool
	}{
		{name: "valid-entry.json", valid: true},
		{name: "missing-required-field.json", valid: false},
		{name: "bad-hash-format.json", valid: false},
		{name: "bad-privacy-enum.json", valid: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			data := readFixture(t, tt.name)
			result, err := ValidateAssetLedgerEntryJSON(data)
			if err != nil {
				t.Fatalf("validate fixture: %v", err)
			}
			if result.Valid() != tt.valid {
				t.Fatalf("valid=%v, want %v, errors=%v", result.Valid(), tt.valid, result.Errors())
			}
		})
	}
}

func TestAssetLedgerEntryRoundTrip(t *testing.T) {
	data := readFixture(t, "valid-entry.json")
	result, err := ValidateAssetLedgerEntryJSON(data)
	if err != nil {
		t.Fatalf("validate fixture: %v", err)
	}
	if !result.Valid() {
		t.Fatalf("fixture should be valid: %v", result.Errors())
	}

	entry, err := DecodeAssetLedgerEntry(data)
	if err != nil {
		t.Fatalf("decode fixture: %v", err)
	}

	encoded, err := json.Marshal(entry)
	if err != nil {
		t.Fatalf("marshal entry: %v", err)
	}

	roundTripResult, err := ValidateAssetLedgerEntryJSON(encoded)
	if err != nil {
		t.Fatalf("validate round trip: %v", err)
	}
	if !roundTripResult.Valid() {
		t.Fatalf("round trip should be valid: %v", roundTripResult.Errors())
	}
}

func readFixture(t *testing.T, name string) []byte {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("testdata", "fixtures", name))
	if err != nil {
		t.Fatalf("read fixture %s: %v", name, err)
	}
	return data
}
