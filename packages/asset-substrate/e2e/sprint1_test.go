// Package e2e contains the end-to-end integration test for Sprint 1.
// It simulates the full chain: orchestrator cron trigger ->
// anniversary-keeper -> memory-keeper -> Decision Protocol -> output.
package e2e

import (
	"testing"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/agents/anniversary_keeper"
	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/agents/memory_keeper"
	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/decision"
	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/protocol"
)

// ── Mock Orchestrator Cron Trigger ──────────────────────────────────

// mockCronPayload simulates what a cron scheduler would dispatch.
type mockCronPayload struct {
	AssetID     string   `json:"asset_id"`
	MemoryTags  []string `json:"memory_tags"`
	ScheduleID  string   `json:"schedule_id"`
	CronExpr    string   `json:"cron_expr"`
}

// ── Mock OB Inbox (output destination) ──────────────────────────────

type mockOBInbox struct {
	messages []string
}

func (m *mockOBInbox) Send(msg string) {
	m.messages = append(m.messages, msg)
}

func (m *mockOBInbox) Messages() []string {
	return m.messages
}

// ── Mock Collaborator that routes to memory_keeper ───────────────────

type agentRouter struct {
	memoryKeeper *memory_keeper.MemoryKeeper
}

func (r *agentRouter) SendRequest(req *anniversary_keeper.CollaborationRequest) (*anniversary_keeper.CollaborationResponse, error) {
	return r.memoryKeeper.HandleRequest(req), nil
}

// ── End-to-End Sprint 1 Test ────────────────────────────────────────

func TestSprint1EndToEnd(t *testing.T) {
	// ── Step 1: Seed stores ──────────────────────────────────────
	assetStore := protocol.NewMemAssetStore()
	sparkStore := protocol.NewMemSparkStore()
	memStore := lifememory.NewMemStore()

	// Seed anniversary asset
	assetStore.Put(&protocol.AssetLedgerEntry{
		AssetID:   "anniv-wedding",
		AssetType: protocol.AssetCredential,
		Title:     "Wedding Anniversary",
		Owner:     "user/anniversary-keeper",
	})

	// Seed sparks
	sparkStore.Put(protocol.Spark{
		ID:      "spark-wedding",
		Context: "anniversary-reminder",
		Insight: "Wedding anniversary reminder: consider preparing a gift and planning a special evening",
		Score:   0.95,
	})

	// Seed life-memory nodes
	memStore.Insert(&lifememory.MemoryNode{
		ID:      "mem-wedding-date",
		Title:   "Wedding Date",
		Content: "June 22, 2025",
		Tags:    []string{"anniversary", "family", "wedding"},
	})
	memStore.Insert(&lifememory.MemoryNode{
		ID:      "mem-wedding-venue",
		Title:   "Wedding Venue",
		Content: "Riverside Church",
		Tags:    []string{"anniversary", "wedding", "location"},
	})
	memStore.Insert(&lifememory.MemoryNode{
		ID:      "mem-wife-favorites",
		Title:   "Her Favorite Things",
		Content: "Loves flowers (especially roses), Italian food, and classical music",
		Tags:    []string{"anniversary", "family", "favorites"},
	})

	// ── Step 2: Simulate Cron Trigger ─────────────────────────────
	cronPayload := mockCronPayload{
		AssetID:    "anniv-wedding",
		MemoryTags: []string{"anniversary", "family"},
		ScheduleID: "sched-anniv-001",
		CronExpr:   "0 9 22 6 *",
	}

	t.Logf("Cron triggered: schedule=%s expr=%s", cronPayload.ScheduleID, cronPayload.CronExpr)

	// ── Step 3: Create agents ────────────────────────────────────
	memKeeper := memory_keeper.New(memStore)
	router := &agentRouter{memoryKeeper: memKeeper}

	annivKeeper := anniversary_keeper.New(assetStore, sparkStore, memStore, router)

	// ── Step 4: Anniversary Keeper runs CheckReminder ────────────
	result, err := annivKeeper.CheckReminder(cronPayload.AssetID, cronPayload.MemoryTags)
	if err != nil {
		t.Fatalf("CheckReminder failed: %v", err)
	}

	t.Logf("Anniversary Keeper: asset=%s spark=%s", result.AssetTitle, result.SparkInsight)
	t.Logf("Life-memories found: %d", len(result.LifeMemories))
	for _, m := range result.LifeMemories {
		t.Logf("  - %s: %s", m.Title, m.Content)
	}
	t.Logf("Collaboration log entries: %d", len(result.CollaborationLog))
	for _, c := range result.CollaborationLog {
		t.Logf("  - success=%v data=%s", c.Success, c.Data)
	}

	// ── Step 5: Decision Protocol — scan result for directives ───
	scanner := decision.NewScanner()
	collector := decision.NewEvidenceCollector()

	outputText := result.SparkInsight
	for _, m := range result.LifeMemories {
		outputText += ". " + m.Content
	}

	decOutput := decision.ProcessDecision(outputText, scanner, collector)

	t.Logf("Decision Protocol: directives=%d evidence=%d",
		len(decOutput.DirectivesFound), len(decOutput.EvidencePointers))
	t.Logf("Decision: %s", decOutput.Decision)

	// ── Step 6: Output to OB Inbox (mock) ────────────────────────
	inbox := &mockOBInbox{}

	// Build the output message
	msg := "=== Anniversary Reminder ===\n"
	msg += "Asset: " + result.AssetTitle + "\n"
	msg += "Insight: " + result.SparkInsight + "\n"
	msg += "Related Memories:\n"
	for _, m := range result.LifeMemories {
		msg += "  [" + m.Title + "] " + m.Content + "\n"
	}
	msg += "Directive Scan: " + decOutput.Summary + "\n"
	if len(decOutput.DirectivesFound) > 0 {
		msg += "⚠️  Warning: text contains directive phrasings — do not auto-decide.\n"
	}
	msg += "Decision: " + decOutput.Decision + "\n"
	msg += "=== End of Reminder ===\n"

	inbox.Send(msg)

	t.Logf("OB Inbox message:\n%s", msg)

	// ── Assertions ───────────────────────────────────────────────
	if result.AssetTitle != "Wedding Anniversary" {
		t.Errorf("asset title: got '%s', want 'Wedding Anniversary'", result.AssetTitle)
	}
	if len(result.LifeMemories) < 2 {
		t.Errorf("expected at least 2 life-memories, got %d", len(result.LifeMemories))
	}
	if decOutput.Decision != "analysis_complete" {
		t.Errorf("decision should be 'analysis_complete', got '%s'", decOutput.Decision)
	}
	if len(inbox.Messages()) != 1 {
		t.Errorf("expected 1 inbox message, got %d", len(inbox.Messages()))
	}
	if len(result.CollaborationLog) != 1 {
		t.Errorf("expected 1 collaboration log entry, got %d", len(result.CollaborationLog))
	} else if !result.CollaborationLog[0].Success {
		t.Errorf("collaboration should succeed: %s", result.CollaborationLog[0].Error)
	}

	t.Log("=== Sprint 1 End-to-End integration test PASSED ===")
}

