# BE-DM-CONTACT-RETEST-R2

**Accept the closed internal contact slice at `05116790f45061e099d8fb7057cd5c2a37b01392` and its combination with main `36808d8c4158afe72cf129f1ea7ce53c0189a530`.** The manual Learn integration clears the R1 combination blocker, and the R1 budget correction holds. Keep the rollout gate for migration order and role grants. Public messaging stays closed.

## Revisions

- Assigned base `36808d8c4158afe72cf129f1ea7ce53c0189a530`, main after #129.
- Reviewed [PR #130](https://github.com/RenzoGT/cubecore/pull/130) and `feat/dm-contacts` at `05116790f45061e099d8fb7057cd5c2a37b01392`. The initial `git ls-remote` matched both head refs and main.
- The submitted revision has parents `4f0340b8463657377114d89a6046dfadbbcdc80d` and the assigned base. `git merge-base` returned the assigned base. `git merge-tree --write-tree 36808d8 05116790` returned `51b117ad0b4c61a9ae053d59039400dcffdae31d`, the exact head tree. Each tree was exercised in a separate sparse, detached LF checkout.
- The historical control `git merge-tree --write-tree 36808d8 4f0340b` exited 1 and reproduced conflicts in `internal/app/app.go` and `internal/platform/database/database_test.go`, as anticipated in the [R1 review](https://github.com/RenzoGT/cubecore/blob/31543497469b573b0c0c6996b3defa0325bd5308/docs/harness/reviews/herdr-19-retest-r1.md). Reviewed that report and the planning packet, board and handoff at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b` by object lookup.

The historical verdict for `4f0340b8463657377114d89a6046dfadbbcdc80d` stays accepted for the closed R1 correction with its original base, and blocked for direct combination with `36808d8`. The R2 verdict applies to the submitted manual resolution and the resulting tree.

## Integration review

| Area | Evidence |
| --- | --- |
| `app.go` resolution | Runtime readiness includes Learn Catalog, Learn Progress and DM alongside the existing modules. The binary derives version 8 from the embedded migrations. The Learn resolver and catalog adapter carry through from main. The sole DM callback is `contacts.BlockStep` in the existing social block transaction. |
| `database_test.go` resolution | The checker layers the Learn Catalog requirements at 6, Learn Progress at 7 and DM at 8. The clean install, status, schema confinement and rollback assertions account for eight migrations. The Down sequence puts `dm_requests` before `learn_receipts` and `learn_lessons`. The Learn rollback regression separately checks that Down of 00008 preserves learning receipts, completed steps and the path revision before Down of 00007. |
| Generated model inputs | The 00007 blob `68efe35d9cc31dc8439438efc78cbf2472f2e2a6` is identical to main. All five sqlc stores contain ten Learn types covering Catalog and Progress and seven DM types. The only `internal/dm` delta from `4f0340b` is the regenerated `store/models.go`. |
| Default closed and policy boundary | `app.New` supplies nil eligibility and empty limits. The service fixture denies valid commands under incomplete limits and denies contact under nil policy with otherwise complete limits. The authenticated app test rejects six proposed fields as both queries and mutations and uses the existing `setMemberBlocked` operation. Diff against main is empty for the SDL, generated transport, route registration, clients, product policy and acceptance specs. |
| R4 vector parity | Compared ordered values with the [reviewed DM examples](https://github.com/RenzoGT/cubecore/blob/34c4b0192cdecded4b95c61cdb8c7e6af59a976c/docs/harness/proposals/dm-v1/examples.json). All five groups match. Access uses the four implemented columns for 14 rows. The other groups contain 16 races, 13 pauses, nine block revisions and eight status revisions. |

## Independent PostgreSQL probes

The probes use disposable databases, synthetic sessions and a Go overlay. Their inputs and output are in the scratch directory.

| Gate | Observation |
| --- | --- |
| Runtime readiness | With the embedded schema at 8, `GET /readyz` returned 200. Temporarily renaming a required column on `learn_lessons`, `learn_path_progress` or `dm_requests` independently returned 503 with `schema=incompatible`. Restoring each column brought back 200. |
| Forward and reverse migration order | Applied 00001–00007, seeded a member pair, Learn progress and a Learn and block receipt under one operation UUID, then applied only 00008. Added a `dm-start` receipt under the same UUID. Down of 00008 removed the private tables and receipt and preserved the Learn revision and receipt, members and block. Down of 00007 removed progress and kept Catalog and members. Up reapplied 00007 then 00008. In a separate database, the deliberately incomplete history 1–6, 8 caused Goose to reject the later 00007 as out of order. |
| Restricted roles | Before the DM grant script, the local API role could update Learn progress and held no tested DM privileges. After the script, it could select DM requests, update their state and insert messages. Request body updates and message reads were denied. The publisher held neither Learn progress nor DM request read access. Reapplying both grant files after reverse rollback restored the expected matrix. The delivered restricted-role app test also completed a first Learn write while the shared member pair lock was held. |
| Member block and repeat | Revoking the API role's `SELECT` on `dm_requests` made the closed configuration return `RETRY_LATER` for a block. The pending request, follow, block count and receipt counts stayed intact. Restoring the grant let the same operation key remove the follow, withdraw the request and record one block receipt across two submissions. The original DM receipt then returned `UNAVAILABLE`. The delivered app test also closes an existing conversation and leaves it ended after unblock. |
| Budget and receipt regression | At a one-check cap, ten fresh starts covered both expected routes against pending, fresh, blocked, unresolved and absent peers. All returned `RATE_LIMITED` with a one-minute retry interval and zero pair reads, follow queries or policy calls. A changed peer on an existing key returned `IDEMPOTENCY_CONFLICT` with no pair or policy work. Matching replay returned `RETRY_LATER` during policy outage and the same request when policy recovered. Each matching replay made one pair read and one policy call. The request, message, conversation, budget and receipt counts and mailbox revision sum stayed fixed. |

## Findings and release boundary

**P3 · Evidence wording.** A successful fresh start made one pair read and one policy call for route selection, then repeated both while constructing the response after the write. Clarify this in the R1 correction paragraph, which describes the read and policy as occurring once. The at-cap result remains closed. [Delivery evidence at the reviewed head](https://github.com/RenzoGT/cubecore/blob/05116790f45061e099d8fb7057cd5c2a37b01392/services/api/docs/dm-contacts-evidence.md#review-correction-r1)

**Rollout gate.** Bring the owned database to 00007 before 00008. Install the Learn and DM grants before starting the new binary with a restricted runtime role. Schema readiness checks version and column shape. Confirm the role separately with a block and unblock smoke test, including after reapplying an Up. Send the P3 evidence clarification and this rehearsal to the #130 author.

**Rollback from 8.** Stop the API. As schema owner, run `go run ./cmd/migrate down` once from the reviewed version 8 checkout to remove the seven private tables and four private receipt operation types. Use the version 7 API binary against the restored schema and run the restricted-role smoke check before restoring traffic. A second Down removes Learn Progress and belongs to a separate rollback. A future Up recreates the DM tables and requires reapplying their grants. A persistent database containing real contact records would require an approved recovery plan before Down.

**Acceptance limits.** API-01 has local generation evidence. API-02 and the database portion of API-08 have local readiness and migration evidence. The Learn results cover its contract, integrated GraphQL and local PostgreSQL regressions. LEARN-01 through LEARN-06 still require their product and device evidence. SOCIAL-06 and SOCIAL-07 stay open for participant history, reporting, moderation and revocation from the product. Keep messaging closed pending eligibility ownership, younger-member policy, rate values, pause duration, retention, deletion and report review. Live providers and roles, browsers and devices, Linux, sustained load and full workspace verification were outside this retest.

## Commands and results

Windows amd64, Go 1.27.5, PostgreSQL and native psql 17.12, Node 24.13.0, pnpm 9.11.0 and GraphQL 16.11.0. Go used the existing `../be4-tools` toolchain and build and module caches with `GOPROXY=off` and `GOTOOLCHAIN=local`. `CUBECORE_API_REQUIRE_DB_TESTS=1` made database coverage mandatory. The synthetic cluster listened only on `127.0.0.1:55519`. `LEARN_PSQL` used the existing native client with the matching DLLs on the command's `PATH`. `NODE_PATH` pointed at the existing GraphQL dependency.

| Check | Result |
| --- | --- |
| `go test -json -count=1 -timeout=300s -p=1 -parallel=1 ./internal/dm ./internal/platform/database ./internal/social ./internal/relationships ./internal/learn ./internal/app` | Both trees exited 0. The six packages passed 84 top-level tests per tree, including 54 app tests. Only `TestLocalIntegrationServer` skipped, since the standalone server and control flags were unset. |
| `go test -json -race -count=1 -timeout=300s -p=1 -parallel=1 ./internal/dm ./internal/social ./internal/relationships ./internal/learn` | Both trees exited 0. Each passed 15 top-level tests with zero skips. |
| `go test -json -race -count=1 -timeout=240s -p=1 -parallel=1 -run '^Test(PrivateContact\|Learn\|Social\|.*Block)' ./internal/app` | Both trees exited 0. Each passed 14 selected app tests with zero skips. |
| `go vet -p=1 ./...`, `go generate .`, `git diff --exit-code -- .`, `git status --porcelain --untracked-files=all` | Both trees exited 0. The sole Go generator entry point reran gqlgen and sqlc. Tracked diff and status output were empty after generation. |
| `go test -json -count=1 -timeout=150s -p=1 -parallel=1 -overlay <scratch-overlay> -run '^TestR2Independent' ./internal/dm ./internal/app` | Both trees exited 0. Three independent probes passed on each tree. |
| `node --test --test-concurrency=1 docs/harness/proposals/learn-v1/*.test.mjs` with the four files expanded by PowerShell | Both trees exited 0. All 74 cases per tree passed, with the same test names and zero skips. This covers 21 contract cases, 28 reference regressions, four GraphQL cases and 21 PostgreSQL and harness cases. Per-case output is in `exact-learn-v1.log` and `combined-learn-v1.log`. |
| `pnpm check:specs` and `pnpm test:harness` | Both trees exited 0 on the completed sparse copies. Each checked 123 files and 43 acceptance IDs and passed 8/8 harness tests. The harness emitted a module-type warning. |
| `git diff --check 36808d8 05116790`, `git diff --check 4f0340b 05116790` and the scoped transport, clients and policy `git diff --exit-code` against main | All exited 0. |
| `pnpm check:specs`, `pnpm test:harness`, and `git diff --cached --check` on `docs/herdr-19-retest-r2` | Report validation and staged whitespace check exited 0. The report adds one file to the specs run. |

The ownership check required a command-scoped Git trust setting in the report worktree. The first scratch alternates file used CRLF and Git could not open it. LF alternates fixed both checkouts. The first exact-tree specs run failed on the missing `.github/workflows/ci.yml` in the sparse projection. Adding the tracked `.github` path made the specs checks pass on both copies. A quoted Node version probe confirmed GraphQL 16.11.0 after PowerShell stripped the quotes in the first probe.

The combined serial Go test finished successfully during a transient disk-space drop to about 2.08 GB. The guard halted the next stage. PostgreSQL stopped cleanly. I resumed when free space recovered to more than 5 GB and reused the same disposable cluster.

Final PostgreSQL logs showed zero `deadlock detected` messages. The cluster contained only the administrative `postgres` database among non-template databases and zero probe or DM test roles before shutdown. `pg_ctl stop -m fast -w` exited 0, `pg_ctl status` returned 3 and no listener remained on 55519. Removed the two disposable checkouts and the review's Go temporary directory. The logs, overlays, probe sources and stopped cluster remain under `../herdr-19-retest-r2-evidence`. The cleanup finished with 7.28 GB free.
