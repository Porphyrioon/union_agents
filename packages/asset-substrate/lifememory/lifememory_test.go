package lifememory

import (
	"testing"
	"time"
)

func fixtureNodes() []*MemoryNode {
	return []*MemoryNode{
		{ID: "mem-001", Title: "Wedding Anniversary", Content: "June 22", Tags: []string{"anniversary", "family", "important"}},
		{ID: "mem-002", Title: "Birthday", Content: "Alice's birthday is March 15", Tags: []string{"birthday", "family", "important"}},
		{ID: "mem-003", Title: "Dog's Name", Content: "Our dog is named Max", Tags: []string{"pet", "family"}},
		{ID: "mem-004", Title: "Home Address", Content: "123 Main St", Tags: []string{"home", "important"}},
		{ID: "mem-005", Title: "Work Email", Content: "alice@company.com", Tags: []string{"work", "contact"}},
		{ID: "mem-006", Title: "Passport Number", Content: "AB123456", Tags: []string{"document", "important", "travel"}},
		{ID: "mem-007", Title: "Insurance Policy", Content: "Policy #XYZ-789", Tags: []string{"insurance", "document", "important"}},
		{ID: "mem-008", Title: "Favorite Restaurant", Content: "The Italian Place", Tags: []string{"food", "favorite"}},
		{ID: "mem-009", Title: "Gym Membership", Content: "Monthly pass at FitClub", Tags: []string{"health", "membership"}},
		{ID: "mem-010", Title: "Car License Plate", Content: "ABC-1234", Tags: []string{"vehicle", "document"}},
	}
}

func TestInsertAndGetByID(t *testing.T) {
	s := NewMemStore()
	node := &MemoryNode{ID: "mem-001", Title: "Test", Content: "Test content", Tags: []string{"test"}}

	if err := s.Insert(node); err != nil {
		t.Fatalf("Insert: %v", err)
	}

	got, err := s.GetByID("mem-001")
	if err != nil {
		t.Fatalf("GetByID: %v", err)
	}
	if got.Title != "Test" {
		t.Errorf("title: got %s, want Test", got.Title)
	}
	if got.CreatedAt.IsZero() {
		t.Error("CreatedAt should be set")
	}

	_, err = s.GetByID("nonexistent")
	if err != ErrNodeNotFound {
		t.Errorf("expected ErrNodeNotFound, got %v", err)
	}
}

func TestInsertWithoutID(t *testing.T) {
	s := NewMemStore()
	err := s.Insert(&MemoryNode{Title: "No ID", Content: "test", Tags: []string{"test"}})
	if err == nil {
		t.Error("expected error for empty ID")
	}
}

func TestInsert10FixturesAndQueryByTag(t *testing.T) {
	s := NewMemStore()
	nodes := fixtureNodes()

	for _, n := range nodes {
		if err := s.Insert(n); err != nil {
			t.Fatalf("Insert %s: %v", n.ID, err)
		}
	}

	// Verify count
	count, err := s.Count()
	if err != nil {
		t.Fatalf("Count: %v", err)
	}
	if count != 10 {
		t.Errorf("expected 10 nodes, got %d", count)
	}

	// Query by single tag: "important"
	important, err := s.QueryByTag("important")
	if err != nil {
		t.Fatalf("QueryByTag(important): %v", err)
	}
	if len(important) != 5 {
		t.Errorf("expected 5 nodes with tag 'important', got %d", len(important))
	}

	// Verify all returned nodes have the tag
	for _, n := range important {
		if !hasTag(n.Tags, "important") {
			t.Errorf("node %s should have tag 'important', got %v", n.ID, n.Tags)
		}
	}

	// Query by tag: "family"
	family, err := s.QueryByTag("family")
	if err != nil {
		t.Fatalf("QueryByTag(family): %v", err)
	}
	if len(family) != 3 {
		t.Errorf("expected 3 nodes with tag 'family', got %d", len(family))
	}

	// Query by tag: "document"
	doc, err := s.QueryByTag("document")
	if err != nil {
		t.Fatalf("QueryByTag(document): %v", err)
	}
	if len(doc) != 3 {
		t.Errorf("expected 3 nodes with tag 'document', got %d", len(doc))
	}

	// Query by nonexistent tag
	empty, err := s.QueryByTag("nonexistent")
	if err != nil {
		t.Fatalf("QueryByTag(nonexistent): %v", err)
	}
	if len(empty) != 0 {
		t.Errorf("expected 0 nodes, got %d", len(empty))
	}
}

