-- name: LockMembers :many
-- Every contact change takes its members here, in ascending order. NO KEY
-- UPDATE excludes the other writers without blocking foreign key checks.
SELECT id, (status = 'active')::boolean AS active FROM members
WHERE id = ANY(sqlc.arg(ids)::uuid[]) ORDER BY id FOR NO KEY UPDATE;

-- name: LockSession :one
SELECT f.id FROM session_families f JOIN session_access_secrets a ON a.family_id = f.id
WHERE f.id = $1 AND f.member_id = $2 AND f.revoked_at IS NULL AND a.revoked_at IS NULL
  AND f.absolute_expires_at > sqlc.arg(now) AND a.expires_at > sqlc.arg(now)
  AND a.digest = sqlc.arg(access_digest)::bytea
FOR SHARE OF f, a;

-- name: LockPairFollows :exec
-- A direct start depends on both follows until it commits.
SELECT 1 FROM follows
WHERE (follower_id = sqlc.arg(a)::uuid AND followed_id = sqlc.arg(b)::uuid)
   OR (follower_id = sqlc.arg(b)::uuid AND followed_id = sqlc.arg(a)::uuid)
ORDER BY follower_id FOR SHARE;

-- name: GetReceipt :one
SELECT digest, entity_id FROM social_receipts
WHERE member_id = $1 AND operation = $2 AND operation_id = $3;

-- name: InsertReceipt :exec
INSERT INTO social_receipts (member_id, operation, operation_id, digest, entity_id, created_at)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: ReadPairs :many
-- Everything the contact rules need about one member and each counterpart.
SELECT peer.id::uuid AS peer_id,
       COALESCE(me.status = 'active', false)::boolean AS viewer_active,
       COALESCE(other.status = 'active', false)::boolean AS peer_active,
       EXISTS (SELECT 1 FROM social_blocks WHERE blocker_id = sqlc.arg(viewer)::uuid AND blocked_id = peer.id)::boolean AS viewer_blocks,
       EXISTS (SELECT 1 FROM social_blocks WHERE blocker_id = peer.id AND blocked_id = sqlc.arg(viewer)::uuid)::boolean AS peer_blocks,
       EXISTS (SELECT 1 FROM follows WHERE follower_id = sqlc.arg(viewer)::uuid AND followed_id = peer.id AND state = 'accepted')::boolean AS viewer_follows,
       EXISTS (SELECT 1 FROM follows WHERE follower_id = peer.id AND followed_id = sqlc.arg(viewer)::uuid AND state = 'accepted')::boolean AS peer_follows,
       EXISTS (SELECT 1 FROM dm_contact_pauses WHERE member_id = sqlc.arg(viewer)::uuid AND paused_for_id = peer.id)::boolean AS viewer_paused,
       COALESCE(box.request_policy, 'MEMBERS')::text AS peer_policy,
       r.id AS request_id,
       COALESCE(r.sender_id = sqlc.arg(viewer)::uuid, false)::boolean AS viewer_sent,
       COALESCE(r.state = 'PENDING', false)::boolean AS request_waiting,
       c.id AS conversation_id,
       COALESCE(c.state = 'ACTIVE', false)::boolean AS conversation_active
FROM unnest(sqlc.arg(peers)::uuid[]) AS peer(id)
LEFT JOIN members me ON me.id = sqlc.arg(viewer)::uuid
LEFT JOIN members other ON other.id = peer.id
LEFT JOIN dm_mailboxes box ON box.member_id = peer.id
LEFT JOIN dm_requests r ON r.member_low = LEAST(sqlc.arg(viewer)::uuid, peer.id)
    AND r.member_high = GREATEST(sqlc.arg(viewer)::uuid, peer.id) AND r.state IN ('PENDING', 'DECLINED')
LEFT JOIN dm_conversations c ON c.member_low = LEAST(sqlc.arg(viewer)::uuid, peer.id)
    AND c.member_high = GREATEST(sqlc.arg(viewer)::uuid, peer.id);

-- name: ListPeers :many
-- Counterparts whose lists can change when this member's own access changes.
SELECT c.member_high::uuid AS peer_id FROM dm_conversations c WHERE c.member_low = sqlc.arg(member)::uuid
UNION SELECT c.member_low FROM dm_conversations c WHERE c.member_high = sqlc.arg(member)::uuid
UNION SELECT r.member_high FROM dm_requests r WHERE r.member_low = sqlc.arg(member)::uuid AND r.state IN ('PENDING', 'DECLINED')
UNION SELECT r.member_low FROM dm_requests r WHERE r.member_high = sqlc.arg(member)::uuid AND r.state IN ('PENDING', 'DECLINED');

