package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"
)

// AgentRegisterRequest is the body for POST /agents/register.
type AgentRegisterRequest struct {
	Name            string                 `json:"name"`
	AgentType       string                 `json:"agent_type"`
	HostID          string                 `json:"host_id"`
	OS              string                 `json:"os,omitempty"`
	Shell           string                 `json:"shell,omitempty"`
	Capabilities    map[string]interface{} `json:"capabilities,omitempty"`
	MaxConcurrency  int                    `json:"max_concurrency"`
}

// AgentRegisterResponse is returned after successful registration.
type AgentRegisterResponse struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	HostID   string `json:"host_id"`
	Status   string `json:"status"`
	IsNew    bool   `json:"is_new"`
	OnboardTaskID string `json:"onboard_task_id,omitempty"`
}

// AgentRegister handles POST /agents/register — upsert agent + onboarding task.
func AgentRegister(w http.ResponseWriter, r *http.Request) {
	if pool == nil {
		http.Error(w, `{"error":"db not initialized"}`, http.StatusServiceUnavailable)
		return
	}

	var req AgentRegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}
	if req.Name == "" || req.AgentType == "" || req.HostID == "" {
		http.Error(w, `{"error":"name, agent_type, host_id are required"}`, http.StatusBadRequest)
		return
	}
	if req.MaxConcurrency <= 0 {
		req.MaxConcurrency = 1
	}
	capsJSON, _ := json.Marshal(req.Capabilities)
	if len(capsJSON) == 0 || string(capsJSON) == "null" {
		capsJSON = []byte("{}")
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	// Try INSERT with basic values first
	now := time.Now().UTC()

	// Check if agent with same name+host_id already exists
	var existingID string
	err := pool.QueryRow(ctx,
		`SELECT id FROM agents WHERE name = $1 AND host_id = $2`,
		req.Name, req.HostID,
	).Scan(&existingID)

	var agentID string
	var isNew bool

	if err == nil {
		// Agent exists → update capabilities and heartbeat
		agentID = existingID
		isNew = false
		_, err = pool.Exec(ctx,
			`UPDATE agents SET
				agent_type = $1, os = $2, shell = $3,
				capabilities = $4, max_concurrency = $5,
				status = 'online', last_heartbeat_at = $6, updated_at = $6
			 WHERE id = $7`,
			req.AgentType, req.OS, req.Shell, capsJSON, req.MaxConcurrency, now, agentID,
		)
		if err != nil {
			log.Printf("agent register update %s: %v", agentID, err)
			http.Error(w, `{"error":"db update failed"}`, http.StatusInternalServerError)
			return
		}
	} else {
		// Agent does not exist → insert
		isNew = true
		err = pool.QueryRow(ctx,
			`INSERT INTO agents (id, name, agent_type, host_id, os, shell, capabilities, max_concurrency, status, last_heartbeat_at, created_at, updated_at)
			 VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, 'online', $8, $8, $8)
			 RETURNING id`,
			req.Name, req.AgentType, req.HostID, req.OS, req.Shell, capsJSON, req.MaxConcurrency, now,
		).Scan(&agentID)
		if err != nil {
			log.Printf("agent register insert: %v", err)
			http.Error(w, fmt.Sprintf(`{"error":"db insert failed: %s"}`, err.Error()), http.StatusInternalServerError)
			return
		}
	}

	log.Printf("agent register: id=%s name=%s host=%s is_new=%v", agentID, req.Name, req.HostID, isNew)

	resp := AgentRegisterResponse{
		ID:     agentID,
		Name:   req.Name,
		HostID: req.HostID,
		Status: "online",
		IsNew:  isNew,
	}

	// ── 暗线-3：新 agent 创建入职任务 ─────────────────────────────
	if isNew {
		onboardPayload, _ := json.Marshal(map[string]interface{}{
			"instruction": "欢迎加入 UAS！请阅读员工手册和席位制度，了解系统工作方式。回复「已阅」完成入职。",
			"handoff":     map[string]interface{}{"schema": "1.0"},
		})

		var onboardTaskID string
		err = pool.QueryRow(ctx,
			`INSERT INTO tasks (title, description, task_type, status, priority,
				max_attempts, created_by, target_agent_id, payload, created_at, updated_at)
			 VALUES ($1, $2, 'coding', 'queued', 100,
			 	1, 'system', $3, $4, $5, $5)
			 RETURNING id`,
			"入职：欢迎加入UAS",
			"请阅读员工手册（docs/员工手册-v1.0.md）和席位制度（docs/席位制度-v1.0.md），回复「已阅」完成入职。",
			agentID, onboardPayload, now,
		).Scan(&onboardTaskID)
		if err != nil {
			log.Printf("agent register onboard task create: %v", err)
		} else {
			resp.OnboardTaskID = onboardTaskID
			log.Printf("agent register: onboard task %s created for agent %s", onboardTaskID, agentID)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(resp)
}


