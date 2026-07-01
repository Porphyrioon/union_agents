package lifememory

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PGStore implements TimelineStore backed by PostgreSQL. It is the
// production memory store; MemStore is its test double.
//
// The table is life_memory_nodes (see internal/db/postgres.go migration).
// All methods carry a 3s context timeout — memory ops are not on the
// hot path and should not hold a request open indefinitely.
type PGStore struct {
	pool   *pgxpool.Pool
	baseID string
}

// NewPGStore returns a PGStore. The pool must already be connected;
// PGStore does no connection management of its own. baseID defaults to
// "local" (single-base mode) until SetBaseID is called.
func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool, baseID: "local"}
}

// SetBaseID stamps this base's identity onto every node this store
// inserts from now on. Called once at startup with the BASE_ID env var;
// a blank id leaves the "local" default (single-base mode) in place, and
// the memory-sync endpoint never exposes "local"-tagged rows.
func (s *PGStore) SetBaseID(id string) {
	if id != "" {
		s.baseID = id
	}
}

// queryTimeout caps every PGStore operation. Memory writes/reads are
// not latency-critical; a stuck query should fail fast rather than pile
// up goroutines.
const queryTimeout = 3 * time.Second

// Insert adds a node. If node.ID is empty, the DB generates a UUID and
// it is written back into node.ID. CreatedAt/UpdatedAt are stamped by
// the DB default (now()) unless the caller already set them — the
// caller-set value wins so tests can pin timestamps.
func (s *PGStore) Insert(node *MemoryNode) error {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()

	node.BaseID = s.baseID

	if node.ID == "" {
		// Let DB generate the UUID; RETURNING fills it back in.
		var id string
		err := s.pool.QueryRow(ctx, `
			INSERT INTO life_memory_nodes (title, content, tags, base_id, created_at, updated_at)
			VALUES ($1, $2, $3, $4, COALESCE($5, now()), COALESCE($5, now()))
			RETURNING id, created_at, updated_at`,
			node.Title, node.Content, node.Tags, node.BaseID, nullableTime(node.CreatedAt),
		).Scan(&id, &node.CreatedAt, &node.UpdatedAt)
		if err != nil {
			return fmt.Errorf("lifememory insert: %w", err)
		}
		node.ID = id
		return nil
	}

	// Caller-supplied ID: insert it directly. On conflict (duplicate ID)
	// return an error rather than silently overwriting — memory nodes are
	// append-mostly and a collision is a caller bug.
	_, err := s.pool.Exec(ctx, `
		INSERT INTO life_memory_nodes (id, title, content, tags, base_id, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()), COALESCE($6, now()))`,
		node.ID, node.Title, node.Content, node.Tags, node.BaseID, nullableTime(node.CreatedAt),
	)
	if err != nil {
		return fmt.Errorf("lifememory insert: %w", err)
	}
	if node.CreatedAt.IsZero() {
		// Read back the DB-stamped time so the caller sees what landed.
		s.pool.QueryRow(ctx, `SELECT created_at FROM life_memory_nodes WHERE id = $1`, node.ID).Scan(&node.CreatedAt)
		node.UpdatedAt = node.CreatedAt
	}
	return nil
}

// Upsert inserts node if its ID is absent, or overwrites the stored copy
// only when node.UpdatedAt is strictly newer (Last-Write-Wins). Used by
// the inbound cross-base sync merge; unlike Insert it never errors on a
// duplicate ID and preserves the incoming BaseID rather than stamping
// this store's own.
func (s *PGStore) Upsert(node *MemoryNode) error {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	_, err := s.pool.Exec(ctx, `
		INSERT INTO life_memory_nodes (id, title, content, tags, base_id, created_at, updated_at, deleted_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (id) DO UPDATE SET
			title = EXCLUDED.title,
			content = EXCLUDED.content,
			tags = EXCLUDED.tags,
			base_id = EXCLUDED.base_id,
			updated_at = EXCLUDED.updated_at,
			deleted_at = EXCLUDED.deleted_at
		WHERE life_memory_nodes.updated_at < EXCLUDED.updated_at`,
		node.ID, node.Title, node.Content, node.Tags, node.BaseID, node.CreatedAt, node.UpdatedAt, node.DeletedAt,
	)
	if err != nil {
		return fmt.Errorf("lifememory upsert: %w", err)
	}
	return nil
}

// QueryUpdatedSince returns nodes with updated_at > since, oldest-first —
// the outbound feed for GET /memory/sync. Rows still tagged with the
// "local" sentinel (un-migrated legacy rows, or this base has no BASE_ID
// configured) are excluded so they never leak into another base's copy.
func (s *PGStore) QueryUpdatedSince(since time.Time) ([]*MemoryNode, error) {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	// No deleted_at IS NULL filter here — this is the sync outbound feed
	// and must emit tombstones (deleted_at IS NOT NULL) so peer bases
	// learn about deletions. Every other query method filters them out.
	return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes WHERE updated_at > $1 AND base_id <> 'local'
		ORDER BY updated_at ASC`, since)
}

// GetByID retrieves a single node. Returns ErrNodeNotFound when absent,
// matching MemStore.
func (s *PGStore) GetByID(id string) (*MemoryNode, error) {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	n, err := s.scanNode(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes WHERE id = $1 AND deleted_at IS NULL`, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNodeNotFound
	}
	return n, err
}

