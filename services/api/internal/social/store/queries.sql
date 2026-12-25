-- name: LockMember :one
SELECT id, visibility, updated_at FROM members
WHERE id = $1 AND status = 'active' FOR UPDATE;

-- name: LockPair :many
-- Two members change together, always in ascending order. NO KEY UPDATE
-- excludes every other writer here without blocking foreign key checks.
SELECT id FROM members WHERE id = ANY(sqlc.arg(ids)::uuid[]) AND status = 'active' ORDER BY id FOR NO KEY UPDATE;

-- name: LockSession :one
SELECT f.id FROM session_families f JOIN session_access_secrets a ON a.family_id = f.id
WHERE f.id = $1 AND f.member_id = $2 AND f.revoked_at IS NULL AND a.revoked_at IS NULL
  AND f.absolute_expires_at > sqlc.arg(now) AND a.expires_at > sqlc.arg(now)
  AND a.digest = sqlc.arg(access_digest)::bytea
FOR SHARE OF f, a;

-- name: GetReceipt :one
SELECT digest, entity_id, revision FROM social_receipts
WHERE member_id = $1 AND operation = $2 AND operation_id = $3;

-- name: InsertReceipt :exec
INSERT INTO social_receipts (member_id, operation, operation_id, digest, entity_id, revision, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7);

-- name: CountReceipts :one
SELECT count(*) FROM social_receipts WHERE member_id = $1 AND operation = $2 AND created_at > $3;

-- name: InsertPreview :exec
INSERT INTO social_previews (id, member_id, digest, created_at, expires_at) VALUES ($1, $2, $3, $4, $5);

-- name: GetPreview :one
SELECT digest FROM social_previews WHERE id = $1 AND member_id = $2 AND expires_at > $3 FOR UPDATE;

-- name: DeletePreview :exec
DELETE FROM social_previews WHERE id = $1;

-- name: DeleteExpiredPreviews :exec
DELETE FROM social_previews WHERE id IN (
    SELECT p.id FROM social_previews p WHERE p.expires_at <= $1 ORDER BY p.expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
);

-- name: CountPreviews :one
SELECT count(*) FROM social_previews WHERE member_id = $1 AND created_at > $2;

-- name: LockTrainingHead :one
SELECT member_id FROM training_sync_heads WHERE member_id = $1 FOR SHARE;

-- name: GetAttempt :one
SELECT * FROM training_attempts WHERE member_id = $1 AND id = $2;

-- name: GetAverageWindow :many
SELECT * FROM training_attempts
WHERE member_id = $1 AND session_id = $2 AND deleted_at IS NULL
  AND (occurred_at, source_order, id) <= (sqlc.arg(at)::timestamptz, sqlc.arg(order_key)::bigint, sqlc.arg(attempt_id)::uuid)
ORDER BY occurred_at DESC, source_order DESC, id DESC LIMIT 12;

-- name: InsertPost :exec
INSERT INTO social_posts
(id, author_id, revision, published_at, caption, audience, request_feedback, media_id, snapshot, lesson_id, lesson_revision)
VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9, $10);

-- name: LockPost :one
SELECT * FROM social_posts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE;

-- name: EditPost :exec
UPDATE social_posts SET caption = $2, audience = $3, edited_at = $4, revision = revision + 1 WHERE id = $1;

-- name: DeletePost :exec
UPDATE social_posts SET caption = '', snapshot = NULL, lesson_id = NULL, lesson_revision = NULL,
  media_id = NULL, deleted_at = $2, revision = revision + 1 WHERE id = $1;

-- name: DeletePostInteractions :exec
WITH saves AS (DELETE FROM social_saves s WHERE s.post_id = $1),
     reactions AS (DELETE FROM social_reactions r WHERE r.post_id = $1)
DELETE FROM social_comments c WHERE c.post_id = $1;

