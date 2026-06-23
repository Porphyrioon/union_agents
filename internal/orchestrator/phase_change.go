package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Phase 2.6 role phase-change hook. Two transitions this phase:
//   - keeper → worker (promote): all workers busy, high-priority task
//     stuck, an idle keeper can pick up the slack.
//   - worker → keeper (demote): no online keeper, an idle worker can
//     take the vacant keeper role.
//
// A phase change is a SUGGESTION, not a force: the scanner creates a
// pending phase_change_requests row, and the target agent must confirm
// (or auto-confirm fires after auto_confirm_after_sec). Orchestra
// standby transitions are deferred to Phase 3.

// promoteThreshold is how long a high-priority task must wait before a
// keeper→worker promotion is considered. Tuned to avoid flapping on
// brief load spikes.
const promoteThreshold = 2 * time.Minute

// demoteIdleThreshold is how long a worker must be idle before it's
// eligible to be promoted to keeper (when the keeper role is vacant).
const demoteIdleThreshold = 5 * time.Minute

// defaultAutoConfirmSec is the auto-confirm delay when a request omits
// auto_confirm_after_sec.
const defaultAutoConfirmSec = 60

// phaseChangeSignals is the normalized input to the two decision
// functions. The scanner step gathers these from the DB + queue state
// and hands them in as plain values so the decision logic is testable
// without a database.
type phaseChangeSignals struct {
	// Promote (keeper→worker) signals.
	AllWorkersRunning      bool          // every worker agent has a running task
	HighPriorityWaitingFor time.Duration // how long a high-priority task has sat queued
	IdleKeeperAvailable    bool          // an idle keeper-type agent exists locally

	// Demote (worker→keeper) signals.
	OnlineKeeperExists  bool          // any online keeper-type agent on this base
	IdleWorkerAvailable bool          // an idle worker-type agent exists locally
	IdleWorkerIdleFor   time.Duration // how long that worker has been idle
}

// shouldPromoteKeeperToWorker: promote when workers are saturated, a
// high-priority task has been waiting past the threshold, and an idle
// keeper is available to take it on. All three must hold — promoting
// without an idle keeper, or on a brief spike, just moves the
// bottleneck.
func shouldPromoteKeeperToWorker(sig phaseChangeSignals, threshold time.Duration) bool {
	return sig.AllWorkersRunning &&
		sig.HighPriorityWaitingFor >= threshold &&
		sig.IdleKeeperAvailable
}

// shouldDemoteWorkerToKeeper: demote (promote a worker into the keeper
// role) only when the keeper role is genuinely vacant (no online
// keeper) AND a worker has been idle long enough that pulling it off
// worker duty won't strand a running task.
func shouldDemoteWorkerToKeeper(sig phaseChangeSignals, idleThreshold time.Duration) bool {
	return !sig.OnlineKeeperExists &&
		sig.IdleWorkerAvailable &&
		sig.IdleWorkerIdleFor >= idleThreshold
}

// shouldAutoConfirm: a pending request is auto-confirmable once its
// age reaches autoConfirmAfter. >= so the exact-threshold instant
// counts (the scanner tick granularity already exceeds a second).
func shouldAutoConfirm(createdAt time.Time, autoConfirmAfter time.Duration, now time.Time) bool {
	return now.Sub(createdAt) >= autoConfirmAfter
}

// ── scanner steps ──────────────────────────────────────────────────────

