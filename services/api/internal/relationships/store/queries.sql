-- name: GetProfileByHandle :one
-- Suspended members are invisible, like missing ones.
SELECT id, handle, display_name, visibility, statistics_visibility
FROM members WHERE handle_normalized = $1 AND status = 'active';

-- name: GetProfileByID :one
SELECT id, handle, display_name, visibility, statistics_visibility
FROM members WHERE id = $1 AND status = 'active';

-- name: LockProfile :one
-- Serializes follow decisions against visibility changes for one member.
SELECT id, visibility FROM members WHERE id = $1 AND status = 'active' FOR UPDATE;

-- name: PairUnblocked :one
SELECT social_unblocked(sqlc.arg(viewer)::uuid, sqlc.arg(member)::uuid)::boolean;

-- name: GetFollowState :one
SELECT state FROM follows WHERE follower_id = $1 AND followed_id = $2;

-- name: InsertFollow :one
-- Idempotent: a repeated request keeps the existing row and its state.
INSERT INTO follows (follower_id, followed_id, state, requested_at, accepted_at)
VALUES ($1, $2, sqlc.arg('state')::text, $3, CASE WHEN sqlc.arg('state')::text = 'accepted' THEN $3::timestamptz END)
ON CONFLICT (follower_id, followed_id) DO UPDATE SET state = follows.state
RETURNING state;

-- name: AcceptFollow :execrows
-- Only rows where the actor is the followed member can change.
UPDATE follows SET state = 'accepted', accepted_at = $3
WHERE follower_id = $1 AND followed_id = $2 AND state = 'pending';

-- name: DeletePendingFollow :execrows
DELETE FROM follows WHERE follower_id = $1 AND followed_id = $2 AND state = 'pending';

-- name: DeleteFollow :execrows
DELETE FROM follows WHERE follower_id = $1 AND followed_id = $2;

-- name: CountFollows :one
SELECT
  (SELECT count(*) FROM follows f JOIN members m ON m.id = f.follower_id
    WHERE f.followed_id = sqlc.arg(followed_id)::uuid AND f.state = 'accepted' AND m.status = 'active' AND social_unblocked(sqlc.arg(viewer)::uuid, m.id))::int AS followers,
  (SELECT count(*) FROM follows f JOIN members m ON m.id = f.followed_id
    WHERE f.follower_id = sqlc.arg(followed_id)::uuid AND f.state = 'accepted' AND m.status = 'active' AND social_unblocked(sqlc.arg(viewer)::uuid, m.id))::int AS following;

-- name: ListFollowers :many
-- Keyset page of accepted followers, newest request first.
SELECT m.id, m.handle, m.display_name, f.requested_at
FROM follows f JOIN members m ON m.id = f.follower_id
WHERE f.followed_id = sqlc.arg(followed_id)::uuid AND f.state = 'accepted' AND m.status = 'active' AND social_unblocked(sqlc.arg(viewer)::uuid, m.id)
  AND (sqlc.narg('after_time')::timestamptz IS NULL
       OR (f.requested_at, f.follower_id) < (sqlc.narg('after_time')::timestamptz, sqlc.narg('after_id')::uuid))
ORDER BY f.requested_at DESC, f.follower_id DESC
LIMIT sqlc.arg(page_limit)::int;

-- name: ListPendingRequests :many
SELECT m.id, m.handle, m.display_name, f.requested_at
FROM follows f JOIN members m ON m.id = f.follower_id
WHERE f.followed_id = sqlc.arg(followed_id)::uuid AND f.state = 'pending' AND m.status = 'active' AND social_unblocked(f.followed_id, m.id)
  AND (sqlc.narg('after_time')::timestamptz IS NULL
       OR (f.requested_at, f.follower_id) < (sqlc.narg('after_time')::timestamptz, sqlc.narg('after_id')::uuid))
ORDER BY f.requested_at DESC, f.follower_id DESC
LIMIT sqlc.arg(page_limit)::int;

-- name: UpdateProfile :exec
UPDATE members
SET display_name = COALESCE(sqlc.narg('display_name'), display_name),
    visibility = COALESCE(sqlc.narg('visibility'), visibility),
    statistics_visibility = COALESCE(sqlc.narg('statistics_visibility'), statistics_visibility),
    updated_at = $2
WHERE id = $1 AND status = 'active';
