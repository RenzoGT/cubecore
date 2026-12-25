# BE5-LEARN-B · Paths and progress evidence

Base `f8316be6cbeb3c932c2150735a961a1407b70810` · branch `feat/learn-progress` · [Contract and rollback](learn-progress.md)

Windows amd64 with Go 1.27.5, Node 24.13.0, pnpm 9.11.0, PostgreSQL and psql 17.12, and GraphQL 16.11.0. The fresh local PostgreSQL cluster listened on 55514 using disposable databases with relaxed durability. The Learn HTTP tests used port 45140, fake identity and mail, synthetic fixtures and distinct database API and publisher roles. The shared Go tools were reused with `GOMAXPROCS=2` and `-p 1`.

| Acceptance | Exercise | Observed |
| --- | --- | --- |
| LEARN-01, API-02, API-07 | HTTP list, detail, resume, lessons and algorithms for two accounts | Localized path text, empty progress after reads, explicit independent changes, account-scoped marks and receipts, canonical UUID validation, CSRF, and one Learn root per document. |
| LEARN-06, LEARN-R4, LEARN-R5 | Current lesson, saved position and progress over editorial revisions | A removed step's saved position leaves resume while its receipt stays replayable. A corrected lesson resets to the default variant and move zero. A withdrawn lesson returns the neutral position and permits an undo or mark clear. A stale error reports the numeric revision. |
| LEARN-R4, LEARN-R5, API-07 | HTTP writes and PostgreSQL locks under concurrent devices, catalog edits and session revocation | Eight copies share one receipt. A second wave of eight writes has one CAS winner. A reused ID on distinct paths rolls back the losing provisional row. Position-first and withdrawal-first interleavings obey the lesson lock. Publication and a first mark take turns without a deadlock. Concurrent path creation preserves the first identity. Logout while a write is waiting prevents the write and receipt. |
| API-07, API-08 | Granted roles, path limits, receipt purge and Goose up/down | Role checks denied catalog writes by the API and private reads by the publisher. The list capped at 20 and detail loaded all 50 valid steps. Expired receipts were removed in batches of 1,000 while revisions and recent receipts stayed. Down from 7 removed B and kept A lessons and members. Up recreated empty B tables. |
| LEARN-01, LEARN-02, LEARN-06, API-07 | A lesson publication gate, facelets, exact post pins, withdrawal and BE4 feeds | Both locales and all eight facelet boundaries passed. Scoped post tests retained superseded pins and removed withdrawn pins. Following, Discovery and Saved stayed at one statement without refs and two for pages of 1 and 50 tagged posts, excluding session lookup. |

The initial shared cache write was denied by the workspace sandbox. The approved build commands reused the existing cache. The Windows checkout's signed-grant fixture had CRLF and was restored to its tracked LF bytes before the module regressions. Git shows no fixture change. The first full Go run found that the outage test still expected version 6 after migrations. Its readiness check now expects version 7 and the targeted rerun passed.

## Commands observed

| Command | Result |
| --- | --- |
| Scoped `go test -p 1 -count=1` in app, learn and database | Exit 0 with required PostgreSQL, including the B contract, B limits and rollback, A catalog, BE4 feeds and clean migration tests. |
| `go generate ./...` twice | Both exited 0. SHA-256 manifests of Go files under `internal/` matched. |
| `go vet ./...` | Exit 0. |
| `pnpm check:specs` and `pnpm test:harness` | Both exited 0. Checked 121 files and 43 acceptance IDs. Four harness tests passed. |
## Shared proposal suite

Before the separate harness composition update, the unchanged command `node --test docs/harness/proposals/learn-v1/*.test.mjs` executed 74 tests with both dependencies resolved. It exited 1 with 53 passes, 21 failures and zero skips. The 4 GraphQL failures start where the A-era harness appends B definitions to the live B SDL. The 17 SQL failures start where the harness installs the B proposal tables after live migration 00007 already created them. The failures include duplicate `LearnAvailability` and `relation "learn_paths" already exists`.

The follow-up composition tests compare both live Learn SDL files and both installed migrations with the approved definitions. They retain the historical controls, exact grants and behavior assertions. A separate local parity check matched every live Learn definition to the approved SDL, validated the complete live schema, and matched the path and progress tables and triggers in 00007 to the proposal after removing Goose annotations.

The local run covers synthetic accounts and data. Editorial approval, real client integrations, physical devices, production query timings and sustained purge throughput remain outside the observed evidence.
