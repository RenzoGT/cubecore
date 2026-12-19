-- Training sync queries (training-v1). Every statement filters by member_id.

-- name: EnsureHead :exec
INSERT INTO training_sync_heads (member_id, head_sequence, cursor_key, created_at, updated_at)
VALUES ($1, 0, $2, $3, $3)
ON CONFLICT (member_id) DO NOTHING;

-- name: LockHead :one
-- Serializes every writer of one member until the transaction ends.
SELECT head_sequence, cursor_key FROM training_sync_heads
 WHERE member_id = $1
   FOR UPDATE;

-- name: GetHead :one
SELECT head_sequence, cursor_key FROM training_sync_heads WHERE member_id = $1;

-- name: AdvanceHead :exec
UPDATE training_sync_heads SET head_sequence = $2, updated_at = $3 WHERE member_id = $1;

-- name: GetReceipt :one
SELECT command, kind, entity_id, revision, sequence FROM training_receipts
 WHERE member_id = $1 AND operation_id = $2;

-- name: InsertReceipt :exec
INSERT INTO training_receipts (member_id, operation_id, command, kind, entity_id, revision, sequence, committed_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8);

-- name: GetSession :one
SELECT event, mode, revision FROM training_sessions WHERE member_id = $1 AND id = $2;

-- name: InsertSession :exec
INSERT INTO training_sessions (member_id, id, event, mode, name, created_at, revision, committed_at)
VALUES ($1, $2, $3, $4, $5, $6, 1, $7);

-- name: GetAttempt :one
SELECT session_id, event, mode, occurred_at, source_order, source, raw_ms, inspection_ms,
       interrupted, presentation_id, setup_source, notation, generator, generator_version,
       incidents, override, revision, deleted_at
  FROM training_attempts
 WHERE member_id = $1 AND id = $2;

-- name: PresentationUsed :one
SELECT EXISTS (
    SELECT 1 FROM training_attempts WHERE member_id = $1 AND presentation_id = $2
);

-- name: InsertAttempt :exec
INSERT INTO training_attempts (
    member_id, id, session_id, event, mode, occurred_at, source_order, source, raw_ms,
    inspection_ms, interrupted, presentation_id, setup_source, notation, generator,
    generator_version, incidents, override, revision, committed_at
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 1, $19
);

-- name: UpdateAttemptScoring :exec
UPDATE training_attempts
   SET incidents = $3, override = $4, revision = $5, committed_at = $6
 WHERE member_id = $1 AND id = $2 AND deleted_at IS NULL;

-- name: DeleteAttempt :exec
UPDATE training_attempts
   SET revision = $3, committed_at = $4, deleted_at = $4
 WHERE member_id = $1 AND id = $2 AND deleted_at IS NULL;

-- name: InsertChange :exec
INSERT INTO training_changes (member_id, sequence, kind, entity_id, revision, payload, deleted_at, committed_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8);

-- name: LatestChange :one
SELECT sequence, kind, entity_id, revision, payload, deleted_at, committed_at
  FROM training_changes
 WHERE member_id = $1 AND kind = $2 AND entity_id = $3
 ORDER BY sequence DESC
 LIMIT 1;

-- name: ListChanges :many
SELECT sequence, kind, entity_id, revision, payload, deleted_at, committed_at
  FROM training_changes
 WHERE member_id = $1 AND sequence > $2
 ORDER BY sequence
 LIMIT $3;

-- name: ListSnapshot :many
-- The latest change of every entity at or before the watermark, tombstones
-- included, ordered by that change's sequence. Later writes are invisible,
-- so every page of one snapshot sees the same set.
SELECT sequence, kind, entity_id, revision, payload, deleted_at, committed_at
  FROM (
        SELECT DISTINCT ON (c.kind, c.entity_id)
               c.sequence, c.kind, c.entity_id, c.revision, c.payload, c.deleted_at, c.committed_at
          FROM training_changes c
         WHERE c.member_id = sqlc.arg(member_id) AND c.sequence <= sqlc.arg(watermark)
         ORDER BY c.kind, c.entity_id, c.sequence DESC
       ) latest
 WHERE sequence > sqlc.arg(after_sequence)
 ORDER BY sequence
 LIMIT sqlc.arg(page_limit);

-- name: CountMemberTraining :one
-- Owner-scoped totals for G1 and support. Never joins another member.
SELECT
    (SELECT count(*) FROM training_sessions s WHERE s.member_id = $1)::bigint AS sessions,
    (SELECT count(*) FROM training_attempts a WHERE a.member_id = $1 AND a.deleted_at IS NULL)::bigint AS attempts,
    (SELECT count(*) FROM training_attempts a WHERE a.member_id = $1 AND a.deleted_at IS NOT NULL)::bigint AS tombstones,
    (SELECT count(*) FROM training_changes c WHERE c.member_id = $1)::bigint AS changes,
    (SELECT count(*) FROM training_receipts r WHERE r.member_id = $1)::bigint AS receipts,
    COALESCE((SELECT h.head_sequence FROM training_sync_heads h WHERE h.member_id = $1), 0)::bigint AS head;
