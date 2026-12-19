-- +goose Up
-- Directed follow relationships (PROFILE-02 to PROFILE-05). One row per pair:
-- a repeated request finds the existing row instead of adding another.
CREATE TABLE follows (
    follower_id uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    followed_id uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    state       text        NOT NULL,
    requested_at timestamptz NOT NULL,
    accepted_at timestamptz,
    PRIMARY KEY (follower_id, followed_id),
    CONSTRAINT follows_not_self CHECK (follower_id <> followed_id),
    CONSTRAINT follows_state_known CHECK (state IN ('pending', 'accepted')),
    CONSTRAINT follows_accepted_time CHECK ((state = 'accepted') = (accepted_at IS NOT NULL))
);
-- Followers and pending requests of one member, newest first.
CREATE INDEX follows_followed_idx ON follows (followed_id, state, requested_at DESC, follower_id);

-- +goose Down
DROP TABLE follows;
