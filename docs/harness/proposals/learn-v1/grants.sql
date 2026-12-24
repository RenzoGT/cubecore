-- learn-v1 PROPOSAL. The two writers, as privileges. Not a migration: role names
-- belong to the environment. Run after tables.sql, as the owner, with
--   psql -v api=<role> -v publisher=<role> -f grants.sql
-- The owner still passes every trigger in tables.sql, but could drop them. No
-- running service should connect as the owner. The owner is not a superuser, and
-- only the owner may create objects in the schema. tables.test.mjs compares every
-- privilege of both roles with the lists below.

-- The API reads the catalog and writes only private progress.
GRANT SELECT ON learn_lessons, learn_lesson_revisions, learn_paths, learn_path_revisions,
    learn_steps, learn_path_revision_steps TO :"api";
GRANT SELECT, INSERT, UPDATE ON learn_path_progress, learn_marks TO :"api";
GRANT SELECT, INSERT, DELETE ON learn_steps_done, learn_receipts TO :"api";
GRANT EXECUTE ON FUNCTION learn_lock_lesson(uuid) TO :"api";

-- The publication command appends. It never sees member data.
GRANT SELECT, INSERT ON learn_lessons, learn_lesson_revisions, learn_paths, learn_path_revisions,
    learn_steps, learn_path_revision_steps TO :"publisher";
GRANT UPDATE (withdrawn_at) ON learn_lesson_revisions TO :"publisher";
-- A CHECK runs with the rights of whoever inserts.
GRANT EXECUTE ON FUNCTION learn_localized(jsonb, text[]) TO :"publisher";
-- The triggers move the pointer with the caller's rights and refuse any value
-- that the revisions do not imply.
GRANT UPDATE (position, current_revision) ON learn_lessons, learn_paths TO :"publisher";