// scanPhaseChangeEvaluate looks at local base state and, where the
// promote/demote conditions hold, opens a phase_change_requests row.
// One request per evaluation — we don't pile up duplicate suggestions.
func scanPhaseChangeEvaluate(ctx context.Context, pool *pgxpool.Pool) {
	now := time.Now().UTC()

	// Gather signals. Workers/keepers are distinguished by agent_type.
	// "Running" = has a leased/running task; "idle" = online, no running task.
	var workerCount, runningWorkers, idleWorkers int
	var keepersOnline int
	var oldestHighQueuedAge time.Duration

	err := pool.QueryRow(ctx, `
		SELECT
			(SELECT count(*) FROM agents WHERE agent_type = 'worker' AND status = 'online') AS workers,
			(SELECT count(*) FROM agents a WHERE a.agent_type = 'worker' AND a.status = 'online'
			 AND EXISTS (SELECT 1 FROM tasks t WHERE t.lease_owner = a.id AND t.status IN ('leased','running'))) AS running_workers,
			(SELECT count(*) FROM agents a WHERE a.agent_type = 'worker' AND a.status = 'online'
			 AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.lease_owner = a.id AND t.status IN ('leased','running'))) AS idle_workers,
			(SELECT count(*) FROM agents WHERE agent_type = 'keeper' AND status = 'online') AS keepers_online`,
	).Scan(&workerCount, &runningWorkers, &idleWorkers, &keepersOnline)
	if err != nil {
		slog.Error("scanner phase_change_evaluate signals", "err", err)
		return
	}

	// Oldest high-priority queued task age (priority in the high band).
	var oldestHighQueued *time.Time
	pool.QueryRow(ctx, `
		SELECT created_at FROM tasks
		WHERE status = 'queued' AND lease_owner IS NULL AND priority >= $1
		ORDER BY created_at LIMIT 1`, PriorityToInt(PriorityHigh)).Scan(&oldestHighQueued)
	if oldestHighQueued != nil {
		oldestHighQueuedAge = now.Sub(*oldestHighQueued)
	}

	// Find an idle keeper (online, no running task) for the promote path.
	var idleKeeperAvailable bool
	var idleKeeperID string
	pool.QueryRow(ctx, `
		SELECT id FROM agents
		WHERE agent_type = 'keeper' AND status = 'online'
		AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.lease_owner = agents.id AND t.status IN ('leased','running'))
		LIMIT 1`).Scan(&idleKeeperID)
	if idleKeeperID != "" {
		idleKeeperAvailable = true
	}

	// Idle worker + how long idle, for the demote path.
	var idleWorkerID string
	var idleWorkerSince *time.Time
	pool.QueryRow(ctx, `
		SELECT a.id, COALESCE(MAX(t.finished_at), a.updated_at)
		FROM agents a
		LEFT JOIN tasks t ON t.lease_owner = a.id
		WHERE a.agent_type = 'worker' AND a.status = 'online'
		AND NOT EXISTS (SELECT 1 FROM tasks t2 WHERE t2.lease_owner = a.id AND t2.status IN ('leased','running'))
		GROUP BY a.id, a.updated_at
		ORDER BY MAX(t.finished_at) ASC NULLS FIRST
		LIMIT 1`).Scan(&idleWorkerID, &idleWorkerSince)

	var idleWorkerIdleFor time.Duration
	if idleWorkerSince != nil {
		idleWorkerIdleFor = now.Sub(*idleWorkerSince)
	}

	sig := phaseChangeSignals{
		AllWorkersRunning:      workerCount > 0 && runningWorkers == workerCount,
		HighPriorityWaitingFor: oldestHighQueuedAge,
		IdleKeeperAvailable:    idleKeeperAvailable,
		OnlineKeeperExists:     keepersOnline > 0,
		IdleWorkerAvailable:    idleWorkerID != "",
		IdleWorkerIdleFor:      idleWorkerIdleFor,
	}

	// Promote: open a request against the idle keeper.
	if shouldPromoteKeeperToWorker(sig, promoteThreshold) && idleKeeperID != "" {
		if !hasPendingPhaseChange(ctx, pool, idleKeeperID) {
			createPhaseChangeRequestDB(ctx, pool, idleKeeperID, "keeper", "worker",
				fmt.Sprintf("all %d workers running, high-priority task waiting %s", workerCount, oldestHighQueuedAge),
				defaultAutoConfirmSec)
		}
	}

	// Demote: open a request against the idle worker.
	if shouldDemoteWorkerToKeeper(sig, demoteIdleThreshold) && idleWorkerID != "" {
		if !hasPendingPhaseChange(ctx, pool, idleWorkerID) {
			createPhaseChangeRequestDB(ctx, pool, idleWorkerID, "worker", "keeper",
				fmt.Sprintf("no online keeper, idle worker available (idle %s)", idleWorkerIdleFor),
				defaultAutoConfirmSec)
		}
	}
}

