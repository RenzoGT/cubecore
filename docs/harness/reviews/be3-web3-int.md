# BE3 and WEB3-INT review · BE3 accepted, WEB3-INT open

[BE3 PR #17](https://github.com/RenzoGT/cubecore/pull/17) · [WEB3-INT PR #18](https://github.com/RenzoGT/cubecore/pull/18) · [BE3 packet](../prompts/be3.md) · [WEB3-INT packet](../prompts/web3-int.md) · [training-v1](../training-v1/README.md) · [G1](../review.md#review-gates)

Reviewed on 19 December 2026 from base `f3e2fc7` with main at `f95103d`. Both draft PRs passed the GitHub `verify` job. `main` has no branch protection. The coordinator used clean worktrees on Linux, Go 1.27.5, a disposable PostgreSQL 17.12 in tmpfs from `services/api/compose.yaml`, Node 24.22.3, pnpm 9.11.0 and Chrome for Testing 158.0.8127.88. No shared database, deployment, live provider or real credential was used.

| Item | Revision | Verdict |
| --- | --- | --- |
| Contract `be3-training-2` | [3c11b8e](https://github.com/RenzoGT/cubecore/commit/3c11b8ec40db5596bccb7c290065707b7329bde0). The SDL has not changed since `4d91a32` | Approved. Writes are released |
| BE3 | [3c11b8e](https://github.com/RenzoGT/cubecore/commit/3c11b8ec40db5596bccb7c290065707b7329bde0), merged as [6af56fe](https://github.com/RenzoGT/cubecore/commit/6af56feaf66c2c4745bfab99750c65ecaeb663f0) | Accepted. See the [retest](#be3-retest-at-3c11b8e). The first round at `4d028a5` requested changes |
| WEB3-INT | [cd641c4](https://github.com/RenzoGT/cubecore/commit/cd641c4638604fc5d781cf054a5f60c7bd6473b4) | Stays draft. The BE3 transport is not bound |
| G1 | — | Pending. No server count, replay or conflict through the web client |

## Contract

The operations, types, nullability and scalars match training-v1 and the WEB3 consumer. Two items block activating writes:

1. **Incident limit.** `services/api/internal/training/command.go:31,466` and `training-contract.md:67` cap incidents at 20. training-v1 sets no count. The accepted WEB3 client lets a member add any number. A queued correction with 21 incidents is rejected as `BAD_USER_INPUT` / `INVALID_INPUT` (reproduced) and could never sync. Decision: `be3-training-2` accepts any number of unique incidents within the 256 KiB body. Clients must never truncate, drop or rewrite queued operations.
2. **One training field per document (API-07).** `services/api/internal/transport/graphql/server.go:22-27` has no field or complexity limit. One request with four aliased `syncTraining` fields applied 200 operations in 51 KB. One 9 KB query ran 200 aliased `trainingSnapshot(first: 50)` fields. Decision: reject documents that select more than one training field before execution.

The following points are compatible as published:

- **Receipt without `kind`.** training-v1 receipts have no `kind` either. The client takes it from the submitted operation, matched by position and `operationId`.
- **Nullable rejection fields.** `currentRevision` and `current` arrive as explicit nulls. Expect 0 and null for an absent entity, and null and null for ID_REUSED, INVALID_INPUT and PARENT_MISSING. The adapter normalizes them.
- **Fixed snapshot watermark.** The watermark stayed 8 across three pages while a write landed between pages. The resume delivered that write as sequence 9. The adapter must carry and compare the watermark.

## BE3 evidence

| Command or check | Exit | Result |
| --- | --- | --- |
| `go mod verify` | 0 | All modules verified |
| `go generate ./...` twice, `git status --porcelain` after each | 0, 0 | No diff |
| `go vet ./...` | 0 | Clean |
| `CUBECORE_API_REQUIRE_DB_TESTS=1 go test -count=1 -v ./...` | 0 | 190 tests and subtests passed. `TestLocalIntegrationServer` was skipped by design because it is gated by environment variables |
| `go test -race -count=1 ./...` | 0 | Clean |
| `docker compose -f services/api/compose.yaml config --quiet` | 0 | — |
| `cmd/migrate` on a fresh database beside schema `foreign_app` holding `training_sessions` and `cubecore_api_schema_migrations` | 0 each | Up, a repeated up (no-op), status 00001–00004, down (training tables removed) and reapply. The foreign row is intact |
| `cmd/api` `/readyz` | — | 200 after up, 503 `schema: behind` after down, 200 after reapply |
| Anonymous `trainingChanges`, 300 KB body | — | `UNAUTHENTICATED`, HTTP 413 |
| Independent Node replay through real BE2 sessions on the local integration server | 0 | 17/17 passed (details below) |
| `g1-training-count.sql` for A after two replays, then for B | 0 | A: sessions 1, attempts 5, tombstones 0, changes 6, receipts 6, head 6. B: all zeros |
| API-07 alias probe | — | 4 aliased writes applied 200 operations in one request. 200 aliased snapshots ran in one request |

The independent replay checked these results:

- Six receipts stayed identical after a lost acknowledgement and two replays, and match the fixture.
- One session and five attempts, with Ao5 10.00.
- Two pages: sequences 1–3, then 4–6.
- A changed replay returned ID_REUSED.
- B received PARENT_MISSING and INVALID_CURSOR, and never received A's receipt.
- After +2 the raw time stayed 8000 and Ao5 became 10.33.
- A stale edit returned STALE_REVISION with current revision 2.
- After the delete, the delayed edit returned DELETED. Four attempts remain, with no Ao5.

Code review confirmed these properties:

- The member comes only from the BE2 principal.
- Every key and query is scoped by `member_id`.
- The envelope and cursor are checked before any write.
- Each command runs in one transaction that holds the member head lock.
- The replay check compares a canonical typed command before the revision check.
- Changes and receipts are append-only, enforced by a trigger.
- Cursors are HMAC-bound to the member, the cursor kind and the contract.

Non-blocking notes:

- A JSON array POSTed to `/graphql` returns HTTP 400 `INTERNAL`. This predates BE3 and comes from BE1.
- Snapshot pages rescan the member's changes. This is acceptable at v1 sizes.

## WEB3-INT evidence

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | — |
| `pnpm verify` | 0 | Specs, harness, lint, types, tests and builds |
| `pnpm --filter web test:training` | 0 | 33/33 |
| `node --test docs/harness/training-v1/contract.test.mjs` | 0 | 4/4 |
| WEB1, WEB2, WEB2-UI, training and BE2 browser suites, run serially | 0 each | 6/6, 11/11, 9/9, 7/7, 2/2 |
| Production Next build proxied to the real Go local integration server | 0 | See below |

The production build against real Go (BE2 sessions and the test-only provider, Chrome with a persistent profile) showed these results:

- `/training` was locked for an anonymous visitor.
- A signed in and enrolled with a real BE2 grant.
- After closing every tab and the browser process, an offline relaunch opened the timer.
- Five Space solves were saved, giving Ao5 0.90.
- After switching online to B, B saw no history and no best time.
- After signing back in as A, history showed exactly 5 attempts and 6 pending operations.
- After logout, offline access stays locked until A enrolls again.

This is emulation with real Go and PostgreSQL. It is neither provider evidence nor a physical device.

From the recordings, UI-02 enters focus on the first inspection frame, with only the logo and the clock and no toolbar flash. The scramble is visible before inspection. A repeated stop saves one attempt. Captures show decimal points in PT-BR and English, history, averages and PB, 320, 390 and 430 px, desktop, landscape, 200% text, reduced motion and the renderer-failure poster. Touch is CDP emulation. No physical device was exercised.

The following items are open:

- **Blocking.** `SyncTraining`, `TrainingChanges` and `TrainingSnapshot` are not generated from the reviewed SDL or bound to a real `TrainingTransport`. `onSync` is not connected in the production app. The adapter rules above, BE2 lock capture and identity revalidation before applying each response are still missing.
- **Non-blocking.** `formatRawSeconds` drops trailing zeros and minutes, for example `Raw 11.1 s` beside `11.10`. Client entry does not yet mirror the server text rules for control characters. A single operation over the batch byte budget would wait silently.

## BE3 retest at 3c11b8e

`be3-training-2` added commits `1fe2ccc`, `b7eb940` and `3c11b8e`. It made no SDL change and touched only `services/api/`.

| Command or check | Exit | Result |
| --- | --- | --- |
| `go mod verify` | 0 | All modules verified |
| `go generate ./...` twice, `git status --porcelain` after each | 0, 0 | No diff |
| `go vet ./...` | 0 | Clean |
| `CUBECORE_API_REQUIRE_DB_TESTS=1 go test -count=1 -v ./...` | 0 | 201 tests and subtests passed, with the same environment-gated skip |
| `go test -race -count=1 ./...` | 0 | Clean |
| `docker compose -f services/api/compose.yaml config --quiet` | 0 | Migrations and Compose are unchanged since `4d028a5` |
| Independent replay | 0 | 17/17 passed. `g1-training-count.sql` returned A `1, 5, 0, 6, 6, 6` and B all zeros |
| Incidents | — | A correction with 21 incidents and a CREATE with 200 incidents were applied. Order was preserved, and an identical replay returned the same receipts |
| One training field per document | — | Each of these returned `BAD_USER_INPUT` / `QUERY_TOO_COMPLEX` with nothing written: 4 aliased writes (200 operations), 200 aliased snapshots, a fragment spread used twice, `@skip` with `@include`, and two operations. One training field together with `me` still works |
| JSON array body | — | HTTP 400 `BAD_USER_INPUT` |

PR #17 had green CI on `3c11b8e`, no open threads and no branch protection. It was merged against the reviewed SHA as `6af56fe`. The tree matches the coordinator's local merge (`40c4096`), and the [main workflow](https://github.com/RenzoGT/cubecore/actions/runs/50530233040) passed.

## Next steps

1. Done. BE3 `be3-training-2` was accepted and merged.
2. WEB3-INT binds the transport on `feat/training-integration`, merges main after BE3 and reruns the suites. G1 then runs on that combination, with the server count from `services/api/docs/g1-training-count.sql`.
