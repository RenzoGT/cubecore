# 0002 · PostgreSQL as the transactional store

Accepted direction · 18 December 2026 · [Entities, relationships and capacity](../database/domain.md)

Publishing a result depends on media ownership, an audience and explicit consent. Sync needs consistent revision checks when two devices reconnect. Use PostgreSQL transactions, constrained keys and durable operation receipts. Commit queued work alongside the state change it describes. Keep video bytes in private object storage and save object references and processing state in PostgreSQL.

Separate training attempts, published snapshots and dated official results. A correction to a private attempt must never silently rewrite public history. Authorize every read against current visibility. Redis can remain optional until a measured need arises.

Use PostgreSQL 17 for local compatibility. Trial pgx, sqlc and Goose together on the first increment. Compare generated SQL bindings with handwritten pgx if generation obscures the authorization query. Test a clean install, upgrade, duplicate operation, conflicting revision and failed migration on a disposable database. Require a verified restore before relying on backups.
