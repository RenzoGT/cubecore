# BE3 · Parallel handoff

[Board](../README.md) · [Training contract](../training-v1/README.md) · [UI rules](../../design/studio/frontend.md#product-ui-rules)

Copy this block into a separate chat. Both executors start at the same implementation revision.

```text
You own CubeCore BE3. Implement and test the Go training synchronization service in this chat. Respond in Brazilian Portuguese. Write code, repository docs and commit messages in English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Shared implementation base: f3e2fc77db153fe2f3d11a4ee0c85f8a6024d7d5 (includes PR #15)
Your branch: feat/training-sync
Contract: https://github.com/RenzoGT/cubecore/blob/f3e2fc77db153fe2f3d11a4ee0c85f8a6024d7d5/docs/harness/training-v1/README.md

Use a clean dedicated checkout. Fetch origin, inspect git status --short --branch and verify the shared base is an ancestor of origin/main. Create your branch from that exact SHA. If the task branch already exists, inspect its history and resume without losing newer work. Never switch another executor's checkout. Keep the other lane's commits out of your branch. The planning prompts may be newer than the implementation base.

Read AGENTS.md, docs/harness/{README,contracts,review,backend}.md, docs/harness/reviews/{be2,web3}.md and docs/harness/training-v1/{README.md,examples.json,enrollment.json}. Run node --test docs/harness/training-v1/contract.test.mjs from the root. Use these examples as read-only test inputs. Preserve the shared planning files, Nest/Prisma, unrelated edits and other running previews. Report contract mismatches to the coordinator and continue independent work.

Own services/api/ only. WEB3-INT runs independently on feat/training-integration. Read docs/architecture/{backend,timer}.md, docs/database/domain.md, specs/timer/README.md and services/api/docs/{graphql-contract,identity-contract,offline-grants}.md. Preserve BE1 and BE2 behavior, especially the cookie session boundary, schema-scoped migrations, readiness checks and anonymous denial.

1. Unblock the web lane first. In an early buildable commit publish the proposed training-v1 GraphQL SDL, matching generated bindings and services/api/docs/training-contract.md on your branch. Include exact operations, inputs, nullability, scalars, receipt and page examples, per-item errors, cursor expiry and snapshot recovery. Include sanitized test vectors and generation commands. Keep unfinished paths closed. Push this commit, report its SHA and document link immediately in this chat for coordinator review, then continue without waiting. Flag subsequent wire changes with a new revision and SHA.

2. Implement authenticated syncTraining(operations, after), trainingChanges(after, first) and consistent snapshot recovery in Go and PostgreSQL 17. Derive the owner exclusively from the active BE2 session. Offline grants cannot authenticate API requests. Reject invalid envelopes and foreign cursors before writes. Enforce 50 commands per batch, 256 KiB decoded body, page default 20 and maximum 50. Preserve GraphQL limits, error privacy and request cancellation.

3. Add reversible Goose migrations, sqlc queries, gqlgen bindings and readiness requirements. Scope every parent, row, receipt and cursor by member. In a transaction per command serialize on the member sync head, check replay before revision, validate payload and scoring, apply mutation, append immutable change and persist receipt atomically. Preserve raw milliseconds, inspection, setup, source order, penalty evidence and revisions. Handle identical retries, changed payload under the same ID, stale edits, missing parent, deleted entity, tombstones and concurrent devices. No silent resurrection, automatic compaction or publication. Advance cursors only through delivered changes.

4. Prove TIMER-03–07 server responsibilities, API-05 and relevant API-07 limits. Replay the shared fixture after a lost acknowledgement twice. Expect one session, exactly five attempts, six stable receipts and Ao5 10.00. Test two pages, a second account, equal times with distinct IDs, +2 yielding 10.33, stale revision, delete, delayed edit, expired cursor, interrupted batch and concurrent writers. Provide an owner-scoped count query and repeatable G1 setup. Keep test principals and provider doubles isolated.

5. Use only a fresh disposable PostgreSQL 17 instance. Set CUBECORE_API_REQUIRE_DB_TESTS=1 and CUBECORE_API_TEST_DATABASE_URL. From services/api run go mod verify, go generate ./... with a clean second-pass comparison, go test -count=1 ./..., go vet ./... and go test -race ./... where supported. Validate the API Compose config, clean Up, replay, Down, reapply, foreign-schema safety and readiness. Report skips and unavailable tools. Document how WEB3-INT can exercise real Go sessions and sync locally using isolated test adapters without enabling production test login.

Use focused commits. Inspect git diff --cached --stat and git diff --cached --check before committing. Push only feat/training-sync to origin, verify the remote SHA and return the task ID, base and head SHAs, changed paths, contract revision, acceptance evidence, commands and exit codes, known gaps and rollback. Distinguish fixtures, emulation and real services. The coordinator owns PRs, reviews, merges, board updates and G1. No force-push, deployment, provider procurement, shared database changes, production credentials, social publishing or next packet.
```
