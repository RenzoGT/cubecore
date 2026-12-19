-- Owner-scoped training totals for G1 (training-v1, BE3). Read-only.
-- Run against the Go service database with the member ID from `me`:
--   psql "$CUBECORE_API_DATABASE_URL" -v member=<member uuid> -f docs/g1-training-count.sql
-- Expected for the shared fixture after the lost-acknowledgement replays:
--   sessions 1, attempts 5, tombstones 0, changes 6, receipts 6, head 6.
SELECT
    (SELECT count(*) FROM training_sessions s WHERE s.member_id = :'member')::bigint AS sessions,
    (SELECT count(*) FROM training_attempts a WHERE a.member_id = :'member' AND a.deleted_at IS NULL)::bigint AS attempts,
    (SELECT count(*) FROM training_attempts a WHERE a.member_id = :'member' AND a.deleted_at IS NOT NULL)::bigint AS tombstones,
    (SELECT count(*) FROM training_changes c WHERE c.member_id = :'member')::bigint AS changes,
    (SELECT count(*) FROM training_receipts r WHERE r.member_id = :'member')::bigint AS receipts,
    COALESCE((SELECT h.head_sequence FROM training_sync_heads h WHERE h.member_id = :'member'), 0)::bigint AS head;