-- name: ReadPosts :many
WITH visible AS MATERIALIZED (
    SELECT p.*, m.handle, m.display_name,
           COALESCE(f.state, '')::text AS follow_state,
           (v.post_id IS NOT NULL)::boolean AS viewer_saved,
           media.duration_ms, media.width, media.height
    FROM social_posts p
    JOIN members m ON m.id = p.author_id AND m.status = 'active'
    LEFT JOIN follows f ON f.follower_id = sqlc.arg(viewer)::uuid AND f.followed_id = p.author_id
    LEFT JOIN social_saves v ON v.member_id = sqlc.arg(viewer)::uuid AND v.post_id = p.id
    LEFT JOIN social_media media ON media.id = p.media_id AND media.state = 'READY'
    WHERE p.deleted_at IS NULL
      AND (p.media_id IS NULL OR media.id IS NOT NULL)
      AND social_unblocked(sqlc.arg(viewer)::uuid, p.author_id)
      AND (p.author_id = sqlc.arg(viewer)::uuid OR f.state = 'accepted'
           OR (m.visibility = 'public' AND p.audience = 'MEMBERS'))
      AND CASE sqlc.arg(feed)::text
            WHEN 'DETAIL' THEN p.id = sqlc.narg(post_id)::uuid
            WHEN 'FOLLOWING' THEN f.state = 'accepted'
            WHEN 'DISCOVERY' THEN m.visibility = 'public' AND p.audience = 'MEMBERS'
            WHEN 'SAVED' THEN v.post_id IS NOT NULL
            ELSE false
          END
      AND (sqlc.narg(after_time)::timestamptz IS NULL OR
           (p.published_at, p.id) < (sqlc.narg(after_time)::timestamptz, sqlc.narg(after_id)::uuid))
    ORDER BY p.published_at DESC, p.id DESC
    LIMIT sqlc.arg(page_limit)::int
)
SELECT visible.*,
       (SELECT count(*) FROM social_reactions r JOIN members m ON m.id = r.member_id AND m.status = 'active'
        WHERE r.post_id = visible.id AND social_unblocked(sqlc.arg(viewer)::uuid, r.member_id) AND social_unblocked(visible.author_id, r.member_id))::int AS reaction_count,
       (SELECT count(*) FROM social_comments c JOIN members m ON m.id = c.author_id AND m.status = 'active'
        WHERE c.post_id = visible.id AND social_unblocked(sqlc.arg(viewer)::uuid, c.author_id) AND social_unblocked(visible.author_id, c.author_id)
          AND (c.parent_id IS NULL OR EXISTS (
              SELECT 1 FROM social_comments root JOIN members a ON a.id = root.author_id AND a.status = 'active'
              WHERE root.id = c.parent_id AND social_unblocked(sqlc.arg(viewer)::uuid, root.author_id) AND social_unblocked(visible.author_id, root.author_id))))::int AS comment_count,
       COALESCE((SELECT kind FROM social_reactions WHERE post_id = visible.id AND member_id = sqlc.arg(viewer)::uuid), '')::text AS viewer_reaction
FROM visible ORDER BY published_at DESC, id DESC;

-- name: LockFollow :exec
SELECT 1 FROM follows WHERE follower_id = $1 AND followed_id = $2 FOR SHARE;

-- name: UpsertReaction :execrows
INSERT INTO social_reactions (post_id, member_id, kind) VALUES ($1, $2, $3)
ON CONFLICT (post_id, member_id) DO UPDATE SET kind = EXCLUDED.kind WHERE social_reactions.kind <> EXCLUDED.kind;

-- name: DeleteReaction :execrows
DELETE FROM social_reactions r WHERE r.post_id = $1 AND member_id = $2;