// scanPhaseChangeAutoConfirm promotes pending requests whose
// auto_confirm_after_sec has elapsed to auto_confirmed and applies the
// role change (updates agents.agent_type + writes an audit event).
func scanPhaseChangeAutoConfirm(ctx context.Context, pool *pgxpool.Pool) {
	now := time.Now().UTC()

	rows, err := pool.Query(ctx, `
		SELECT id, agent_id, to_role, auto_confirm_after_sec, created_at
		FROM phase_change_requests
		WHERE status = 'pending'
		FOR UPDATE SKIP LOCKED`)
	if err != nil {
		slog.Error("scanner phase_change_auto_confirm query", "err", err)
		return
	}
	defer rows.Close()

	type pending struct {
		ID, AgentID, ToRole string
		AutoAfter           int
		CreatedAt           time.Time
	}
	var pendings []pending
	for rows.Next() {
		var p pending
		if err := rows.Scan(&p.ID, &p.AgentID, &p.ToRole, &p.AutoAfter, &p.CreatedAt); err != nil {
			continue
		}
		pendings = append(pendings, p)
	}

	for _, p := range pendings {
		if !shouldAutoConfirm(p.CreatedAt, time.Duration(p.AutoAfter)*time.Second, now) {
			continue
		}
		applyPhaseChange(ctx, pool, p.ID, p.AgentID, p.ToRole, "auto_confirmed", now)
	}
}

// hasPendingPhaseChange avoids stacking duplicate suggestions against
// the same agent.
func hasPendingPhaseChange(ctx context.Context, pool *pgxpool.Pool, agentID string) bool {
	var n int
	pool.QueryRow(ctx,
		`SELECT count(*) FROM phase_change_requests WHERE agent_id = $1 AND status = 'pending'`,
		agentID).Scan(&n)
	return n > 0
}

// createPhaseChangeRequestDB inserts a pending request.
func createPhaseChangeRequestDB(ctx context.Context, pool *pgxpool.Pool, agentID, fromRole, toRole, reason string, autoAfter int) {
	var id string
	err := pool.QueryRow(ctx, `
		INSERT INTO phase_change_requests (agent_id, from_role, to_role, reason, status, auto_confirm_after_sec, created_at)
		VALUES ($1, $2, $3, $4, 'pending', $5, now())
		RETURNING id`,
		agentID, fromRole, toRole, reason, autoAfter).Scan(&id)
	if err != nil {
		slog.Error("phase_change create request", "agent", agentID, "err", err)
		return
	}
	slog.Info("phase_change request created",
		"id", id, "agent", agentID, "from_role", fromRole, "to_role", toRole, "reason", reason)
}

// applyPhaseChange finalizes a request: sets its status, updates the
// agent's role (agent_type), and writes an audit event. Used by both
// the auto-confirm scanner step and the manual confirm API.
func applyPhaseChange(ctx context.Context, pool *pgxpool.Pool, requestID, agentID, toRole, finalStatus string, now time.Time) {
	tx, err := pool.Begin(ctx)
	if err != nil {
		slog.Error("phase_change apply begin", "request", requestID, "err", err)
		return
	}
	defer tx.Rollback(ctx)

	_, err = tx.Exec(ctx, `
		UPDATE phase_change_requests SET status = $1, confirmed_at = $2 WHERE id = $3 AND status = 'pending'`,
		finalStatus, now, requestID)
	if err != nil {
		slog.Error("phase_change apply update request", "request", requestID, "err", err)
		return
	}
	// Only confirmed/auto_confirmed change the role. Rejected leaves the
	// agent's role untouched.
	if finalStatus == "confirmed" || finalStatus == "auto_confirmed" {
		_, err = tx.Exec(ctx, `UPDATE agents SET agent_type = $1, updated_at = $2 WHERE id = $3`,
			toRole, now, agentID)
		if err != nil {
			slog.Error("phase_change apply update agent", "agent", agentID, "err", err)
			return
		}
	}
	payload, _ := json.Marshal(map[string]interface{}{
		"request_id": requestID,
		"agent_id":   agentID,
		"to_role":    toRole,
		"status":     finalStatus,
	})
	tx.Exec(ctx, `
		INSERT INTO events (agent_id, event_type, message, level, payload)
		VALUES ($1, 'agent.phase_change', $2, 'info', $3)`,
		agentID, fmt.Sprintf("Phase change %s → %s", finalStatus, toRole), payload)

	if err := tx.Commit(ctx); err != nil {
		slog.Error("phase_change apply commit", "request", requestID, "err", err)
		return
	}
	slog.Info("phase_change applied", "request", requestID, "agent", agentID, "to", toRole, "status", finalStatus)
	go broadcastToGateway("agent:phase_change", agentID, map[string]interface{}{
		"to_role": toRole, "status": finalStatus, "request_id": requestID,
	})
}

