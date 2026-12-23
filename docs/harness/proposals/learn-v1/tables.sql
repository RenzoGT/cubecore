-- learn-v1 PROPOSAL. This is not a migration: no Goose header, no version and
-- no runner picks it up. BE5 turns the reviewed version into the next free one.
-- Requires members (id uuid) from 00001_create_members.sql.

-- Catalog. Written only by the internal publication command.

CREATE TABLE learn_lessons (
    id               uuid    PRIMARY KEY,
    slug             text    NOT NULL UNIQUE,
    kind             text    NOT NULL,
    event            text    NOT NULL,
    category         text    NOT NULL,
    category_order   integer GENERATED ALWAYS AS
        (array_position(ARRAY['BEGINNER', 'CROSS', 'F2L', 'OLL', 'PLL'], category)) STORED,
    case_number      integer,
    position         integer NOT NULL,
    -- What both tabs serve. Null while no reviewed revision is available.
    current_revision integer,
    CONSTRAINT learn_lessons_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80),
    CONSTRAINT learn_lessons_kind CHECK (kind IN ('GUIDE', 'CASE')),
    CONSTRAINT learn_lessons_event CHECK (event = '333'),
    CONSTRAINT learn_lessons_category CHECK (category IN ('BEGINNER', 'CROSS', 'F2L', 'OLL', 'PLL')),
    CONSTRAINT learn_lessons_number UNIQUE (event, category, case_number)
);

CREATE TABLE learn_lesson_revisions (
    lesson_id    uuid        NOT NULL REFERENCES learn_lessons (id),
    revision     integer     NOT NULL,
    -- Notation, diagram, variants and both locales, validated before insert.
    content      jsonb       NOT NULL,
    digest       bytea       NOT NULL,
    reviewed_at  timestamptz NOT NULL,
    published_at timestamptz NOT NULL,
    withdrawn_at timestamptz,
    PRIMARY KEY (lesson_id, revision),
    CONSTRAINT learn_lesson_revisions_positive CHECK (revision > 0),
    CONSTRAINT learn_lesson_revisions_content CHECK (jsonb_typeof(content) = 'object' AND content -> 'texts' ?& ARRAY['PT_BR', 'EN']),
    CONSTRAINT learn_lesson_revisions_digest CHECK (octet_length(digest) = 32)
);
ALTER TABLE learn_lessons ADD CONSTRAINT learn_lessons_current
    FOREIGN KEY (id, current_revision) REFERENCES learn_lesson_revisions (lesson_id, revision);

-- Algorithms in display order, matching the cursor. Partial, so guides and
-- withdrawn cases stay out.
CREATE INDEX learn_lessons_algorithms_idx
    ON learn_lessons (event, category_order, position, id)
    WHERE kind = 'CASE' AND current_revision IS NOT NULL;

-- A revision is written once. The only later change is its withdrawal, and a
-- withdrawal is permanent.
CREATE FUNCTION learn_revision_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.withdrawn_at IS NULL AND NEW.withdrawn_at IS NOT NULL
        AND (NEW.lesson_id, NEW.revision, NEW.content, NEW.digest, NEW.reviewed_at, NEW.published_at)
            IS NOT DISTINCT FROM (OLD.lesson_id, OLD.revision, OLD.content, OLD.digest, OLD.reviewed_at, OLD.published_at)
    THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'learn_lesson_revisions is immutable' USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER learn_lesson_revisions_immutable BEFORE UPDATE OR DELETE ON learn_lesson_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_revision_immutable();

CREATE TABLE learn_paths (
    id               uuid    PRIMARY KEY,
    slug             text    NOT NULL UNIQUE,
    position         integer NOT NULL UNIQUE,
    current_revision integer NOT NULL
);

CREATE TABLE learn_path_revisions (
    path_id      uuid        NOT NULL REFERENCES learn_paths (id),
    revision     integer     NOT NULL CHECK (revision > 0),
    texts        jsonb       NOT NULL CHECK (texts ?& ARRAY['PT_BR', 'EN']),
    published_at timestamptz NOT NULL,
    PRIMARY KEY (path_id, revision)
);
ALTER TABLE learn_paths ADD CONSTRAINT learn_paths_current
    FOREIGN KEY (id, current_revision) REFERENCES learn_path_revisions (path_id, revision)
    DEFERRABLE INITIALLY DEFERRED;

-- A step keeps its lesson for life, so a done step never changes meaning.
-- Another lesson in the same place is another step.
CREATE TABLE learn_steps (
    id        uuid NOT NULL PRIMARY KEY,
    path_id   uuid NOT NULL REFERENCES learn_paths (id),
    lesson_id uuid NOT NULL REFERENCES learn_lessons (id),
    UNIQUE (path_id, id)
);

CREATE TABLE learn_path_revision_steps (
    path_id  uuid     NOT NULL,
    revision integer  NOT NULL,
    position smallint NOT NULL CHECK (position > 0),
    step_id  uuid     NOT NULL,
    minutes  smallint CHECK (minutes > 0),
    titles   jsonb    NOT NULL CHECK (titles ?& ARRAY['PT_BR', 'EN']),
    PRIMARY KEY (path_id, revision, position),
    UNIQUE (path_id, revision, step_id),
    FOREIGN KEY (path_id, revision) REFERENCES learn_path_revisions (path_id, revision),
    FOREIGN KEY (path_id, step_id) REFERENCES learn_steps (path_id, id)
);

-- Private progress. Every key starts with member_id.

CREATE TABLE learn_path_progress (
    member_id         uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    path_id           uuid        NOT NULL REFERENCES learn_paths (id),
    revision          integer     NOT NULL CHECK (revision >= 0),
    started_at        timestamptz NOT NULL,
    position_step_id  uuid,
    position_revision integer CHECK (position_revision > 0),
    position_variant  text    CHECK (length(position_variant) <= 40),
    position_move     smallint CHECK (position_move BETWEEN 0 AND 40),
    position_at       timestamptz,
    PRIMARY KEY (member_id, path_id),
    FOREIGN KEY (path_id, position_step_id) REFERENCES learn_steps (path_id, id),
    CONSTRAINT learn_path_progress_position
        CHECK (num_nulls(position_step_id, position_revision, position_move, position_at) IN (0, 4)
            AND (position_variant IS NULL OR position_step_id IS NOT NULL))
);

CREATE TABLE learn_steps_done (
    member_id uuid        NOT NULL,
    path_id   uuid        NOT NULL,
    step_id   uuid        NOT NULL,
    done_at   timestamptz NOT NULL,
    PRIMARY KEY (member_id, path_id, step_id),
    FOREIGN KEY (member_id, path_id) REFERENCES learn_path_progress (member_id, path_id) ON DELETE CASCADE,
    FOREIGN KEY (path_id, step_id) REFERENCES learn_steps (path_id, id)
);

-- A cleared mark keeps its row, so its revision never goes back to 0.
CREATE TABLE learn_marks (
    member_id  uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    lesson_id  uuid        NOT NULL REFERENCES learn_lessons (id),
    mark       text        CHECK (mark IN ('LEARNING', 'LEARNED')),
    revision   integer     NOT NULL CHECK (revision >= 0),
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (member_id, lesson_id)
);

CREATE TABLE learn_receipts (
    member_id    uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    operation_id uuid        NOT NULL,
    digest       bytea       NOT NULL CHECK (octet_length(digest) = 32),
    revision     integer     NOT NULL CHECK (revision > 0),
    created_at   timestamptz NOT NULL,
    PRIMARY KEY (member_id, operation_id)
);
-- For the purge only.
CREATE INDEX learn_receipts_purge_idx ON learn_receipts (created_at);