// QueryByTag returns nodes carrying the given tag, using the GIN index
// on tags (`tags @> ARRAY[...]`).
func (s *PGStore) QueryByTag(tag string) ([]*MemoryNode, error) {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes WHERE tags @> ARRAY[$1]::text[] AND deleted_at IS NULL
		ORDER BY created_at DESC`, tag)
}

// QueryByTags returns nodes matching ALL given tags (AND logic).
func (s *PGStore) QueryByTags(tags []string) ([]*MemoryNode, error) {
	if len(tags) == 0 {
		return []*MemoryNode{}, nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes WHERE tags @> $1::text[] AND deleted_at IS NULL
		ORDER BY created_at DESC`, tags)
}

// Delete soft-deletes a node by ID (sets deleted_at + bumps updated_at so
// the tombstone propagates via QueryUpdatedSince). Returns ErrNodeNotFound
// when the node is absent or already tombstoned — the external contract is
// identical to the old hard-delete.
func (s *PGStore) Delete(id string) error {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	tag, err := s.pool.Exec(ctx, `
		UPDATE life_memory_nodes
		SET deleted_at = now(), updated_at = now()
		WHERE id = $1 AND deleted_at IS NULL`, id)
	if err != nil {
		return fmt.Errorf("lifememory delete: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNodeNotFound
	}
	return nil
}

// Count returns the total node count.
func (s *PGStore) Count() (int, error) {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	var n int
	err := s.pool.QueryRow(ctx, `SELECT count(*) FROM life_memory_nodes WHERE deleted_at IS NULL`).Scan(&n)
	return n, err
}

// ── TimelineStore methods ────────────────────────────────────────────

// QueryByTimeRange returns nodes with created_at in [start, end). A
// zero end means no upper bound. Ordered oldest-first to match MemStore.
func (s *PGStore) QueryByTimeRange(start, end time.Time) ([]*MemoryNode, error) {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	if end.IsZero() {
		return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
			FROM life_memory_nodes WHERE created_at >= $1 AND deleted_at IS NULL
			ORDER BY created_at ASC`, start)
	}
	return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes WHERE created_at >= $1 AND created_at < $2 AND deleted_at IS NULL
		ORDER BY created_at ASC`, start, end)
}

// QueryByTagAndTimeRange is QueryByTimeRange restricted to nodes with
// the given tag.
func (s *PGStore) QueryByTagAndTimeRange(tag string, start, end time.Time) ([]*MemoryNode, error) {
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	if end.IsZero() {
		return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
			FROM life_memory_nodes WHERE tags @> ARRAY[$1]::text[] AND created_at >= $2 AND deleted_at IS NULL
			ORDER BY created_at ASC`, tag, start)
	}
	return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes WHERE tags @> ARRAY[$1]::text[] AND created_at >= $2 AND created_at < $3 AND deleted_at IS NULL
		ORDER BY created_at ASC`, tag, start, end)
}

// Search returns nodes whose title or content contains keyword,
// case-insensitive (ILIKE). Empty keyword → empty result, matching
// MemStore's "empty is not a wildcard" contract.
func (s *PGStore) Search(keyword string) ([]*MemoryNode, error) {
	if keyword == "" {
		return []*MemoryNode{}, nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), queryTimeout)
	defer cancel()
	pattern := "%" + escapeLike(keyword) + "%"
	return s.scanNodes(ctx, `SELECT id, title, content, tags, base_id, created_at, updated_at, deleted_at
		FROM life_memory_nodes
		WHERE (title ILIKE $1 OR content ILIKE $1) AND deleted_at IS NULL
		ORDER BY created_at DESC`, pattern)
}

// ── scan helpers ─────────────────────────────────────────────────────

func (s *PGStore) scanNode(ctx context.Context, query string, args ...interface{}) (*MemoryNode, error) {
	row := s.pool.QueryRow(ctx, query, args...)
	n := &MemoryNode{}
	err := row.Scan(&n.ID, &n.Title, &n.Content, &n.Tags, &n.BaseID, &n.CreatedAt, &n.UpdatedAt, &n.DeletedAt)
	if err != nil {
		return nil, err
	}
	return n, nil
}

func (s *PGStore) scanNodes(ctx context.Context, query string, args ...interface{}) ([]*MemoryNode, error) {
	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*MemoryNode
	for rows.Next() {
		n := &MemoryNode{}
		if err := rows.Scan(&n.ID, &n.Title, &n.Content, &n.Tags, &n.BaseID, &n.CreatedAt, &n.UpdatedAt, &n.DeletedAt); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

// nullableTime returns a pointer to t for COALESCE, or nil if t is zero
// (so the DB default now() applies).
func nullableTime(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	return &t
}

// escapeLike neutralizes % and _ in a user keyword so they match
// literally in an ILIKE pattern. Backslash is the default ESCAPE char.
func escapeLike(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return r.Replace(s)
}
