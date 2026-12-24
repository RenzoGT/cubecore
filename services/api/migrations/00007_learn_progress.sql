-- +goose Up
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

-- +goose StatementBegin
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
-- +goose StatementEnd
CREATE TRIGGER learn_paths_guard BEFORE INSERT OR UPDATE ON learn_paths
    FOR EACH ROW EXECUTE FUNCTION learn_path_guard();

-- +goose StatementBegin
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
-- +goose StatementEnd
CREATE TRIGGER learn_path_revisions_order BEFORE INSERT ON learn_path_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_path_revision_order();

-- +goose StatementBegin
CREATE FUNCTION learn_path_publish() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE learn_paths SET current_revision = NEW.revision WHERE id = NEW.path_id;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER learn_path_revisions_publish AFTER INSERT ON learn_path_revisions
    FOR EACH ROW EXECUTE FUNCTION learn_path_publish();

-- A path only takes a lesson that members can open at that moment. A lesson
-- that was never published can therefore never show up as WITHDRAWN.
-- +goose StatementBegin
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
-- +goose StatementEnd
CREATE TRIGGER learn_path_revision_steps_available BEFORE INSERT ON learn_path_revision_steps
    FOR EACH ROW EXECUTE FUNCTION learn_path_step_available();

-- Checked at commit: exactly step_count steps, at positions 1 to step_count.
-- +goose StatementBegin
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
-- +goose StatementEnd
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
-- +goose StatementBegin
DO $install$
DECLARE fn regprocedure;
BEGIN
    FOR fn IN SELECT p.oid FROM pg_catalog.pg_proc AS p JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
        WHERE n.nspname = current_schema() AND p.proname IN ('learn_path_guard', 'learn_path_revision_order', 'learn_path_publish', 'learn_path_step_available', 'learn_path_complete')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
        IF NOT (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid = fn) THEN
            EXECUTE format('ALTER FUNCTION %s SET search_path = pg_catalog, %I, pg_temp', fn, current_schema());
        END IF;
    END LOOP;
END;
$install$;
-- +goose StatementEnd

-- +goose Down
DROP TABLE learn_receipts;
DROP TABLE learn_marks;
DROP TABLE learn_steps_done;
DROP TABLE learn_path_progress;
DROP TABLE learn_path_revision_steps;
DROP TABLE learn_steps;
ALTER TABLE learn_paths DROP CONSTRAINT learn_paths_current;
DROP TABLE learn_path_revisions;
DROP TABLE learn_paths;
DROP FUNCTION learn_path_complete();
DROP FUNCTION learn_path_step_available();
DROP FUNCTION learn_path_publish();
DROP FUNCTION learn_path_revision_order();
DROP FUNCTION learn_path_guard();