// ── HTTP handlers ──────────────────────────────────────────────────────

// PhaseChangeRequest is the body of POST /agents/{agentID}/phase-change.
type PhaseChangeRequest struct {
	FromRole            string `json:"from_role"`
	ToRole              string `json:"to_role"`
	Reason              string `json:"reason"`
	AutoConfirmAfterSec int    `json:"auto_confirm_after_sec,omitempty"`
}

// PhaseChangeHandler handles POST /agents/{agentID}/phase-change — open
// a pending phase-change request (the suggestion). Confirmation is a
// separate call.
func PhaseChangeHandler(w http.ResponseWriter, r *http.Request) {
	if pool == nil {
		http.Error(w, `{"error":"db not initialized"}`, http.StatusServiceUnavailable)
		return
	}
	agentID := r.PathValue("agentID")
	if agentID == "" {
		http.Error(w, `{"error":"agentID required"}`, http.StatusBadRequest)
		return
	}
	var req PhaseChangeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid body"}`, http.StatusBadRequest)
		return
	}
	if req.ToRole == "" {
		http.Error(w, `{"error":"to_role required"}`, http.StatusBadRequest)
		return
	}
	if req.AutoConfirmAfterSec <= 0 {
		req.AutoConfirmAfterSec = defaultAutoConfirmSec
	}
	if hasPendingPhaseChange(r.Context(), pool, agentID) {
		writeJSON(w, map[string]interface{}{"status": "already_pending", "agent_id": agentID})
		return
	}
	var id string
	err := pool.QueryRow(r.Context(), `
		INSERT INTO phase_change_requests (agent_id, from_role, to_role, reason, status, auto_confirm_after_sec, created_at)
		VALUES ($1, $2, $3, $4, 'pending', $5, now())
		RETURNING id`,
		agentID, req.FromRole, req.ToRole, req.Reason, req.AutoConfirmAfterSec).Scan(&id)
	if err != nil {
		slog.Error("phase_change handler insert", "err", err)
		http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	writeJSON(w, map[string]interface{}{
		"request_id": id, "agent_id": agentID, "status": "pending",
	})
}

// PhaseChangeConfirmHandler handles
// POST /agents/{agentID}/phase-change/{requestID}/confirm. Body
// {"confirm": true|false} — true applies the role change, false rejects.
func PhaseChangeConfirmHandler(w http.ResponseWriter, r *http.Request) {
	if pool == nil {
		http.Error(w, `{"error":"db not initialized"}`, http.StatusServiceUnavailable)
		return
	}
	agentID := r.PathValue("agentID")
	requestID := r.PathValue("requestID")
	if agentID == "" || requestID == "" {
		http.Error(w, `{"error":"agentID and requestID required"}`, http.StatusBadRequest)
		return
	}
	var body struct {
		Confirm bool `json:"confirm"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)

	var toRole string
	err := pool.QueryRow(r.Context(),
		`SELECT to_role FROM phase_change_requests WHERE id = $1 AND agent_id = $2 AND status = 'pending'`,
		requestID, agentID).Scan(&toRole)
	if err != nil {
		http.Error(w, `{"error":"pending request not found"}`, http.StatusNotFound)
		return
	}

	finalStatus := "rejected"
	if body.Confirm {
		finalStatus = "confirmed"
	}
	applyPhaseChange(r.Context(), pool, requestID, agentID, toRole, finalStatus, time.Now().UTC())
	writeJSON(w, map[string]interface{}{
		"request_id": requestID, "agent_id": agentID, "status": finalStatus,
	})
}
