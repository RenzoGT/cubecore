-- name: GetActiveMember :one
-- Loads the viewer projection for an authenticated principal. Suspended or
-- missing members return no row so callers cannot tell the two apart.
SELECT id, handle, display_name, created_at
FROM members
WHERE id = $1 AND status = 'active';
