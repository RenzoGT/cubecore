-- learn-v1 PROPOSAL. This is not a migration: no Goose header, no version and
-- no runner picks it up. BE5 turns the reviewed version into the next free one.
-- Requires members (id uuid) from 00001_create_members.sql.
-- README.md lists which rule lives here, in grants.sql or in a transaction.
-- Everything lands in current_schema(), which the migrator already pins.

-- Both languages, nothing else, and a nonblank string at every key. An empty
-- list of keys checks the language values themselves. Never returns null,
-- because a CHECK accepts null.
CREATE FUNCTION learn_localized(value jsonb, keys text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(value) IS DISTINCT FROM 'object' THEN false
        ELSE value ?& ARRAY['PT_BR', 'EN'] AND value - ARRAY['PT_BR', 'EN'] = '{}'
            AND (SELECT bool_and(jsonb_typeof(leaf) IS NOT DISTINCT FROM 'string' AND leaf #>> '{}' ~ '\S')
                FROM unnest(ARRAY['PT_BR', 'EN']) AS locale,
                    LATERAL (SELECT value -> locale AS leaf WHERE cardinality(keys) = 0
                        UNION ALL SELECT value -> locale -> key FROM unnest(keys) AS key) AS leaves)
        END
$$;

CREATE FUNCTION learn_frozen() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is immutable', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;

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
    -- Editorial order. The only column that may be edited.
    position         integer NOT NULL,
    -- The latest revision, or null when there is none or it was withdrawn.
    current_revision integer,
    CONSTRAINT learn_lessons_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80),
    CONSTRAINT learn_lessons_kind CHECK (kind IN ('GUIDE', 'CASE')),
    CONSTRAINT learn_lessons_event CHECK (event = '333'),
    CONSTRAINT learn_lessons_category CHECK (category IN ('BEGINNER', 'CROSS', 'F2L', 'OLL', 'PLL')),
    CONSTRAINT learn_lessons_number CHECK (case_number > 0),
    CONSTRAINT learn_lessons_number_key UNIQUE (event, category, case_number)
);

CREATE TABLE learn_lesson_revisions (
    lesson_id    uuid        NOT NULL REFERENCES learn_lessons (id),
    revision     integer     NOT NULL,
    -- Notation, diagram, variants and both locales. The publication gate checks
    -- the whole shape. The constraint below only stops an obviously wrong row.
    content      jsonb       NOT NULL,
    digest       bytea       NOT NULL,
    reviewed_at  timestamptz NOT NULL,
    published_at timestamptz NOT NULL,
    withdrawn_at timestamptz,
    PRIMARY KEY (lesson_id, revision),
    CONSTRAINT learn_lesson_revisions_positive CHECK (revision > 0),
    CONSTRAINT learn_lesson_revisions_content CHECK (learn_localized(content -> 'texts', ARRAY['title', 'summary'])),
    CONSTRAINT learn_lesson_revisions_digest CHECK (octet_length(digest) = 32)
);
ALTER TABLE learn_lessons ADD CONSTRAINT learn_lessons_current
    FOREIGN KEY (id, current_revision) REFERENCES learn_lesson_revisions (lesson_id, revision);

-- Algorithms in display order, matching the cursor. Partial, so guides and
-- withdrawn cases stay out.
CREATE INDEX learn_lessons_algorithms_idx
    ON learn_lessons (event, category_order, position, id)
    WHERE kind = 'CASE' AND current_revision IS NOT NULL;

-- A pinned revision shows its identity from this row, so identity is fixed. The
-- pointer can only hold the value its revisions imply.
CREATE FUNCTION learn_lesson_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.id, NEW.slug, NEW.kind, NEW.event, NEW.category, NEW.case_number)
        IS DISTINCT FROM (OLD.id, OLD.slug, OLD.kind, OLD.event, OLD.category, OLD.case_number)
    THEN
        RAISE EXCEPTION 'learn_lessons identity is immutable' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NEW.current_revision IS DISTINCT FROM (
        SELECT CASE WHEN withdrawn_at IS NULL THEN revision END
        FROM learn_lesson_revisions WHERE lesson_id = NEW.id ORDER BY revision DESC LIMIT 1)
    THEN
        RAISE EXCEPTION 'learn_lessons.current_revision follows its revisions' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER learn_lessons_guard BEFORE INSERT OR UPDATE ON learn_lessons
    FOR EACH ROW EXECUTE FUNCTION learn_lesson_guard();

