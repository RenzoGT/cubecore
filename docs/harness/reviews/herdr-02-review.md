# BE5-LEARN-A review · Changes requested

[Board](../README.md) · [Review procedure](../review.md) · [learn-v1](../proposals/learn-v1/README.md) · [Learning cases](../../../specs/learning/README.md)

Independent review on 24 December 2026 of `feat/learn-catalog` at `11d02d8bad469e945376f413ef9aa932f44f8a2a`. Base and current main: `f0aca83259307758ca22a7bf52a93de529a10227`. The packet is `parallel-after-r5.md` at `83e6eaa`. Both remote references were unchanged at the end of the review.

## Verdicts

| Question | Verdict |
| --- | --- |
| BE5-LEARN-A at `11d02d8` accepted for merge | **No.** LEARN-A-1 breaks the accepted API-07 rule on the post feed. The fix goes to the author on the same branch |
| Combination with `f0aca83` | **Same verdict.** The target is a direct child of the base. The merge commit and the head have the same tree, `4976ebf` |
| Catalog contract usable by WEB5-LEARN-A | **Yes, for generating types.** `services/api/schema/learn.graphql` is blob `e537fc8`. Its 21 type definitions and both queries equal the approved SDL. WEB5 still starts after acceptance |
| Migration, roles, publication gate, UUID switch and rollback | **Pass**, with the P3 items below |
| Contract suite after the merge | **Needs a coordinator decision.** LEARN-A-2 is outside the author's scope and should land with this slice |

## Findings

| ID | Priority | Location | Observed |
| --- | --- | --- | --- |
| LEARN-A-1 | P2, blocks | `services/api/internal/social/reads.go:118` | Every post with a lesson runs its own catalog query. SQL grows with the number of posts |
| LEARN-A-2 | P2, merge condition | `docs/harness/proposals/learn-v1/graphql.test.mjs:26`, `tables.test.mjs:107` | The accepted contract suite passes 74 of 74 on the base and 51 of 74 on the target |
| LEARN-A-3 | P3 | `services/api/internal/learn/catalog.go:123` | A slug containing U+0000 returns `INTERNAL` and writes an error log |
| LEARN-A-4 | P3 | `services/api/internal/app/learn_test.go`, `internal/learn/content_test.go` | Eight broken rules pass the delivered Learn tests |
| LEARN-A-5 | P3 | `services/api/internal/learn/content.go:94` | A text holding only U+FEFF passes the gate as nonblank |
| LEARN-A-6 | P3 | `services/api/internal/learn/publish.go:64` | A retry with another review date exits 0 and ignores the new date |

### LEARN-A-1 · Feed queries grow with posts

[API-07](../../architecture/backend.md) requires a query count "bounded by relation types, independent of post count". The [BE4 review](be4.md) accepted one feed statement for 1 and for 50 posts, after the session lookup. `project` now calls the catalog adapter once per row. `cmd/api` always wires that adapter.

The probe repeats the method of `TestSocialFeedQueryCount`, with the real catalog and posts that all name the same Sune revision:

| Posts in the discovery page | Statements, expected | Statements, observed |
| --- | --- | --- |
| 1 | constant | 2 |
| 10 | constant | 11 |
| 50 | constant | 51 |

The delivered test still passes because it uses no lesson provider and its posts have no lesson. The author's evidence mentions individual lookups but does not relate them to API-07. On loopback the 50-post page took 9.5 ms. With a remote database each statement adds a round trip.

### LEARN-A-2 · The accepted contract suite no longer runs

The suite composes the live schema and migrations with the proposal files. Those definitions now exist twice.

| Suite | Base | Target | First error |
| --- | --- | --- | --- |
| `contract` and `regressions` | 49 of 49 | 49 of 49 | |
| `graphql` | 4 of 4 | 0 of 4 | `There can be only one type named "LearnLocale"` |
| `tables` | 21 of 21 | 2 of 21 | `function "learn_localized" already exists` |

CI does not run this suite, so a green CI run will not show it. The delivered SQL and SDL are not wrong. The harness needs to exclude the parts that became live, or pin its inputs to the base. BE5-LEARN-B needs the suite for paths, progress and marks. The files are outside `services/api`, so the coordinator should assign the change.

### Smaller findings

- **LEARN-A-3.** `learnLesson(slug: "a\u0000b", locale: EN)` returns HTTP 200 with `INTERNAL` and a `requestId`. The reference returns `NOT_FOUND`. PostgreSQL rejects the byte, and any signed-in member can repeat it. Check the slug shape before the query.
- **LEARN-A-4.** I broke one rule at a time and ran only the author's Learn tests. These survived: search limit, page limit, title search, both references sent together, invalid revision, editorial order, a missing future revision of an existing lesson, and the lower-layer check. Two controls, cursor member binding and the goal check, were caught. The delivered code is correct for all eight, as shown below. There is also no Go test with concurrent publish and withdraw.
- **LEARN-A-5.** The reference treats U+FEFF as blank. Go `TrimSpace` does not. I did not test the SQL check with it. This was the only gate difference found, in 84 generated cases of the same kind.
- **LEARN-A-6.** Publishing revision 1 again with the same content and a review date of 2027 succeeds, and the stored date stays 2026. A review date of 2030 was accepted for a new revision published now. The contract is silent on both. Either refuse them or state the behavior in the guide.

## Evidence

Windows 10 amd64, Go 1.27.5, Node 24.13.0, pnpm 9.11.0, PostgreSQL 17.12, LLVM MinGW. The checkouts and the cluster were created for this review, on loopback port 55731, with `fsync=off`. Providers, mail, members and lessons were synthetic. Checkouts used LF line endings.

