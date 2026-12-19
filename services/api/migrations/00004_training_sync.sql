-- +goose Up
-- Private 3×3 training sync (training-v1, BE3). Every row is scoped by the
-- member that owns it, and every key starts with member_id, so another
-- member's IDs never collide with or reveal anything about these rows.

-- One row per member that has ever committed a training write. Writers lock
-- it to serialize all commands of the member, and head_sequence is the last
-- change sequence issued. cursor_key authenticates the member's cursors.
CREATE TABLE training_sync_heads (
    member_id     uuid        PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
    head_sequence bigint      NOT NULL,
    cursor_key    bytea       NOT NULL,
    created_at    timestamptz NOT NULL,
    updated_at    timestamptz NOT NULL,
    CONSTRAINT training_sync_heads_sequence CHECK (head_sequence >= 0),
    CONSTRAINT training_sync_heads_key CHECK (octet_length(cursor_key) = 32)
);

-- Sessions cannot be renamed, deleted or migrated in v1.
CREATE TABLE training_sessions (
    member_id    uuid        NOT NULL REFERENCES training_sync_heads (member_id) ON DELETE CASCADE,
    id           uuid        NOT NULL,
    event        text        NOT NULL,
    mode         text        NOT NULL,
    name         text        NOT NULL,
    created_at   timestamptz NOT NULL,
    revision     integer     NOT NULL,
    committed_at timestamptz NOT NULL,
    PRIMARY KEY (member_id, id),
    CONSTRAINT training_sessions_event CHECK (event = '333'),
    CONSTRAINT training_sessions_mode CHECK (mode IN ('REGULAR', 'REPEAT')),
    CONSTRAINT training_sessions_revision CHECK (revision > 0)
);

-- Current state of each attempt. Measurement, setup, parent and order are
-- written once. incidents/override change through UPDATE and deleted_at
-- marks a permanent tombstone.
CREATE TABLE training_attempts (
    member_id         uuid        NOT NULL,
    id                uuid        NOT NULL,
    session_id        uuid        NOT NULL,
    event             text        NOT NULL,
    mode              text        NOT NULL,
    occurred_at       timestamptz NOT NULL,
    source_order      bigint      NOT NULL,
    source            text        NOT NULL,
    raw_ms            bigint,
    inspection_ms     bigint,
    interrupted       boolean     NOT NULL,
    presentation_id   uuid,
    setup_source      text,
    notation          text,
    generator         text,
    generator_version text,
    incidents         json        NOT NULL,
    override          text,
    revision          integer     NOT NULL,
    committed_at      timestamptz NOT NULL,
    deleted_at        timestamptz,
    PRIMARY KEY (member_id, id),
    FOREIGN KEY (member_id, session_id) REFERENCES training_sessions (member_id, id) ON DELETE CASCADE,
    -- Each presentation is consumed once per member, tombstones included.
    CONSTRAINT training_attempts_presentation UNIQUE (member_id, presentation_id),
    CONSTRAINT training_attempts_source CHECK (source IN ('TIMER', 'MANUAL')),
    CONSTRAINT training_attempts_order CHECK (source_order > 0),
    CONSTRAINT training_attempts_raw CHECK (CASE WHEN raw_ms IS NULL THEN interrupted AND override IS NOT DISTINCT FROM 'DNF' ELSE raw_ms > 0 END),
    CONSTRAINT training_attempts_inspection CHECK (inspection_ms IS NULL OR (inspection_ms >= 0 AND source = 'TIMER')),
    CONSTRAINT training_attempts_interrupted CHECK (NOT interrupted OR override IS NOT DISTINCT FROM 'DNF'),
    CONSTRAINT training_attempts_override CHECK (override IN ('OK', 'PLUS_TWO', 'DNF')),
    CONSTRAINT training_attempts_incidents CHECK (json_typeof(incidents) = 'array'),
    CONSTRAINT training_attempts_setup CHECK (
        (presentation_id IS NULL AND setup_source IS NULL AND notation IS NULL AND generator IS NULL AND generator_version IS NULL AND source = 'MANUAL')
        OR (presentation_id IS NOT NULL AND notation IS NOT NULL AND (
            (setup_source = 'GENERATED' AND generator IS NOT NULL AND generator_version IS NOT NULL)
            OR (setup_source = 'MANUAL' AND generator IS NULL AND generator_version IS NULL)))),
    CONSTRAINT training_attempts_revision CHECK (revision > 0),
    CONSTRAINT training_attempts_tombstone CHECK (deleted_at IS NULL OR revision > 1)
);
-- Session history in training-v1 order.
CREATE INDEX training_attempts_session_order_idx
    ON training_attempts (member_id, session_id, occurred_at, source_order, id);

-- Immutable change log. sequence is gapless per member and allocated under
-- the head lock, so it commits in order. payload is the full resulting
-- record exactly as served (json keeps the text), null for a deletion.
CREATE TABLE training_changes (
    member_id    uuid        NOT NULL REFERENCES training_sync_heads (member_id) ON DELETE CASCADE,
    sequence     bigint      NOT NULL,
    kind         text        NOT NULL,
    entity_id    uuid        NOT NULL,
    revision     integer     NOT NULL,
    payload      json,
    deleted_at   timestamptz,
    committed_at timestamptz NOT NULL,
    PRIMARY KEY (member_id, sequence),
    CONSTRAINT training_changes_revision UNIQUE (member_id, kind, entity_id, revision),
    CONSTRAINT training_changes_sequence CHECK (sequence > 0),
    CONSTRAINT training_changes_kind CHECK (kind IN ('SESSION', 'ATTEMPT')),
    CONSTRAINT training_changes_positive_revision CHECK (revision > 0),
    CONSTRAINT training_changes_deletion CHECK ((payload IS NULL) = (deleted_at IS NOT NULL)),
    CONSTRAINT training_changes_payload CHECK (payload IS NULL OR json_typeof(payload) = 'object')
);
-- Latest change per entity at a watermark, for snapshots.
CREATE INDEX training_changes_entity_idx ON training_changes (member_id, kind, entity_id, sequence DESC);

-- Success receipts keyed by member and operation ID. command is the
-- canonical typed command used to tell an identical retry from a reused ID.
CREATE TABLE training_receipts (
    member_id    uuid        NOT NULL,
    operation_id uuid        NOT NULL,
    command      bytea       NOT NULL,
    kind         text        NOT NULL,
    entity_id    uuid        NOT NULL,
    revision     integer     NOT NULL,
    sequence     bigint      NOT NULL,
    committed_at timestamptz NOT NULL,
    PRIMARY KEY (member_id, operation_id),
    CONSTRAINT training_receipts_change UNIQUE (member_id, sequence),
    FOREIGN KEY (member_id, sequence) REFERENCES training_changes (member_id, sequence) ON DELETE CASCADE
);

-- Changes and receipts are append-only. Only a cascade from a removed
-- member (trigger depth above 1) may delete them.
-- +goose StatementBegin
CREATE FUNCTION training_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER training_changes_append_only BEFORE UPDATE OR DELETE ON training_changes
    FOR EACH ROW EXECUTE FUNCTION training_append_only();
CREATE TRIGGER training_receipts_append_only BEFORE UPDATE OR DELETE ON training_receipts
    FOR EACH ROW EXECUTE FUNCTION training_append_only();

-- +goose Down
DROP TABLE training_receipts;
DROP TABLE training_changes;
DROP FUNCTION training_append_only();
DROP TABLE training_attempts;
DROP TABLE training_sessions;
DROP TABLE training_sync_heads;
