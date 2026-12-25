# BE-DM-CONTACT-RETEST-R1

**Accept the P2 correction at `4f0340b8463657377114d89a6046dfadbbcdc80d` and its combination with the assigned main.** This verdict covers the closed internal contact slice. Keep messaging closed and retain the 00007-before-00008 integration gate.

## Revisions and verdicts

| Revision | Verdict |
| --- | --- |
| [#130 before R1](https://github.com/RenzoGT/cubecore/commit/2ab144cf15277d8b82ddfb8066ee45dd5a3c10cc) | P2 reproduced independently. A fresh request at the cap returned `RETRY_LATER` after one policy call and one pair read, as in the [original review at `971a896`](https://github.com/RenzoGT/cubecore/blob/971a896/docs/harness/reviews/herdr-19-review.md). |
| [#130 R1](https://github.com/RenzoGT/cubecore/commit/4f0340b8463657377114d89a6046dfadbbcdc80d) | P2 closed locally. Independent budget, receipt, R4 revision and migration assertions pass with the delivered regressions. |
| R1 with main `4f7badc5f7899cabd579d061497d0e0866c7539a` | Same acceptance verdict. Separate checkout, identical tree `29d5bf2c9cd917108fc3e243d0cf373b398d7565`. Independent probes, scoped Go runs, fixture parity, specs and harness pass. |
| R1 with [Learn Progress #99](https://github.com/RenzoGT/cubecore/commit/01f95d2bd00ce212e39a417e7112015abb41318a) | Integration blocker. The source combination conflicts in `services/api/internal/app/app.go` and `services/api/internal/platform/database/database_test.go`. Apply 00007 before 00008 on any persistent database. |

GitHub matched the pinned head and main at the initial remote check. Main is the merge base. The planning packet, delivery board and round handoff were read at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`, which is outside both ancestries. `git merge-tree --write-tree` used disposable object storage. The exact revision, base combination and historical control were extracted as separate sparse LF copies. This report is the only tracked change on `docs/herdr-19-retest-r1`.

## Acceptance evidence

| Scope | Observed on both R1 checkouts |
| --- | --- |
| **P2, fresh starts** | After valid input, session checks and the receipt lookup, a fresh operation checks the actor's budget before locking the follows and loading the pair. The independent probe observed `RATE_LIMITED` and a one-minute retry interval for both expected routes against pending, fresh, blocked, unresolved and absent peers. Each of the ten attempts made zero policy calls and zero `ReadPairs` queries. With checks available, the failing policy made one call after one pair read and returned `RETRY_LATER` with no stored effects. Removing a mutual follow after observing `DIRECT` produced `CONFLICT / ROUTE_CHANGED`, with one policy call, one pair read, one check debit and no receipt. The refused key was usable in the next window. |
| **Receipts** | A matching start replay at the cap made one policy call and one pair read and returned the same pending request. Changing the peer on that key returned `IDEMPOTENCY_CONFLICT` with zero calls and pair reads. Matching replay returned `RETRY_LATER` during the policy outage, projected the current conversation after acceptance, and returned `UNAVAILABLE` after a block. Replay changed none of the recorded counts for requests, messages, conversations, budgets or receipts, and preserved the mailbox revision sum. New acceptance and matching accept replay also passed. Delivered tests covered recipient and sender authority, decline and withdraw replay, refusal charges and separate budgets. |
| **R4 and block** | The independent declined-request sequence observed A/B revisions `[1,2] → [2,2] → [2,2] → [3,2] → [3,2]` across A's suspension, repeated suspension, restoration and repeated restoration. B's own suspension and restoration advanced both revisions to `[4,3]` and `[5,4]`. The mixed case advanced the sender and the pending and accepted counterparts by one each and preserved the decliner and unrelated member, for `[1,0,1,1,0]` each way. The views agreed with the revisions. Delivered block revisions, transaction rollback, 16 ordered races in both UUID orders, and contention passed. The five fixture groups matched the pinned R4 examples by value and order. Access projects to the four implemented columns. Counts were 14 access, 16 race, 13 pause, nine block and eight status rows. |
| **Closed default and transport** | App wiring supplies nil eligibility and empty limits. The already served block mutation is the only caller of the DM service step. The app's PostgreSQL test rejected six DM fields in both GraphQL operation types and exercised block and unblock with preseeded contact. GraphQL SDL, generated transport, HTTP registration, commands and client paths are identical to the base. |
| **SOCIAL-06 and SOCIAL-07** | Open at product level. This slice gives fixture evidence for request authority, block and revocation. Participant history through the product, report deduplication, moderation audit, media revocation and orphaned comments remain outside this review. [Social acceptance](../../../specs/social/README.md#acceptance-tests) |

**P3 · Evidence wording.** The successful request called the policy twice and executed two pair reads. One evaluates the route before the write. The second reads the newly stored contact to produce the response. Clarify the distinction in the delivery evidence. This observation leaves the P2 verdict unchanged. [R1 delivery evidence](https://github.com/RenzoGT/cubecore/blob/4f0340b8463657377114d89a6046dfadbbcdc80d/services/api/docs/dm-contacts-evidence.md#review-correction-r1)

## Commands and results

Windows amd64 with Go 1.27.5, PostgreSQL 17.12, Node 24.13.0 and pnpm 9.11.0. Go used the existing toolchain, module and build caches under `../be4-tools` with module downloads disabled. The disposable PostgreSQL cluster used synthetic data and listened on `127.0.0.1:55519`. `CUBECORE_API_REQUIRE_DB_TESTS=1` required PostgreSQL test coverage.

| Check | Result |
| --- | --- |
| `go test -json -count=1 -timeout=300s -p=1 -parallel=1 ./...` | Exact SHA exit 0. The app passed 50 top-level tests. Its opt-in standalone-server test skipped. |
| `go test -json -count=1 -timeout=180s -p=1 -parallel=1 ./internal/dm ./internal/platform/database` and `go test -json -count=1 -timeout=90s -p=1 -parallel=1 -run '^TestPrivateContactIsInactiveAndBlockClosesIt$' ./internal/app` | Combined tree exit 0 on both commands. |
| `go test -json -race -count=1 -timeout=300s -p=1 -parallel=1 ./internal/dm ./internal/social ./internal/relationships ./internal/app` | Exact SHA exit 0 in all four packages. The same opt-in app test skipped. |
| `go test -json -race -count=1 -timeout=180s -p=1 -parallel=1 ./internal/dm ./internal/social ./internal/relationships` and `go test -json -race -count=1 -timeout=90s -p=1 -parallel=1 -run '^(TestPrivateContactIsInactiveAndBlockClosesIt\|TestSocialPrivacyBlockAndCursor)$' ./internal/app` | Combined tree exit 0 on both commands. The regex selects the app inactivity and social block tests. |
| `go vet -p=1 ./...` | Exit 0 on both trees. |
| `go test -json -count=1 -timeout=100s -p=1 -parallel=1 -overlay <scratch-overlay> -run '^TestR1Independent' ./internal/dm` | Final independent budget, revision and migration probes exit 0 on both trees. The historical control used `-short -run '^TestR1IndependentBudget$'` and exited 1 as expected. |
| `pnpm check:specs` and `pnpm test:harness` | Exit 0 on the exact, combined and report copies. Specs checked 123 files per product tree and 124 on the report branch, with 43 IDs per run. Harness passed 8/8 each time. Node emitted its module-type warning. |
| `git diff --check 4f7badc 4f0340b`, `git diff --check 2ab144c 4f0340b` and scoped transport/client `git diff --exit-code` | All exit 0. |
| `git diff --cached --check` | Exit 0 on the report-only index. |

The regular sandbox denied GitHub SSH. The authorized retry confirmed the refs. The disk guard paused tests after the exact suite when observed free space fell to approximately 1.69 GB. I stopped PostgreSQL and resumed after space recovered above 3 GB. The first R4 overlay run used a helper that resolves accept commands only for A and B. D's call received an invalid UUID. I corrected the scratch fixture to pass D the explicit request ID. Budget and migration probes passed on that first run. The corrected suite passed on both trees. At final cleanup `pg_ctl stop -m fast -w` exited 0, `pg_ctl status` returned 3, no listener remained on 55519, and 3.83 GB were free. The logs, probe sources and stopped cluster are under `../herdr-19-r1-scratch`.

## Gate, rollback and owner follow-up

The independent SQL combination used the exact Learn migration blob `68efe35d9cc31dc8439438efc78cbf2472f2e2a6`. On both checkouts, applying 00001–00007 then 00008, rolling back 00008 then 00007, and reapplying 00007 then 00008 passed. In a separate disposable database, Goose rejected adding 00007 after 00008 as out of order. The author should preserve that gate, resolve the #99 conflicts, regenerate SQL bindings and retest readiness, rollback, R4 transitions and transactional block on the resulting tree with the private-storage grants. The existing block mutation depends on those grants.

On a disposable DB where 00008 is latest, stop the API and run the schema-owner command `go run ./cmd/migrate down` once. It drops seven private DM tables and the four DM operation types from `social_receipts`. The exact-head rollback test preserved members, blocks and unrelated receipts. Match the older binary to the restored schema version and restore the DM grants on any later Up. A persistent rollback after real contact data is stored requires an approved data recovery plan.

Keep the internal slice closed. Eligibility ownership, younger-member policy, rate values, pause duration, retention, deletion and report review remain open. Generated bindings compiled. Generation, production roles, providers, live sessions, device behavior, Linux and sustained load were outside the retest.