-- name: GetPolicy :one
SELECT request_policy FROM dm_mailboxes WHERE member_id = $1;

-- name: SetPolicy :exec
-- Called only for a different value, because the revision always moves.
INSERT INTO dm_mailboxes (member_id, request_policy, revision) VALUES ($1, $2, 1)
ON CONFLICT (member_id) DO UPDATE SET request_policy = EXCLUDED.request_policy, revision = dm_mailboxes.revision + 1;

-- name: BumpMailbox :exec
INSERT INTO dm_mailboxes (member_id, revision) VALUES ($1, 1)
ON CONFLICT (member_id) DO UPDATE SET revision = dm_mailboxes.revision + 1;

-- name: LockMailboxes :exec
SELECT 1 FROM dm_mailboxes WHERE member_id = ANY(sqlc.arg(ids)::uuid[]) ORDER BY member_id FOR UPDATE;

-- name: BumpLockedMailboxes :exec
-- Callers hold these rows through LockMailboxes. A member without a mailbox
-- never shared anything, so there is no revision to move.
UPDATE dm_mailboxes SET revision = revision + 1 WHERE member_id = ANY(sqlc.arg(ids)::uuid[]);

-- name: SpentBudget :one
SELECT count(*)::int AS spent, COALESCE(min(occurred_at), sqlc.arg(since))::timestamptz AS oldest
FROM dm_budget_events WHERE member_id = $1 AND budget = $2 AND occurred_at > sqlc.arg(since)::timestamptz;

-- name: DeleteSpentBudget :exec
DELETE FROM dm_budget_events WHERE member_id = $1 AND budget = $2 AND occurred_at <= sqlc.arg(until)::timestamptz;

-- name: InsertBudget :exec
INSERT INTO dm_budget_events (member_id, budget, occurred_at) VALUES ($1, $2, $3);

-- name: InsertRequest :exec
INSERT INTO dm_requests (id, member_low, member_high, sender_id, body, state, sent_at)
VALUES ($1, $2, $3, $4, $5, 'PENDING', $6);

-- name: GetRequest :one
SELECT * FROM dm_requests WHERE id = $1;

-- name: SetRequestState :exec
UPDATE dm_requests SET state = $2 WHERE id = $1;

-- name: InsertPause :exec
INSERT INTO dm_contact_pauses (member_id, paused_for_id, paused_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING;

-- name: DeletePauses :exec
DELETE FROM dm_contact_pauses
WHERE (member_id = sqlc.arg(a)::uuid AND paused_for_id = sqlc.arg(b)::uuid)
   OR (member_id = sqlc.arg(b)::uuid AND paused_for_id = sqlc.arg(a)::uuid);

-- name: OpenConversation :one
INSERT INTO dm_conversations (id, member_low, member_high, state, last_position) VALUES ($1, $2, $3, 'ACTIVE', 0)
ON CONFLICT (member_low, member_high) DO UPDATE SET state = 'ACTIVE' RETURNING id;

-- name: EndConversation :exec
UPDATE dm_conversations SET state = 'ENDED' WHERE id = $1;

-- name: AddParticipants :exec
INSERT INTO dm_participants (conversation_id, member_low, member_high, member_id, last_activity_at)
SELECT c.id, c.member_low, c.member_high, m.id, sqlc.arg(at)::timestamptz
FROM dm_conversations c CROSS JOIN LATERAL unnest(ARRAY[c.member_low, c.member_high]) AS m(id)
WHERE c.id = sqlc.arg(conversation)::uuid
ON CONFLICT (conversation_id, member_id) DO NOTHING;

-- name: NextPosition :one
UPDATE dm_conversations SET last_position = last_position + 1 WHERE id = $1 RETURNING last_position;

-- name: InsertMessage :exec
INSERT INTO dm_messages (conversation_id, position, id, sender_id, body, sent_at) VALUES ($1, $2, $3, $4, $5, $6);

-- name: TouchParticipants :exec
UPDATE dm_participants SET last_activity_at = sqlc.arg(at)::timestamptz,
    last_read_position = CASE WHEN member_id = ANY(sqlc.arg(readers)::uuid[]) THEN sqlc.arg(position)::int ELSE last_read_position END
WHERE conversation_id = sqlc.arg(conversation)::uuid;