func TestQueryByTagsANDLogic(t *testing.T) {
	s := NewMemStore()
	for _, n := range fixtureNodes() {
		if err := s.Insert(n); err != nil {
			t.Fatalf("Insert %s: %v", n.ID, err)
		}
	}

	// AND query: nodes with BOTH "family" AND "important"
	result, err := s.QueryByTags([]string{"family", "important"})
	if err != nil {
		t.Fatalf("QueryByTags: %v", err)
	}
	// mem-001 (anniversary) and mem-002 (birthday) have both
	if len(result) != 2 {
		t.Errorf("expected 2 nodes with family+important, got %d", len(result))
	}
	for _, n := range result {
		if n.ID != "mem-001" && n.ID != "mem-002" {
			t.Errorf("unexpected node in result: %s", n.ID)
		}
	}

	// AND query: "family" + "pet" -> only mem-003
	result2, err := s.QueryByTags([]string{"family", "pet"})
	if err != nil {
		t.Fatalf("QueryByTags: %v", err)
	}
	if len(result2) != 1 || result2[0].ID != "mem-003" {
		t.Errorf("expected 1 node (mem-003), got %d", len(result2))
	}

	// Three-tag AND: "important" + "document" + "insurance" -> mem-007
	result3, err := s.QueryByTags([]string{"important", "document", "insurance"})
	if err != nil {
		t.Fatalf("QueryByTags: %v", err)
	}
	if len(result3) != 1 || result3[0].ID != "mem-007" {
		t.Errorf("expected 1 node (mem-007), got %d", len(result3))
	}
}

func TestDelete(t *testing.T) {
	s := NewMemStore()
	s.Insert(&MemoryNode{ID: "del-001", Title: "To Delete", Content: "bye", Tags: []string{"temp"}})

	// Verify it exists
	count, _ := s.Count()
	if count != 1 {
		t.Fatalf("expected 1 before delete, got %d", count)
	}

	// Delete
	if err := s.Delete("del-001"); err != nil {
		t.Fatalf("Delete: %v", err)
	}

	// Verify gone
	_, err := s.GetByID("del-001")
	if err != ErrNodeNotFound {
		t.Errorf("expected ErrNodeNotFound after delete")
	}

	count, _ = s.Count()
	if count != 0 {
		t.Errorf("expected 0 after delete, got %d", count)
	}

	// Delete nonexistent
	err = s.Delete("nonexistent")
	if err != ErrNodeNotFound {
		t.Errorf("expected ErrNodeNotFound for nonexistent delete")
	}
}

func TestEmptyStore(t *testing.T) {
	s := NewMemStore()
	count, _ := s.Count()
	if count != 0 {
		t.Errorf("expected empty store, got %d", count)
	}

	nodes, err := s.QueryByTag("anything")
	if err != nil {
		t.Fatalf("QueryByTag on empty: %v", err)
	}
	if len(nodes) != 0 {
		t.Errorf("expected 0 from empty query, got %d", len(nodes))
	}
}