| Command | Tree | Result |
| --- | --- | --- |
| `go vet ./...` | Head, and combined after generation | Exit 0 |
| App package, all 49 tests, in five parallel shards | Head | 48 passed, 1 skipped |
| App package, all 49 tests, `-race`, in five parallel shards | Combined | 48 passed, 1 skipped, no race reported |
| Every other Go package | Head, and combined with `-race` | Exit 0 for both |
| `go generate ./...` twice | Combined | Exit 0. Same hash before, after the first and after the second. Clean Git status |
| `check-specs.mjs` and the four harness tests | Head | Exit 0. 121 files and 43 case IDs |
| learn-v1 contract suite, with `graphql` resolved from an existing install | Base and head | See LEARN-A-2 |
| `pnpm check:specs` and `pnpm test:harness` | This branch with the report | Exit 0. 122 files, 43 case IDs, 4 tests |

The skipped test is `TestLocalIntegrationServer`, which is opt-in. The database tests were required and did not skip.

| Acceptance | Action | Observed | Result |
| --- | --- | --- | --- |
| LEARN-01, reads | 666 lesson and list requests over HTTP compared with the reference model, in both languages | 658 equal. Two are LEARN-A-3. Six are a search starting with U+0085, which Go ignores as a space and the reference does not. That is harmless | Pass with P3 |
| LEARN-02, data | Facelets at the eight Sune boundaries, `U2` as one move | Author test passes and reads the independent fixture | Pass |
| LEARN-R3, gate | 8,154 generated contents compared with `checkRevision` | 1,841 accepted by both. 84 accepted only by Go, all LEARN-A-5. None refused only by Go | Pass with P3 |
| LEARN-R4, tables | Migration compared with `tables.sql` | Up section equals the approved lesson part plus Goose markers. No path, mark or receipt table | Pass |
| LEARN-R4, roles | Every table, sequence, column and function privilege listed for both roles | API: read and lock on the catalog. Publisher: append, position, pointer and withdrawal. No member or post access for the publisher | Pass |
| API role in use | The app suite run with the server connected as the granted API role | 48 passed, 1 skipped. Two failed first because my shim applied grants at the wrong time. Both passed with the shim corrected | Pass |
| Publish and withdraw races | 60 rounds with two publishers of revision 2, one withdrawal and one member lock | One winner each round, pointer always at 2, no deadlock. A held member lock delayed the withdrawal | Pass |
| LEARN-06, server part | Withdrawal seen by lesson, preview, post and receipt | Author test passes. No title or notation in the withdrawn answer | Pass |
| LEARN-R6, UUID | Slug sent as an ID, legacy slug stored in a post | `INVALID_ID`, `LESSON_NOT_REVIEWED`, and a readable post without a lesson. The preflight query lists the legacy row | Pass |
| Outage | Database dropped under a live session | HTTP 503, `UNAVAILABLE`, `requestId`, `no-store` | Pass |
| API-07, feed | Statements by page size | LEARN-A-1 | **Fail** |
| Scope | Changed paths and SDL | Only `services/api`. No B operation is exposed. `viewer` is the documented initial state | Pass |

The editorial command was run as built, with the guide's roles. Create, publish, identical retry and withdrawal exit 0. A duplicate identity, changed content, a skipped revision and an unknown lesson exit 1. A retry does not reopen a withdrawn revision.

## Rollback

Exercised in a disposable database that began at version 5 with one member and two posts:

1. The target server reports `behind` at version 5. After `migrate up` and the grants it is ready as the API role.
2. `migrate down` once returns to version 5. No Learn table or function is left, and both posts remain.
3. The base server is ready again. The target server reports `behind`.
4. `migrate up` and the grants restore an empty catalog. Both posts remain.

To undo a merge, stop the API, export the catalog if it matters, run `migrate down` once at version 6, revert the commit and start the base binary. Posts saved with a UUID stay readable, but the base shows no lesson for them. This review changes only this file, so reverting its commit is enough.

## Limits

- LEARN-03 to LEARN-05, the player, offline return and practice belong to WEB5 and were not tested.
- No browser, Linux or container run. Docker was not running, so Compose was not started. `pnpm verify` was not run, because no JavaScript workspace changed.
- Timings come from one loopback machine with relaxed durability. They are not capacity figures.
- Catalog search was not measured with a full set of about 125 cases.
- The race probe covers the catalog. Member writes under these locks belong to BE5-LEARN-B.
- Lesson texts are synthetic and still need an editorial review.

## Follow-up

**Author, on `feat/learn-catalog`:**

1. Resolve all lessons of a page in one statement, for every feed that uses `project`. Keep the exact revision and withdrawal rules.
2. Extend `TestSocialFeedQueryCount` with the catalog adapter and posts that name lessons. Expect the same count for 1 and 50 posts.
3. Return `NOT_FOUND` or `BAD_USER_INPUT` for a malformed slug, and treat U+FEFF as blank.
4. Add tests for the eight surviving rules and one concurrent publish and withdraw.
5. Decide and document LEARN-A-6. The guide could also say that `/readyz` reports the database as `unreachable` when the grants are missing.

**Coordinator:** assign LEARN-A-2 so it merges with this slice. Keep WEB5-LEARN-A and BE5-LEARN-B waiting for acceptance. A retest can be limited to the changed files, the feed count, the full Go and race suites, and the contract suite.
