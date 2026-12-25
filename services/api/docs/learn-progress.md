# Learn paths and progress · learn-v1

BE5-LEARN-B extends the [A catalog](learn-catalog.md) with [path operations](../schema/learn_progress.graphql). Behavior follows the [approved learn-v1 contract](../../../docs/harness/proposals/learn-v1/README.md). PostgreSQL starts with an empty catalog. The Go tests publish the synthetic fixtures through the editorial command's methods.

## Session and writes

Use an active BE2 session and the existing GraphQL origin and CSRF headers. Send at most one Learn root field per document, including across aliases, fragments and operation definitions. Responses have `Cache-Control: no-store`. Path, step, lesson and operation IDs use canonical lowercase UUIDs. Only the existing lesson lookup accepts a slug.

`learnPaths` caps the list at 20 in editorial order. `learnPath` returns up to 50 current steps and `viewer: null` before a write. Each path read, list and resume request uses one SQL statement for catalog and viewer data. `learnResume` uses the most recent saved position still in its path, breaking ties by editorial order and UUID. A new lesson revision resets a saved position to its default variant and move zero. Withdrawal projects the saved context with null revision and variant. Steps removed in later path revisions cease to count or appear in resume, while their original done facts can count again if the step returns.

Send a new operation UUID for each intent and the last viewer revision as `expectedRevision`. Use zero before the first write. `saveLearnPosition` and `setLearnStepDone` share the member/path revision. `setLearnMark` is independent and uses the member/lesson revision. A guide position uses a null variant and move zero. A case position requires a variant of the current revision and a move from zero through its move count. A clear may target a previously published withdrawn case. Undo remains possible on a withdrawn step that is still in the path.

On ambiguous delivery, repeat the same input and operation UUID. A receipt returns its original applied revision plus the current viewer state. Another intent using the UUID returns `CONFLICT / ID_REUSED`. An out-of-date write returns `CONFLICT / STALE_REVISION`, with an integer at `errors[0].extensions.currentRevision`, including zero before a first write. After a stale response, reload. A fresh write can express a still-intended mark or completion. Drop a stale position so one device cannot rewind another.

The writer holds a progress row lock and the existing lesson share lock until commit, rechecking the exact BE2 access cookie in the transaction after any lesson wait. A first mark acquires the lesson share lock ahead of its foreign-key insert to avoid a conflict with the publisher upgrading to an exclusive lesson lock. Receipts and changes commit together. A concurrent receipt collision on another target rolls back that target's provisional state.

## Local roles and editorial command

Use the [disposable role setup](learn-catalog.md#disposable-database-roles) and apply the [grants](learn-catalog-grants.sql) after migration 00007. For this slice's lab use loopback PostgreSQL port 55514 and API port 45140. The API role can read path definitions and write member data, with DELETE limited to done facts and receipts on the Learn tables. The publisher may append path definitions and change editorial order, with no access to private Learn data. Paths and steps are published in one transaction and are immutable by revision. A step ID keeps its original path and lesson on every later publication.

```sh
go run ./cmd/learn-publish create-path < path-identity.json
go run ./cmd/learn-publish publish-path "$PATH_ID" 1 < path-content.json
```

The identity takes exactly `id`, `slug` and `position`. The content has `texts` and `steps`, using the corresponding objects in the [synthetic fixtures](../../../docs/harness/proposals/learn-v1/fixtures.json). The publication gate requires both languages, 1–50 steps, explicit null for absent `minutes`, and unique step IDs. PostgreSQL verifies the immutable step mapping, ordered publication, completeness and lesson availability even with the editorial database role.

## Receipt retention and rollback

Run `go run ./cmd/learn-purge` with the API database connection. Each invocation deletes at most 1,000 receipts strictly older than 30 days and prints the affected count. Repeat batches as needed. The command retains progress and mark revisions, including cleared marks, so old commands stay stale after expiry. Receipt size and sustained purge throughput are unmeasured.

To return to BE5-LEARN-A on a disposable database, stop the B service and run `go run ./cmd/migrate down` once as the migration owner while at version 7. This removes paths, private progress, marks and receipts and preserves the A lesson catalog, member data, training and posts. Use the A binary with schema version 6. Preserve any retained learning data through a separately reviewed backup before considering this rollback outside the disposable lab. To rehearse an upgrade again, run `go run ./cmd/migrate up`, reapply the grants and republish disposable path fixtures.

See [execution evidence](learn-progress-evidence.md).