func TestNodeWithMultipleTags(t *testing.T) {
	s := NewMemStore()
	s.Insert(&MemoryNode{ID: "multi", Title: "Many Tags", Content: "test", Tags: []string{"a", "b", "c", "d", "e"}})

	for _, tag := range []string{"a", "b", "c", "d", "e"} {
		nodes, err := s.QueryByTag(tag)
		if err != nil {
			t.Fatalf("QueryByTag(%s): %v", tag, err)
		}
		if len(nodes) != 1 {
			t.Errorf("expected 1 node for tag %s, got %d", tag, len(nodes))
		}
	}

	// AND query with all 5 tags
	nodes, err := s.QueryByTags([]string{"a", "b", "c", "d", "e"})
	if err != nil {
		t.Fatalf("QueryByTags: %v", err)
	}
	if len(nodes) != 1 {
		t.Errorf("expected 1 node matching all 5 tags, got %d", len(nodes))
	}
}

// ── Tombstone / soft-delete tests (Z1-001) ────────────────────────────

// TestMemStore_SoftDelete_TombstoneInQueryUpdatedSince: after Delete,
// the node must still appear in QueryUpdatedSince (carrying DeletedAt)
// so the sync engine can propagate the deletion to peer bases.
func TestMemStore_SoftDelete_TombstoneInQueryUpdatedSince(t *testing.T) {
	s := NewMemStore()
	n := &MemoryNode{ID: "ts-001", Title: "will delete", Content: "x", Tags: []string{"t"}}
	s.Insert(n)

	before := n.UpdatedAt
	// Tiny sleep so Delete's UpdatedAt is strictly after Insert's.
	time.Sleep(2 * time.Millisecond)
	if err := s.Delete("ts-001"); err != nil {
		t.Fatalf("Delete: %v", err)
	}

	// GetByID must return ErrNodeNotFound (external contract = hard delete).
	if _, err := s.GetByID("ts-001"); err != ErrNodeNotFound {
		t.Fatalf("GetByID after delete: got %v, want ErrNodeNotFound", err)
	}

	// QueryUpdatedSince must emit the tombstone.
	feed, err := s.QueryUpdatedSince(before)
	if err != nil {
		t.Fatalf("QueryUpdatedSince: %v", err)
	}
	var found *MemoryNode
	for _, f := range feed {
		if f.ID == "ts-001" {
			found = f
		}
	}
	if found == nil {
		t.Fatal("tombstone not found in QueryUpdatedSince feed")
	}
	if found.DeletedAt == nil {
		t.Fatal("tombstone in feed has nil DeletedAt")
	}
	if !found.UpdatedAt.After(before) {
		t.Error("tombstone UpdatedAt not bumped past pre-delete timestamp")
	}
}

// TestMemStore_TombstonePropagatesViaUpsert: a tombstone emitted by one
// store, when Upserted into a second store, must cause GetByID there to
// return ErrNodeNotFound — simulating cross-base delete propagation.
func TestMemStore_TombstonePropagatesViaUpsert(t *testing.T) {
	t0 := time.Date(2026, 7, 1, 10, 0, 0, 0, time.UTC)
	t1 := t0.Add(time.Second) // delete happens 1s later

	// Base B: has the live node already (via a prior sync Upsert, not
	// Insert — Insert restamps UpdatedAt to now(), which would make the
	// live copy artificially newer than the tombstone and break LWW).
	storeB := NewMemStore()
	liveCopy := &MemoryNode{
		ID: "cross-001", Title: "delete me", Content: "y",
		Tags: []string{"t"}, BaseID: "base-a",
		CreatedAt: t0, UpdatedAt: t0,
	}
	storeB.Upsert(liveCopy)
	if _, err := storeB.GetByID("cross-001"); err != nil {
		t.Fatalf("storeB should have the live node before upsert: %v", err)
	}

	// The tombstone: same node, DeletedAt set, UpdatedAt bumped to t1.
	tombstone := &MemoryNode{
		ID: "cross-001", Title: "delete me", Content: "y",
		Tags: []string{"t"}, BaseID: "base-a",
		CreatedAt: t0, UpdatedAt: t1,
		DeletedAt: &t1,
	}

	// Merge the tombstone into B (t1 > t0, so LWW accepts it).
	if err := storeB.Upsert(tombstone); err != nil {
		t.Fatalf("Upsert tombstone: %v", err)
	}

	// B must now treat the node as deleted.
	if _, err := storeB.GetByID("cross-001"); err != ErrNodeNotFound {
		t.Fatalf("storeB GetByID after tombstone upsert: got %v, want ErrNodeNotFound", err)
	}
}