-- A revision is written once, in order. The only later change is its
-- withdrawal, which is permanent. Both take the lesson row lock that member
-- writes share through learn_lock_lesson.
CREATE FUNCTION learn_revision_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM FROM learn_lessons WHERE id = NEW.lesson_id FOR UPDATE;
        IF NEW.withdrawn_at IS NULL AND NEW.revision = 1 + COALESCE(
            (SELECT max(revision) FROM learn_lesson_revisions WHERE lesson_id = NEW.lesson_id), 0)
        THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'learn_lesson_revisions are published in order' USING ERRCODE = 'restrict_violation';
    END IF;
    IF OLD.withdrawn_at IS NULL AND NEW.withdrawn_at IS NOT NULL
        AND (NEW.lesson_id, NEW.revision, NEW.content, NEW.digest, NEW.reviewed_at, NEW.published_at)
            IS NOT DISTINCT FROM (OLD.lesson_id, OLD.revision, OLD.content, OLD.digest, OLD.reviewed_at, OLD.published_at)
    THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'learn_lesson_revisions is immutable' USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER learn_lesson_revisions_guard BEFORE INSERT OR UPDATE ON learn_lesson_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_revision_guard();
CREATE TRIGGER learn_lesson_revisions_frozen BEFORE DELETE ON learn_lesson_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_frozen();

-- The pointer moves in the same transaction as the revision.
CREATE FUNCTION learn_revision_publish() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE learn_lessons SET current_revision = NEW.revision WHERE id = NEW.lesson_id;
    ELSE
        -- Never falls back to an older revision. A publication that commits
        -- first moves the pointer, and then there is nothing to clear.
        UPDATE learn_lessons SET current_revision = NULL
        WHERE id = NEW.lesson_id AND current_revision = NEW.revision;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER learn_lesson_revisions_publish AFTER INSERT OR UPDATE ON learn_lesson_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_revision_publish();

-- What a member write calls after it locks its progress row. It returns the
-- revision a claim must match, and holds off a withdrawal or publication until
-- the write ends. Definer rights, because the API role cannot update the
-- catalog and PostgreSQL asks for that right even for a shared row lock.
-- So it trusts no caller setting: the table is named with its schema, written
-- in here once, and the path holds only pg_catalog, with pg_temp last.
DO $install$
BEGIN
    EXECUTE format($create$
CREATE FUNCTION %1$I.learn_lock_lesson(lesson uuid) RETURNS integer
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT l.current_revision FROM %1$I.learn_lessons AS l WHERE l.id = lesson FOR SHARE
$$
$create$, current_schema());
END;
$install$;

CREATE TABLE learn_paths (
    id               uuid    PRIMARY KEY,
    slug             text    NOT NULL UNIQUE,
    position         integer NOT NULL UNIQUE,
    -- The latest revision. Null until the first one.
    current_revision integer,
    CONSTRAINT learn_paths_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80)
);

CREATE TABLE learn_path_revisions (
    path_id      uuid        NOT NULL REFERENCES learn_paths (id),
    revision     integer     NOT NULL CHECK (revision > 0),
    texts        jsonb       NOT NULL CHECK (learn_localized(texts, ARRAY['title', 'summary'])),
    -- Closes the list of steps when the publication commits.
    step_count   smallint    NOT NULL CHECK (step_count BETWEEN 1 AND 50),
    published_at timestamptz NOT NULL,
    PRIMARY KEY (path_id, revision)
);
ALTER TABLE learn_paths ADD CONSTRAINT learn_paths_current
    FOREIGN KEY (id, current_revision) REFERENCES learn_path_revisions (path_id, revision);

-- A step keeps its path and lesson for life, so a done step never changes
-- meaning. Another lesson in the same place is another step.
CREATE TABLE learn_steps (
    id        uuid NOT NULL PRIMARY KEY,
    path_id   uuid NOT NULL REFERENCES learn_paths (id),
    lesson_id uuid NOT NULL REFERENCES learn_lessons (id),
    UNIQUE (path_id, id),
    UNIQUE (path_id, id, lesson_id)
);

CREATE TABLE learn_path_revision_steps (
    path_id  uuid     NOT NULL,
    revision integer  NOT NULL,
    position smallint NOT NULL CHECK (position > 0),
    step_id  uuid     NOT NULL,
    minutes  smallint CHECK (minutes > 0),
    titles   jsonb    NOT NULL CHECK (learn_localized(titles, '{}')),
    PRIMARY KEY (path_id, revision, position),
    UNIQUE (path_id, revision, step_id),
    FOREIGN KEY (path_id, revision) REFERENCES learn_path_revisions (path_id, revision),
    FOREIGN KEY (path_id, step_id) REFERENCES learn_steps (path_id, id)
);

CREATE FUNCTION learn_path_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.id, NEW.slug) IS DISTINCT FROM (OLD.id, OLD.slug) THEN
        RAISE EXCEPTION 'learn_paths identity is immutable' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NEW.current_revision IS DISTINCT FROM
        (SELECT max(revision) FROM learn_path_revisions WHERE path_id = NEW.id)
    THEN
        RAISE EXCEPTION 'learn_paths.current_revision follows its revisions' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER learn_paths_guard BEFORE INSERT OR UPDATE ON learn_paths
    FOR EACH ROW EXECUTE FUNCTION learn_path_guard();

