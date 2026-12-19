-- +goose Up
-- Members own every product record. This first table holds only the identifiers
-- the viewer contract needs. Credentials, email keys, sessions and the full
-- handle format policy arrive with BE2 in their own reviewed migrations.
CREATE TABLE members (
    id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    handle            text        NOT NULL,
    -- Case-insensitive uniqueness (PROFILE-01). BE2 owns the normalization rule.
    handle_normalized text        NOT NULL,
    display_name      text        NOT NULL,
    -- Private account state. Never exposed through GraphQL.
    status            text        NOT NULL DEFAULT 'active',
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT members_handle_normalized_key UNIQUE (handle_normalized),
    CONSTRAINT members_display_name_present CHECK (char_length(display_name) > 0),
    CONSTRAINT members_status_known CHECK (status IN ('active', 'suspended'))
);

-- +goose Down
DROP TABLE members;
