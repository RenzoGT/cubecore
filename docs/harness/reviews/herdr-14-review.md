# BE5-LEARN-B review · Accepted

[Board](../README.md) · [Review procedure](../review.md) · [learn-v1 contract](../proposals/learn-v1/README.md) · [Acceptance IDs](../../../specs/learning/README.md)

Independent review on 24 December 2026 of `feat/learn-progress` (#99) at `01f95d2bd00ce212e39a417e7112015abb41318a`, base `f8316be6cbeb3c932c2150735a961a1407b70810`. The planning packet, board and handoff were read at `83e6eaa`. The coordinator confirmed that the separate test composition commit was authorized. The target was not edited.

## Verdict by SHA

| Revision | Scope | Verdict |
| --- | --- | --- |
| `cbd6787ac981b1104eaa85a954ffc8292d793af4` | API, migration 00007, grants, purge, Go tests | **Accepted** together with `01f95d2`. On its own it leaves the shared contract suite at 53 of 74 |
| `01f95d2bd00ce212e39a417e7112015abb41318a` | Contract suite composition and its README note, three files under `proposals/learn-v1` | **Accepted.** No existing check was weakened |
| Combination with main | `origin/main` was still `f8316be`, so the merge tree equals the head tree, `d28a73bb1fcfc9c11a0e745931a9bbbb7a097886` | **Accepted.** One set of runs covers both. Repeat if main moves |

No P1 or P2 finding. The three P3 findings do not block the merge. LEARN-B-3 needs a coordinator decision before public use.

## Findings

| ID | Severity | Location | Observed | Expected |
| --- | --- | --- | --- | --- |
| LEARN-B-1 | P3 | `internal/learn/progress.go`, `write`, and `readError` in `internal/learn/catalog.go` | A deadlock or serialization failure (`40P01`, `40001`) returns `INTERNAL` with the text "could not read learning catalog". The log keeps neither the SQLSTATE nor the cause. Shown by injecting the codes from a trigger. Everything rolled back. `57P01` correctly returns `UNAVAILABLE`. The mixed stress run below had no deadlock, so no natural member path to it is known | The contract tells clients to repeat the same operation on `UNAVAILABLE` and does not list `INTERNAL`. `internal/social/service.go` already retries both codes three times and then reports a temporary failure |
| LEARN-B-2 | P3 | `internal/learn/path_publish.go`, `PublishPath` | Publishing a path with a new step while the same lesson is being published ends in `deadlock detected (40P01)` for the path. The new `learn_steps` row takes a key share on the lesson, then the step trigger asks for a share lock, while `Publish` holds `NO KEY UPDATE` and upgrades. PostgreSQL rolled the path back, the lesson was published and no partial data remained. Only the editorial command is affected | Take the lesson lock before the foreign key insert, as this delivery already does for a first mark, or retry the transaction |
| LEARN-B-3 | P3 · decision | Learn mutations and `cmd/learn-purge` | Nothing limits the write rate. One member had 300 writes accepted in 2.4 s and kept 302 receipts, with no `RATE_LIMITED`. The purge removes 1,000 receipts per manual call and nothing schedules it | The contract lists `RATE_LIMITED` and gives "limits" to this slice without a number. The author read it as list, step and document limits. Choose a member write limit and a purge schedule, or record the deferral |

Smaller notes: the suite applies the proposal's `grants.sql`, not the live `docs/learn-catalog-grants.sql`, so future drift between them would only be caught by the selected denials in `learn_test.go`. They match today, as shown below. The author's evidence file records no race run and no clean full Go run after the version 7 fix. This review supplies both.

## Contract evidence

The [reference model](../proposals/learn-v1/reference.mjs) was compared with the Go code rule by rule. "Probe" means an independent temporary Go test over HTTP, the restricted roles and real PostgreSQL, never committed. "Author" means the submitted tests, rerun here.

| Rule | Source | Observed |
| --- | --- | --- |
| Refusals write nothing | Probe, 19 requests | Another path's step, unknown path or lesson, slug or malformed ID, negative or oversized revision, bad variant or move, and a guide with a variant all returned the contract's code. Zero private rows remained |
| `currentRevision` | Probe, author | Integer in the error extensions, including 0 before a first write |
| Receipts | Probe, author | Same input replays its original revision. A changed payload, a changed expected revision, a mark or an unknown path under a used ID returns `ID_REUSED` without a stray row. Omitted and null match |
| Account isolation | Probe, author | A second member saw no progress, mark or resume, and could use the same operation ID as an independent operation |
| Explicit, independent facts | Probe, author | Reads start nothing. Sune done in CFOP left the beginner path untouched |
| Steps that leave and return | Probe | Not counted while absent, replay still answered, new write `NOT_FOUND`, and counted again on return |
| Session revocation | Probe, author | Logout, cookie rotation and expiry during a lock wait each returned `UNAUTHENTICATED` and stopped the write. A waiting replay also returned nothing after logout |
| Lesson races | Probe, author | Withdrawal first, position first and publication first follow the lesson lock |
| Mixed stress, 20 s | Probe | Eight writers in two accounts against continuous publication and withdrawal: 5,149 accepted writes, no `INTERNAL`, 0 deadlocks. Receipts equal the sum of stored revisions, so no write was lost or applied twice |
| Bounded reads | Code, author | List, detail and resume each run one statement. Limits of 20 paths and 50 steps held. Feed query counts are unchanged |
| Roles | Probe | 626 table, column and function privileges on Learn objects compared between the live script and the approved grants: 202 granted, 0 different |
| Purge | Author, command run | Batches of 1,000, then 1, then 0. Revisions stayed, so a purged command was stale. The API role can run it and the publisher role is refused |
| Editorial command | Command run | `create-path` and `publish-path` worked as the publisher role. An extra key, a duplicate path and a repeated revision were refused |
| Migration | Author | Up, down to 6 and up again. Catalog and members stayed, private Learn tables returned empty |
| Slice A, UUID and posts | Author | Catalog, UUID boundary, pinned and withdrawn posts and the BE4 suites passed |

## Test composition at `01f95d2`

- The suite now compares both live SDL files and both live migrations with the approved text. Grants, roles, behavior assertions and historical controls are unchanged. The B tables under test come from the live migration instead of the proposal, which is stricter.
- 74 of 74 passed with zero skips, on LF and on CRLF checkouts.
- Two separate drifts, one nullable field in the live SDL and one relaxed check in migration 00007, each failed the matching comparison.
- The previous composer against the same API gave 53 passes and 21 failures, as the author reported.

## Commands

Windows amd64, Go 1.27.5, Node 24, GraphQL 16.11.0, PostgreSQL and psql 17.12 on a fresh cluster at 55514, API ports 45140 to 45145. `GOMAXPROCS=2`, required database tests, synthetic data only.

| Check | Result |
| --- | --- |
| Learn tests in `internal/app` | Passed, 5 of 5 |
| Other `internal/app` tests | 47 passed. `TestLocalIntegrationServer` is opt-in and skipped |
| `platform/database`, `learn`, `identity`, `social` | 15, 3, 6 and 3 passed |
| `offlinegrant`, `config`, `relationships`, `training`, `transport/graphql` | Passed |
| `go mod verify`, `go build ./...`, `go vet ./...` | Exit 0 |
| `go generate ./...` twice | Exit 0 both times, no Git changes and identical SHA-256 manifests |
| Race detector, Learn tests in `internal/app` | Passed, 5 of 5, no race reported |
| `check:specs` and `test:harness` on the target | Exit 0. 121 files, 43 IDs, 4 harness tests |

Clean reruns: the first specs run failed only because the scratch checkout was sparse, and passed on the full tree. The first versions of the editor deadlock probe, the privilege comparison and the command run had mistakes in the review scripts. The results above come from the corrected runs.

## Limits

- The race detector covered the Learn tests, not the whole module.
- LEARN-B-1 used injected error codes. No natural member deadlock was found.
- Not measured: production query plans, receipt size, purge throughput, sustained load. Not tested: member deletion through the application, any client, device or editorial approval of lesson texts.
- WEB5 and WCA are outside this slice.

## Rollback

Before the merge, leave #99 open. After it, revert both commits together through a PR, because `cbd6787` alone breaks the contract suite. On disposable data, stop the API, run `go run ./cmd/migrate down` once at version 7 and start the A binary at version 6. This deletes paths, progress, marks and receipts and keeps the catalog. Any database that must be kept needs an approved backup first.

## Follow-up for the BE5-LEARN-B author

1. LEARN-B-1: retry `40P01` and `40001`, then answer `UNAVAILABLE`. Keep the cause in the server log and give writes their own message.
2. LEARN-B-2: lock the step's lesson before inserting `learn_steps`, with a two-connection test.
3. LEARN-B-3: implement the limit and purge schedule once the coordinator sets them.
4. Add a parity test between the live grant script and the approved grants.

These can go in a small follow-up. If they land on this branch before the merge, retest the new SHA.