-- name: InsertSave :exec
INSERT INTO social_saves (member_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: DeleteSave :exec
DELETE FROM social_saves WHERE member_id = $1 AND post_id = $2;

-- name: InsertComment :exec
INSERT INTO social_comments (id, post_id, author_id, parent_id, body, created_at) VALUES ($1, $2, $3, $4, $5, $6);

-- name: ReadComments :many
SELECT c.*, m.handle, m.display_name,
      (SELECT count(*) FROM social_comments x JOIN members a ON a.id = x.author_id AND a.status = 'active'
       WHERE x.post_id = c.post_id AND x.parent_id = c.id AND social_unblocked(sqlc.arg(viewer)::uuid, x.author_id) AND social_unblocked(p.author_id, x.author_id))::int AS reply_count
FROM social_comments c
JOIN social_posts p ON p.id = c.post_id
JOIN members m ON m.id = c.author_id AND m.status = 'active'
LEFT JOIN social_comments root ON root.id = c.parent_id
LEFT JOIN members root_author ON root_author.id = root.author_id AND root_author.status = 'active'
WHERE c.post_id = sqlc.arg(post)::uuid
  AND social_unblocked(sqlc.arg(viewer)::uuid, c.author_id) AND social_unblocked(p.author_id, c.author_id)
  AND (c.parent_id IS NULL OR (root_author.id IS NOT NULL AND social_unblocked(sqlc.arg(viewer)::uuid, root.author_id) AND social_unblocked(p.author_id, root.author_id)))
  AND CASE WHEN sqlc.narg(comment_id)::uuid IS NOT NULL THEN c.id = sqlc.narg(comment_id)::uuid
           ELSE c.parent_id IS NOT DISTINCT FROM sqlc.narg(parent)::uuid END
  AND (sqlc.narg(after_time)::timestamptz IS NULL OR
       (c.created_at, c.id) > (sqlc.narg(after_time)::timestamptz, sqlc.narg(after_id)::uuid))
ORDER BY c.created_at, c.id LIMIT sqlc.arg(page_limit)::int;

-- name: ReadReactions :many
SELECT r.member_id, r.kind, m.handle, m.display_name
FROM social_reactions r JOIN members m ON m.id = r.member_id AND m.status = 'active'
WHERE r.post_id = sqlc.arg(post)::uuid
  AND social_unblocked(sqlc.arg(viewer)::uuid, r.member_id)
  AND (sqlc.narg(after_id)::uuid IS NULL OR r.member_id > sqlc.narg(after_id)::uuid)
ORDER BY r.member_id LIMIT sqlc.arg(page_limit)::int;

-- name: InsertBlock :exec
INSERT INTO social_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: DeleteBlock :exec
DELETE FROM social_blocks WHERE blocker_id = $1 AND blocked_id = $2;

-- name: DeletePairFollows :exec
DELETE FROM follows WHERE (follower_id = $1 AND followed_id = $2) OR (follower_id = $2 AND followed_id = $1);

-- name: InsertOutbox :exec
INSERT INTO social_outbox (id, post_id, actor_id, kind, created_at) VALUES ($1, $2, $3, $4, $5);

-- name: ClaimOutbox :one
UPDATE social_outbox SET lease_id = sqlc.arg(lease_id), lease_until = sqlc.arg(lease_until)
WHERE id = (
    SELECT x.id FROM social_outbox x WHERE x.delivered_at IS NULL AND (x.lease_until IS NULL OR x.lease_until <= sqlc.arg(now))
    ORDER BY x.created_at, x.id LIMIT 1 FOR UPDATE SKIP LOCKED
)
RETURNING id, post_id, actor_id, kind;

-- name: AckOutbox :execrows
UPDATE social_outbox SET delivered_at = sqlc.arg(now), lease_id = NULL, lease_until = NULL
WHERE id = $1 AND lease_id = $2 AND lease_until > sqlc.arg(now);

-- name: InsertMedia :one
INSERT INTO social_media (id, owner_id, media_type, bytes_expected, state, upload_expires_at, retain_until)
VALUES ($1, $2, $3, $4, 'UPLOADING', $5, $6) RETURNING *;

-- name: ReadOwnedMedia :one
SELECT * FROM social_media WHERE id = $1 AND owner_id = $2;

-- name: LockOwnedMedia :one
SELECT * FROM social_media WHERE id = $1 AND owner_id = $2 FOR UPDATE;

-- name: LockMediaByID :one
SELECT * FROM social_media WHERE id = $1 FOR UPDATE;

-- name: CountOpenMedia :one
SELECT count(*) FROM social_media WHERE owner_id = $1 AND state IN ('UPLOADING', 'PROCESSING', 'READY')
  AND NOT EXISTS (SELECT 1 FROM social_posts WHERE social_posts.media_id = social_media.id);

-- name: MediaLinked :one
SELECT EXISTS (SELECT 1 FROM social_posts WHERE media_id = $1);

-- name: InsertLocalObject :execrows
INSERT INTO social_local_objects (media_id, video) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: ReadLocalObject :one
SELECT video FROM social_local_objects WHERE media_id = $1;

-- name: DeleteLocalObject :exec
DELETE FROM social_local_objects WHERE media_id = $1;

-- name: StartProcessing :exec
UPDATE social_media SET state = 'PROCESSING', bytes_received = bytes_expected WHERE id = $1 AND state = 'UPLOADING';

-- name: ClaimMedia :one
-- Reconcile an exhausted job under the same row lock used by callbacks
-- and claims. Discard its private bytes in the same statement.
WITH candidate AS (
    SELECT m.id, (m.attempts >= sqlc.arg(attempt_limit)::int)::boolean AS exhausted
    FROM social_media m
    WHERE m.state = 'PROCESSING' AND (m.lease_until IS NULL OR m.lease_until <= sqlc.arg(now))
    ORDER BY m.upload_expires_at, m.id LIMIT 1 FOR UPDATE SKIP LOCKED
), claimed AS (
    UPDATE social_media m SET
        state = CASE WHEN c.exhausted THEN 'FAILED' ELSE m.state END,
        failure = CASE WHEN c.exhausted THEN 'PROCESSING_FAILED' ELSE NULL END,
        attempts = CASE WHEN c.exhausted THEN m.attempts ELSE m.attempts + 1 END,
        lease_id = CASE WHEN c.exhausted THEN NULL ELSE sqlc.arg(lease_id)::uuid END,
        lease_until = CASE WHEN c.exhausted THEN NULL ELSE sqlc.arg(lease_until)::timestamptz END
    FROM candidate c WHERE m.id = c.id
    RETURNING m.*
), discarded AS (
    DELETE FROM social_local_objects o USING claimed c
    WHERE o.media_id = c.id AND c.state = 'FAILED'
)
SELECT * FROM claimed;

-- name: FinishMedia :exec
UPDATE social_media SET state = $2, failure = $3, duration_ms = $4, width = $5, height = $6,
  lease_id = NULL, lease_until = NULL
WHERE id = $1;

-- name: InsertMediaEvent :execrows
INSERT INTO social_media_events (id, media_id, digest, created_at) VALUES ($1, $2, $3, $4)
ON CONFLICT DO NOTHING;

-- name: GetMediaEvent :one
SELECT digest FROM social_media_events WHERE id = $1 AND media_id = $2;

-- name: ExpireMedia :one
UPDATE social_media SET state = 'EXPIRED', failure = NULL, lease_id = NULL, lease_until = NULL WHERE id = $1 RETURNING *;

-- name: ClaimExpiredMedia :many
-- A final attempt must be allowed to finish or reconcile after its lease.
-- Its terminal failure remains visible after the unlinked object retention.
SELECT id FROM social_media
WHERE state <> 'EXPIRED' AND (retain_until <= sqlc.arg(now) OR (state = 'UPLOADING' AND upload_expires_at <= sqlc.arg(now)))
 AND NOT (attempts >= sqlc.arg(attempt_limit)::int AND
          (state = 'PROCESSING' OR (state = 'FAILED' AND failure IS NOT DISTINCT FROM 'PROCESSING_FAILED')))
 AND NOT EXISTS (SELECT 1 FROM social_posts WHERE social_posts.media_id = social_media.id)
ORDER BY retain_until, id LIMIT 20 FOR UPDATE SKIP LOCKED;

-- name: ExtendRetention :exec
UPDATE social_media SET retain_until = GREATEST(retain_until, sqlc.arg(until_at)::timestamptz) WHERE id = $1;

-- name: ReadReadyObject :one
SELECT m.media_type, obj.video FROM social_media m JOIN social_local_objects obj ON obj.media_id = m.id
WHERE m.id = $1 AND m.state = 'READY';
