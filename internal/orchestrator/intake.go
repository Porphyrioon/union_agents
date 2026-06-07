package orchestrator

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/konspace/***REMOVED***-go/internal/models"
)

const (
	DefaultLeaseDuration = 300 // 5 minutes
	DefaultMaxAttempts   = 3
)

// CreateTask inserts a new task into the queue.
func CreateTask(ctx context.Context, pool *pgxpool.Pool, req CreateTaskRequest) (*models.Task, error) {
	now := time.Now().UTC()
	leaseExpires := now.Add(DefaultLeaseDuration * time.Second)

	payload, _ := json.Marshal(req.Payload)
	deps, _ := json.Marshal(req.Dependencies)
	capabilities, _ := json.Marshal(req.RequiredCapabilities)
	acceptance, _ := json.Marshal(req.AcceptanceCheck)

	var task models.Task
	err := pool.QueryRow(ctx, `
		INSERT INTO tasks (
			title, description, task_type, status, priority,
			max_attempts, created_by, target_agent_id, payload,
			dependencies, required_capabilities, acceptance_check,
			lease_owner, lease_expires_at, created_at, updated_at
		) VALUES (
			$1, $2, $3, 'queued', $4,
			$5, $6, $7, $8,
			$9, $10, $11,
			$12, $13, $14, $14
		) RETURNING id, title, description, task_type, status, priority,
			max_attempts, created_by, target_agent_id, payload,
			lease_owner, lease_expires_at, created_at, updated_at`,
		req.Title, req.Description, req.TaskType, req.Priority,
		req.MaxAttempts, req.CreatedBy, req.TargetAgentID, payload,
		deps, capabilities, acceptance,
		req.TargetAgentID, leaseExpires, now,
	).Scan(
		&task.ID, &task.Title, &task.Description, &task.TaskType, &task.Status, &task.Priority,
		&task.MaxAttempts, &task.CreatedBy, &task.TargetAgentID, &task.Payload,
		&task.LeaseOwner, &task.LeaseExpiresAt, &task.CreatedAt, &task.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("create task: %w", err)
	}

	// Log event
	eventPayload, _ := json.Marshal(map[string]string{"created_by": req.CreatedBy})
	pool.Exec(ctx, `
		INSERT INTO events (task_id, event_type, message, level, payload)
		VALUES ($1, 'task.created', 'Task created via API', 'info', $2)`,
		task.ID, eventPayload)

	log.Printf("task created: id=%s title=%s", task.ID, task.Title)
	return &task, nil
}

// CreateTaskRequest is the input for task creation.
type CreateTaskRequest struct {
	Title                string                 `json:"title"`
	Description          string                 `json:"description"`
	TaskType             string                 `json:"task_type"`
	Priority             int                    `json:"priority"`
	MaxAttempts          int                    `json:"max_attempts"`
	CreatedBy            string                 `json:"created_by"`
	TargetAgentID        *string                `json:"target_agent_id,omitempty"`
	Payload              map[string]interface{} `json:"payload,omitempty"`
	Dependencies         []string               `json:"dependencies,omitempty"`
	RequiredCapabilities map[string]interface{} `json:"required_capabilities,omitempty"`
	AcceptanceCheck      map[string]interface{} `json:"acceptance_check,omitempty"`
}

// PollTask atomically leases the next available task for an agent.
// Uses FOR UPDATE SKIP LOCKED to avoid conflicts between concurrent pollers.
func PollTask(ctx context.Context, pool *pgxpool.Pool, agentID string) (*models.Task, error) {
	now := time.Now().UTC()
	leaseExpires := now.Add(DefaultLeaseDuration * time.Second)

	// Mark agent as active (last_poll_at)
	pool.Exec(ctx, `UPDATE agents SET last_poll_at = $1, updated_at = $1 WHERE id = $2`, now, agentID)

	// Atomically find and lease a task
	var task models.Task
	err := pool.QueryRow(ctx, `
		WITH next_task AS (
			SELECT id FROM tasks
			WHERE status = 'queued'
			  AND (target_agent_id IS NULL OR target_agent_id = $1)
			  AND (blocked_until IS NULL OR blocked_until < $2)
			ORDER BY priority DESC, created_at
			LIMIT 1
			FOR UPDATE SKIP LOCKED
		)
		UPDATE tasks SET
			status = 'leased',
			lease_owner = $1,
			lease_expires_at = $3,
			updated_at = $2
		FROM next_task
		WHERE tasks.id = next_task.id
		RETURNING tasks.id, tasks.title, tasks.description, tasks.task_type,
			tasks.status, tasks.priority, tasks.max_attempts, tasks.created_by,
			tasks.target_agent_id, tasks.payload, tasks.lease_owner,
			tasks.lease_expires_at, tasks.created_at, tasks.updated_at`,
		agentID, now, leaseExpires,
	).Scan(
		&task.ID, &task.Title, &task.Description, &task.TaskType,
		&task.Status, &task.Priority, &task.MaxAttempts, &task.CreatedBy,
		&task.TargetAgentID, &task.Payload, &task.LeaseOwner,
		&task.LeaseExpiresAt, &task.CreatedAt, &task.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil // No task available
		}
		return nil, fmt.Errorf("poll task: %w", err)
	}

	// Record task attempt
	var attemptNo int
	pool.QueryRow(ctx,
		`SELECT COALESCE(MAX(attempt_no), 0) + 1 FROM task_attempts WHERE task_id = $1`,
		task.ID).Scan(&attemptNo)

	pool.Exec(ctx, `
		INSERT INTO task_attempts (task_id, attempt_no, agent_id, lease_expires_at, status, created_at, updated_at)
		VALUES ($1, $2, $3, $4, 'leased', $5, $5)`,
		task.ID, attemptNo, agentID, leaseExpires, now)

	// Log event
	eventPayload, _ := json.Marshal(map[string]interface{}{
		"agent_id":   agentID,
		"attempt_no": attemptNo,
	})
	pool.Exec(ctx, `
		INSERT INTO events (task_id, event_type, message, level, payload)
		VALUES ($1, 'task.leased', $2, 'info', $3)`,
		task.ID, fmt.Sprintf("Task leased to agent %s (attempt %d)", agentID, attemptNo), eventPayload)

	log.Printf("task leased: id=%s agent=%s attempt=%d", task.ID, agentID, attemptNo)
	return &task, nil
}

// PollTaskJSON is the same as PollTask but returns the raw task row as JSON-friendly map.
func PollTaskJSON(ctx context.Context, pool *pgxpool.Pool, agentID string) (map[string]interface{}, error) {
	task, err := PollTask(ctx, pool, agentID)
	if err != nil {
		return nil, err
	}
	if task == nil {
		return nil, nil
	}

	result := map[string]interface{}{
		"id":             task.ID,
		"title":          task.Title,
		"description":    task.Description,
		"task_type":      task.TaskType,
		"status":         task.Status,
		"priority":       task.Priority,
		"max_attempts":   task.MaxAttempts,
		"created_by":     task.CreatedBy,
		"lease_owner":    task.LeaseOwner,
		"created_at":     task.CreatedAt.Format(time.RFC3339),
		"updated_at":     task.UpdatedAt.Format(time.RFC3339),
	}

	if task.TargetAgentID != nil {
		result["target_agent_id"] = *task.TargetAgentID
	}
	if task.LeaseExpiresAt != nil {
		result["lease_expires_at"] = task.LeaseExpiresAt.Format(time.RFC3339)
	}
	if task.Payload != nil {
		var payload map[string]interface{}
		if err := json.Unmarshal(task.Payload, &payload); err == nil {
			result["payload"] = payload
		}
	}

	return result, nil
}

// CompleteTask marks a task as done and stores the result.
func CompleteTask(ctx context.Context, pool *pgxpool.Pool, taskID string, result CompleteTaskRequest) error {
	now := time.Now().UTC()

	if result.Status == "" {
		result.Status = "done"
	}

	_, err := pool.Exec(ctx, `
		UPDATE tasks SET
			status = $1,
			finished_at = $2,
			updated_at = $2
		WHERE id = $3`,
		result.Status, now, taskID)
	if err != nil {
		return fmt.Errorf("complete task: %w", err)
	}

	// Update the latest attempt
	_, err = pool.Exec(ctx, `
		UPDATE task_attempts SET
			status = $1,
			exit_code = $2,
			error_type = $3,
			error_message = $4,
			summary = $5,
			finished_at = $6,
			updated_at = $6
		WHERE task_id = $7 AND status IN ('leased', 'running')
		ORDER BY attempt_no DESC LIMIT 1`,
		result.Status, result.ExitCode, result.ErrorType, result.ErrorMessage,
		result.Summary, now, taskID)
	if err != nil {
		log.Printf("complete task attempt update %s: %v", taskID, err)
	}

	// Log event
	eventPayload, _ := json.Marshal(map[string]interface{}{
		"completed_at": now.Format(time.RFC3339),
		"status":       result.Status,
	})
	eventType := "task.done"
	if result.Status != "done" {
		eventType = "task." + result.Status
	}
	pool.Exec(ctx, `
		INSERT INTO events (task_id, event_type, message, level, payload)
		VALUES ($1, $2, $3, 'info', $4)`,
		taskID, eventType, fmt.Sprintf("Task completed with status %s", result.Status), eventPayload)

	log.Printf("task completed: id=%s status=%s", taskID, result.Status)
	return nil
}

// CompleteTaskRequest holds the result of task execution.
type CompleteTaskRequest struct {
	Status       string  `json:"status"`
	ExitCode     *int    `json:"exit_code,omitempty"`
	ErrorType    *string `json:"error_type,omitempty"`
	ErrorMessage *string `json:"error_message,omitempty"`
	Summary      *string `json:"summary,omitempty"`
}

// AgentHeartbeat updates the agent's last_heartbeat_at timestamp.
func AgentHeartbeat(ctx context.Context, pool *pgxpool.Pool, agentID string) error {
	now := time.Now().UTC()
	_, err := pool.Exec(ctx, `
		UPDATE agents SET last_heartbeat_at = $1, updated_at = $1 WHERE id = $2`,
		now, agentID)
	if err != nil {
		return fmt.Errorf("heartbeat: %w", err)
	}
	return nil
}

// AgentHeartbeatWithPoll updates both heartbeat and last_poll_at (for agents that poll in the same cycle).
func AgentHeartbeatWithPoll(ctx context.Context, pool *pgxpool.Pool, agentID string) error {
	now := time.Now().UTC()
	_, err := pool.Exec(ctx, `
		UPDATE agents SET last_heartbeat_at = $1, last_poll_at = $1, updated_at = $1 WHERE id = $2`,
		now, agentID)
	if err != nil {
		return fmt.Errorf("heartbeat+poll: %w", err)
	}
	return nil
}

// GetTask retrieves a task by ID.
func GetTask(ctx context.Context, pool *pgxpool.Pool, taskID string) (*models.Task, error) {
	var task models.Task
	err := pool.QueryRow(ctx, `
		SELECT id, title, description, task_type, status, priority,
			max_attempts, created_by, target_agent_id, payload,
			lease_owner, lease_expires_at, created_at, updated_at, finished_at
		FROM tasks WHERE id = $1`, taskID,
	).Scan(
		&task.ID, &task.Title, &task.Description, &task.TaskType, &task.Status, &task.Priority,
		&task.MaxAttempts, &task.CreatedBy, &task.TargetAgentID, &task.Payload,
		&task.LeaseOwner, &task.LeaseExpiresAt, &task.CreatedAt, &task.UpdatedAt, &task.FinishedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("get task: %w", err)
	}
	return &task, nil
}

// ListTasks returns tasks filtered by status.
func ListTasks(ctx context.Context, pool *pgxpool.Pool, status string, limit int) ([]models.Task, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := pool.Query(ctx, `
		SELECT id, title, description, task_type, status, priority,
			max_attempts, created_by, target_agent_id, payload,
			lease_owner, lease_expires_at, created_at, updated_at, finished_at
		FROM tasks
		WHERE ($1 = '' OR status = $1)
		ORDER BY priority DESC, created_at DESC
		LIMIT $2`, status, limit)
	if err != nil {
		return nil, fmt.Errorf("list tasks: %w", err)
	}
	defer rows.Close()

	var tasks []models.Task
	for rows.Next() {
		var t models.Task
		if err := rows.Scan(
			&t.ID, &t.Title, &t.Description, &t.TaskType, &t.Status, &t.Priority,
			&t.MaxAttempts, &t.CreatedBy, &t.TargetAgentID, &t.Payload,
			&t.LeaseOwner, &t.LeaseExpiresAt, &t.CreatedAt, &t.UpdatedAt, &t.FinishedAt,
		); err != nil {
			return nil, fmt.Errorf("scan task: %w", err)
		}
		tasks = append(tasks, t)
	}
	return tasks, nil
}