func TestSprint1AuditTrail(t *testing.T) {
	// Verify that the audit trail is reproducible by re-running the chain
	// and comparing key outputs.

	assetStore := protocol.NewMemAssetStore()
	sparkStore := protocol.NewMemSparkStore()
	memStore := lifememory.NewMemStore()

	// Same seed data
	assetStore.Put(&protocol.AssetLedgerEntry{
		AssetID: "anniv-wedding", AssetType: protocol.AssetCredential,
		Title: "Wedding Anniversary", Owner: "user/anniversary-keeper",
	})
	sparkStore.Put(protocol.Spark{
		ID: "spark-wedding", Context: "anniversary-reminder",
		Insight: "Wedding anniversary reminder", Score: 0.95,
	})
	memStore.Insert(&lifememory.MemoryNode{
		ID: "mem-wedding-date", Title: "Wedding Date",
		Content: "June 22, 2025", Tags: []string{"anniversary", "family", "wedding"},
	})
	memStore.Insert(&lifememory.MemoryNode{
		ID: "mem-wife-favorites", Title: "Her Favorite Things",
		Content: "Loves flowers", Tags: []string{"anniversary", "family", "favorites"},
	})

	memKeeper := memory_keeper.New(memStore)
	router := &agentRouter{memoryKeeper: memKeeper}
	annivKeeper := anniversary_keeper.New(assetStore, sparkStore, memStore, router)

	// Run the chain twice with same inputs — outputs must be deterministic
	result1, err := annivKeeper.CheckReminder("anniv-wedding", []string{"anniversary", "family"})
	if err != nil {
		t.Fatalf("first run: %v", err)
	}

	result2, err := annivKeeper.CheckReminder("anniv-wedding", []string{"anniversary", "family"})
	if err != nil {
		t.Fatalf("second run: %v", err)
	}

	// Verify deterministic outputs
	if result1.AssetTitle != result2.AssetTitle {
		t.Error("audit trail: asset title differs between runs")
	}
	if len(result1.LifeMemories) != len(result2.LifeMemories) {
		t.Error("audit trail: life-memory count differs between runs")
	}
	if len(result1.CollaborationLog) != len(result2.CollaborationLog) {
		t.Error("audit trail: collaboration log count differs between runs")
	}

	t.Log("Audit trail verification: outputs are deterministic across runs")
}
