-- +goose Up
CREATE TABLE social_blocks (
    blocker_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    blocked_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);
CREATE INDEX social_blocks_blocked_idx ON social_blocks (blocked_id, blocker_id);

-- +goose StatementBegin
CREATE FUNCTION social_unblocked(viewer uuid, author uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT NOT EXISTS (
        SELECT 1 FROM social_blocks
        WHERE (blocker_id = viewer AND blocked_id = author)
           OR (blocker_id = author AND blocked_id = viewer)
    )
$$;
-- +goose StatementEnd

CREATE TABLE social_media (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    media_type text NOT NULL CHECK (media_type IN ('MP4', 'WEBM')),
    bytes_expected integer NOT NULL CHECK (bytes_expected BETWEEN 1 AND 33554432),
    bytes_received integer NOT NULL DEFAULT 0 CHECK (bytes_received IN (0, bytes_expected)),
    state text NOT NULL CHECK (state IN ('UPLOADING', 'PROCESSING', 'READY', 'FAILED', 'EXPIRED')),
    failure text CHECK (failure IN ('INVALID_VIDEO', 'LIMIT_EXCEEDED', 'PROCESSING_FAILED')),
    duration_ms integer CHECK (duration_ms BETWEEN 1 AND 600000),
    width integer CHECK (width > 0),
    height integer CHECK (height > 0),
    upload_expires_at timestamptz NOT NULL,
    retain_until timestamptz NOT NULL,
    lease_id uuid,
    lease_until timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    UNIQUE (owner_id, id),
    CHECK ((failure IS NOT NULL) = (state = 'FAILED')),
    CHECK (state <> 'READY' OR (duration_ms IS NOT NULL AND width IS NOT NULL AND height IS NOT NULL)),
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);
CREATE INDEX social_media_jobs_idx ON social_media (lease_until, upload_expires_at, id) WHERE state = 'PROCESSING';
CREATE INDEX social_media_cleanup_idx ON social_media (retain_until, id) WHERE state <> 'EXPIRED';
CREATE INDEX social_media_owner_idx ON social_media (owner_id, state);

-- Local adapter only. Payloads stay behind bounded capabilities and never
-- participate in a feed query. Separate storage can implement the same port.
CREATE TABLE social_local_objects (
    media_id uuid PRIMARY KEY REFERENCES social_media (id) ON DELETE CASCADE,
    video bytea NOT NULL CHECK (octet_length(video) BETWEEN 1 AND 33554432)
);

CREATE TABLE social_media_events (
    id uuid PRIMARY KEY,
    media_id uuid NOT NULL REFERENCES social_media (id) ON DELETE CASCADE,
    digest bytea NOT NULL CHECK (octet_length(digest) = 32),
    created_at timestamptz NOT NULL
);
CREATE INDEX social_media_events_media_idx ON social_media_events (media_id);

CREATE TABLE social_posts (
    id uuid PRIMARY KEY,
    author_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    revision integer NOT NULL CHECK (revision > 0),
    published_at timestamptz NOT NULL,
    edited_at timestamptz,
    deleted_at timestamptz,
    caption text NOT NULL CHECK (char_length(caption) <= 2000),
    audience text NOT NULL CHECK (audience IN ('APPROVED_FOLLOWERS', 'MEMBERS')),
    request_feedback boolean NOT NULL,
    media_id uuid,
    -- Only the reviewed projection, without private pointers into training.
    snapshot jsonb CHECK (jsonb_typeof(snapshot) = 'object'),
    lesson_id text,
    lesson_revision integer CHECK (lesson_revision > 0),
    FOREIGN KEY (author_id, media_id) REFERENCES social_media (owner_id, id),
    CHECK ((lesson_id IS NULL) = (lesson_revision IS NULL))
);
CREATE INDEX social_posts_time_idx ON social_posts (published_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX social_posts_author_idx ON social_posts (author_id, published_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX social_posts_media_idx ON social_posts (media_id) WHERE media_id IS NOT NULL;

CREATE TABLE social_previews (
    id uuid PRIMARY KEY,
    member_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    digest bytea NOT NULL CHECK (octet_length(digest) = 32),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX social_previews_expiry_idx ON social_previews (expires_at);

CREATE TABLE social_receipts (
    member_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    operation text NOT NULL,
    operation_id uuid NOT NULL,
    digest bytea NOT NULL CHECK (octet_length(digest) = 32),
    entity_id uuid NOT NULL,
    revision integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (member_id, operation, operation_id)
);
CREATE INDEX social_receipts_rate_idx ON social_receipts (member_id, operation, created_at DESC);

CREATE TABLE social_reactions (
    post_id uuid NOT NULL REFERENCES social_posts (id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('LIKE', 'LOVE', 'FIRE', 'CLAP')),
    PRIMARY KEY (post_id, member_id)
);
CREATE INDEX social_reactions_member_idx ON social_reactions (member_id);

CREATE TABLE social_saves (
    member_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    post_id uuid NOT NULL REFERENCES social_posts (id) ON DELETE CASCADE,
    PRIMARY KEY (member_id, post_id)
);
CREATE INDEX social_saves_post_idx ON social_saves (post_id);

CREATE TABLE social_comments (
    id uuid PRIMARY KEY,
    post_id uuid NOT NULL REFERENCES social_posts (id) ON DELETE CASCADE,
    author_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    parent_id uuid,
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
    created_at timestamptz NOT NULL,
    UNIQUE (post_id, id),
    FOREIGN KEY (post_id, parent_id) REFERENCES social_comments (post_id, id) ON DELETE CASCADE,
    CHECK (parent_id IS DISTINCT FROM id)
);
CREATE INDEX social_comments_page_idx ON social_comments (post_id, parent_id, created_at, id);
CREATE INDEX social_comments_author_idx ON social_comments (author_id);

CREATE TABLE social_outbox (
    id uuid PRIMARY KEY,
    post_id uuid NOT NULL REFERENCES social_posts (id) ON DELETE CASCADE,
    actor_id uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('PUBLISHED', 'EDITED', 'DELETED', 'REACTED', 'COMMENTED')),
    created_at timestamptz NOT NULL,
    delivered_at timestamptz,
    lease_id uuid,
    lease_until timestamptz,
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);
CREATE INDEX social_outbox_pending_idx ON social_outbox (created_at, id) WHERE delivered_at IS NULL;
CREATE INDEX social_outbox_post_idx ON social_outbox (post_id);

-- +goose Down
DROP TABLE social_outbox;
DROP TABLE social_comments;
DROP TABLE social_saves;
DROP TABLE social_reactions;
DROP TABLE social_receipts;
DROP TABLE social_previews;
DROP TABLE social_posts;
DROP TABLE social_media_events;
DROP TABLE social_local_objects;
DROP TABLE social_media;
DROP FUNCTION social_unblocked(uuid, uuid);
DROP TABLE social_blocks;