// TestMemStore_TombstoneDoubleDelete: deleting an already-tombstoned node
// returns ErrNodeNotFound (same contract as hard delete).
func TestMemStore_TombstoneDoubleDelete(t *testing.T) {
	s := NewMemStore()
	s.Insert(&MemoryNode{ID: "dd-001", Title: "x", Content: "y", Tags: []string{"t"}})

	if err := s.Delete("dd-001"); err != nil {
		t.Fatalf("first Delete: %v", err)
	}
	if err := s.Delete("dd-001"); err != ErrNodeNotFound {
		t.Fatalf("second Delete: got %v, want ErrNodeNotFound", err)
	}
}

// ── Tombstone leak tests (C1 bug fix) ────────────────────────────────

// TestMemStore_TombstoneNotInSearch: after Delete, Search must not find
// the node by its title or content keyword.
func TestMemStore_TombstoneNotInSearch(t *testing.T) {
	s := NewMemStore()
	s.Insert(&MemoryNode{ID: "leak-s", Title: "findme-unique-marker", Content: "body-text", Tags: []string{"t"}})

	if err := s.Delete("leak-s"); err != nil {
		t.Fatalf("Delete: %v", err)
	}

	got, err := s.Search("findme-unique-marker")
	if err != nil {
		t.Fatalf("Search: %v", err)
	}
	for _, n := range got {
		if n.ID == "leak-s" {
			t.Errorf("Search returned tombstone: %+v", n)
		}
	}

	got2, _ := s.Search("body-text")
	for _, n := range got2 {
		if n.ID == "leak-s" {
			t.Errorf("Search(content) returned tombstone: %+v", n)
		}
	}
}

// TestMemStore_TombstoneNotInQueryByTimeRange: after Delete,
// QueryByTimeRange covering the node's CreatedAt must not include it.
func TestMemStore_TombstoneNotInQueryByTimeRange(t *testing.T) {
	s := NewMemStore()
	t0 := time.Date(2026, 7, 1, 10, 0, 0, 0, time.UTC)
	n := &MemoryNode{ID: "leak-tr", Title: "x", Content: "y", Tags: []string{"t"}}
	n.CreatedAt = t0
	n.UpdatedAt = t0
	s.Upsert(n)

	if err := s.Delete("leak-tr"); err != nil {
		t.Fatalf("Delete: %v", err)
	}

	got, err := s.QueryByTimeRange(t0.Add(-time.Hour), time.Time{})
	if err != nil {
		t.Fatalf("QueryByTimeRange: %v", err)
	}
	for _, n := range got {
		if n.ID == "leak-tr" {
			t.Errorf("QueryByTimeRange returned tombstone: %+v", n)
		}
	}
}

// TestMemStore_TombstoneNotInQueryByTagAndTimeRange: after Delete,
// QueryByTagAndTimeRange covering the node's tag and time must not
// include it.
func TestMemStore_TombstoneNotInQueryByTagAndTimeRange(t *testing.T) {
	s := NewMemStore()
	t0 := time.Date(2026, 7, 1, 10, 0, 0, 0, time.UTC)
	n := &MemoryNode{ID: "leak-ttr", Title: "x", Content: "y", Tags: []string{"work"}}
	n.CreatedAt = t0
	n.UpdatedAt = t0
	s.Upsert(n)

	if err := s.Delete("leak-ttr"); err != nil {
		t.Fatalf("Delete: %v", err)
	}

	got, err := s.QueryByTagAndTimeRange("work", t0.Add(-time.Hour), time.Time{})
	if err != nil {
		t.Fatalf("QueryByTagAndTimeRange: %v", err)
	}
	for _, n := range got {
		if n.ID == "leak-ttr" {
			t.Errorf("QueryByTagAndTimeRange returned tombstone: %+v", n)
		}
	}
}