CREATE FUNCTION learn_path_revision_order() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM FROM learn_paths WHERE id = NEW.path_id FOR UPDATE;
    IF NEW.revision <> 1 + COALESCE(
        (SELECT max(revision) FROM learn_path_revisions WHERE path_id = NEW.path_id), 0)
    THEN
        RAISE EXCEPTION 'learn_path_revisions are published in order' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER learn_path_revisions_order BEFORE INSERT ON learn_path_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_path_revision_order();

CREATE FUNCTION learn_path_publish() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE learn_paths SET current_revision = NEW.revision WHERE id = NEW.path_id;
    RETURN NULL;
END;
$$;
CREATE TRIGGER learn_path_revisions_publish AFTER INSERT ON learn_path_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_path_publish();

-- A path only takes a lesson that members can open at that moment. A lesson
-- that was never published can therefore never show up as WITHDRAWN.
CREATE FUNCTION learn_path_step_available() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM FROM learn_lessons AS l JOIN learn_steps AS s ON s.lesson_id = l.id
    WHERE s.id = NEW.step_id AND l.current_revision IS NOT NULL FOR SHARE OF l;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'a path step needs a published lesson' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER learn_path_revision_steps_available BEFORE INSERT ON learn_path_revision_steps
    FOR EACH ROW EXECUTE FUNCTION learn_path_step_available();

-- Checked at commit: exactly step_count steps, at positions 1 to step_count.
CREATE FUNCTION learn_path_complete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM learn_path_revisions AS r
        WHERE (r.path_id, r.revision) = (NEW.path_id, NEW.revision)
            AND (r.step_count, r.step_count) = (
                SELECT count(*), max(s.position) FROM learn_path_revision_steps AS s
                WHERE (s.path_id, s.revision) = (NEW.path_id, NEW.revision)))
    THEN
        RAISE EXCEPTION 'a path revision is published with all its steps' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER learn_path_revisions_complete AFTER INSERT ON learn_path_revisions
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION learn_path_complete();
CREATE CONSTRAINT TRIGGER learn_path_revision_steps_complete AFTER INSERT ON learn_path_revision_steps
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION learn_path_complete();

CREATE TRIGGER learn_path_revisions_frozen BEFORE UPDATE OR DELETE ON learn_path_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_frozen();
CREATE TRIGGER learn_steps_frozen BEFORE UPDATE OR DELETE ON learn_steps
    FOR EACH ROW EXECUTE FUNCTION learn_frozen();
CREATE TRIGGER learn_path_revision_steps_frozen BEFORE UPDATE OR DELETE ON learn_path_revision_steps
    FOR EACH ROW EXECUTE FUNCTION learn_frozen();

-- Private progress. Every key starts with member_id.

CREATE TABLE learn_path_progress (
    member_id          uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    path_id            uuid        NOT NULL REFERENCES learn_paths (id),
    revision           integer     NOT NULL CHECK (revision >= 0),
    started_at         timestamptz NOT NULL,
    position_step_id   uuid,
    position_lesson_id uuid,
    position_revision  integer,
    position_variant   text     CHECK (length(position_variant) <= 40),
    position_move      smallint CHECK (position_move BETWEEN 0 AND 40),
    position_at        timestamptz,
    PRIMARY KEY (member_id, path_id),
    -- The step, its own lesson and a revision that this lesson really has.
    FOREIGN KEY (path_id, position_step_id, position_lesson_id) REFERENCES learn_steps (path_id, id, lesson_id),
    FOREIGN KEY (position_lesson_id, position_revision) REFERENCES learn_lesson_revisions (lesson_id, revision),
    CONSTRAINT learn_path_progress_position
        CHECK (num_nulls(position_step_id, position_lesson_id, position_revision, position_move, position_at) IN (0, 5)
            AND (position_variant IS NULL OR position_step_id IS NOT NULL))
);

-- A step that leaves the path keeps its row here. See README.md.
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

-- The other functions run with the caller's rights, but they are the rules. A
-- temporary table must not stand in for a catalog table while they check, so
-- their path is fixed too, with pg_temp last. Nobody but the two writers in
-- grants.sql executes any function.
DO $install$
DECLARE fn regprocedure;
BEGIN
    FOR fn IN SELECT p.oid FROM pg_catalog.pg_proc AS p JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
        WHERE n.nspname = current_schema() AND p.proname LIKE 'learn\_%'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
        IF NOT (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid = fn) THEN
            EXECUTE format('ALTER FUNCTION %s SET search_path = pg_catalog, %I, pg_temp', fn, current_schema());
        END IF;
    END LOOP;
END;
$install$;
