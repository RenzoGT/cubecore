-- Apply after 00008 and docs/learn-catalog-grants.sql, as the schema owner.
-- Pass schema and api with psql -v. This is private storage for the API role
-- only. The block transaction needs it even though messaging is closed.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path TO :"schema";
REVOKE ALL ON dm_mailboxes, dm_requests, dm_contact_pauses, dm_budget_events,
    dm_conversations, dm_participants, dm_messages FROM PUBLIC, :"api";
GRANT SELECT, INSERT, UPDATE (request_policy, revision) ON dm_mailboxes TO :"api";
GRANT SELECT, INSERT, UPDATE (state) ON dm_requests TO :"api";
GRANT SELECT, INSERT, DELETE ON dm_contact_pauses, dm_budget_events TO :"api";
GRANT SELECT, INSERT, UPDATE (state, last_position) ON dm_conversations TO :"api";
GRANT SELECT, INSERT, UPDATE (last_read_position, last_activity_at) ON dm_participants TO :"api";
-- Nothing in this slice reads a message.
GRANT INSERT ON dm_messages TO :"api";
COMMIT;
