-- Apply after 00007 as the schema owner. Pass schema, api and publisher with
-- psql -v and use existing, distinct roles without owner membership.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path TO :"schema";

REVOKE CREATE ON SCHEMA :"schema" FROM PUBLIC, :"api", :"publisher";
GRANT USAGE ON SCHEMA :"schema" TO :"api", :"publisher";

-- Existing API privileges for identity, training, and BE4 in a new database.
GRANT SELECT ON cubecore_api_schema_migrations TO :"api";
GRANT SELECT, INSERT, UPDATE, DELETE ON members, auth_identities, auth_transactions,
    auth_proof_uses, auth_challenges, auth_rate_events, session_families, session_access_secrets,
    session_refresh_secrets, offline_nonces, offline_installations, follows,
    training_sync_heads, training_sessions, training_attempts, training_changes, training_receipts,
    social_blocks, social_media, social_local_objects, social_media_events, social_posts,
    social_previews, social_receipts, social_reactions, social_saves, social_comments, social_outbox
    TO :"api";
GRANT USAGE ON SEQUENCE auth_rate_events_id_seq TO :"api";

-- Catalog readers cannot write lessons. Editorial credentials cannot read
-- members or posts and are never configured on the GraphQL process.
REVOKE ALL ON learn_lessons, learn_lesson_revisions FROM PUBLIC, :"api", :"publisher";
GRANT SELECT ON learn_lessons, learn_lesson_revisions TO :"api";
GRANT EXECUTE ON FUNCTION learn_lock_lesson(uuid) TO :"api";
GRANT SELECT, INSERT ON learn_lessons, learn_lesson_revisions TO :"publisher";
GRANT UPDATE (position, current_revision) ON learn_lessons TO :"publisher";
GRANT UPDATE (withdrawn_at) ON learn_lesson_revisions TO :"publisher";
GRANT EXECUTE ON FUNCTION learn_localized(jsonb, text[]) TO :"publisher";
REVOKE ALL ON learn_paths, learn_path_revisions, learn_steps, learn_path_revision_steps,
    learn_path_progress, learn_steps_done, learn_marks, learn_receipts FROM PUBLIC, :"api", :"publisher";
GRANT SELECT ON learn_paths, learn_path_revisions, learn_steps, learn_path_revision_steps TO :"api";
GRANT SELECT, INSERT, UPDATE ON learn_path_progress, learn_marks TO :"api";
GRANT SELECT, INSERT, DELETE ON learn_steps_done, learn_receipts TO :"api";
GRANT SELECT, INSERT ON learn_paths, learn_path_revisions, learn_steps, learn_path_revision_steps TO :"publisher";
GRANT UPDATE (position, current_revision) ON learn_paths TO :"publisher";
COMMIT;
