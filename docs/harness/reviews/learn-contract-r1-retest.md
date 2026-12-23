# BE5-LEARN-CONTRACT-R1 independent retest

**Verdict: blocked at `22505eb`.** LEARN-R1, R3, R5 and R6 clear at the proposal level. LEARN-R2 and R4 still require corrections. The native Windows SQL harness also needs an output normalization fix. Start BE5 and WEB5 after the corrected revision receives an independent retest.

## Revisions and scope

| Item | Commit | Tree and result |
| --- | --- | --- |
| Assigned base and fetched `origin/main` | `e7d0f128c81821e735d6e89002507c0cc2cd8503` | `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94`. The report branch starts here. |
| Previously blocked head | `ee0b9dd3b5494c5a5ff4894f719eaf283dca7b45` | `bd39bf31ea44b15c6eefada3fc4cb4b31ca1fc6c`. Original model and DDL behaviors were reproduced. |
| Fetched `docs/learn-contract-draft` | `22505eb1ccf02c0ba5342ab0bc591267247a69f1` | `2dfe1be857a133ce4944be8cc28ce7f7117ae06a`. Direct child of the blocked head. The delta touches 11 files under `docs/harness/proposals/learn-v1/`. |
| Disposable combination with `origin/main` | `22505eb1ccf02c0ba5342ab0bc591267247a69f1` | `2dfe1be857a133ce4944be8cc28ce7f7117ae06a`. Main is an ancestor. `git merge-tree --write-tree` returned the head tree and the detached combination used that exact commit. The suites were run in both checkouts. |
| Fetched planning `origin/planning/web4-refresh` | `4340518d8b5dfb7771d5f7a7133dca11f695327d` | `3511773e3452be292950a2d0160040eaa8c6a1f0`. Read the round handoff at this revision. |

The review used the working agreement, board, shared boundaries, review procedure, prior findings and proposal. The three test checkouts were detached. Planning supplied context. The proposal, product source, migrations and preexisting root changes were preserved. [Prior review](https://github.com/RenzoGT/cubecore/blob/4173c7d0be52036e1676d969df7a21f3649dc97e/docs/harness/reviews/learn-contract-review.md) · [R1 proposal](https://github.com/RenzoGT/cubecore/tree/22505eb1ccf02c0ba5342ab0bc591267247a69f1/docs/harness/proposals/learn-v1) · [Pinned handoff](https://github.com/RenzoGT/cubecore/blob/4340518d8b5dfb7771d5f7a7133dca11f695327d/docs/harness/round-handoff.md)

## Finding-by-finding verdict

| Finding | Severity | Verdict and minimal reproduction |
| --- | --- | --- |
| **LEARN-R1 · Adjusted drill** | Original P1 | **Cleared.** In the old model, selecting `left-hand` produces an intent without `adjustment` and the diagram differs from move 0. In R1, start the left-hand variant, pass the intent to `DrillBook` and reconstruct the start from the payload. The shared diagram is before adjustment, `startFacelets` is after one `U`, and the goal is `LAST_LAYER_ORIENTED`. A cubie-model calculation verified every boundary for both hands, all reverse moves, and one counted `U2` per algorithm. Zero or two setup adjustments fail to orient the left-hand top. Right hand reaches `EXACT_SOLVED`. Redelivery opened one drill, five repetitions, including two with equal durations, received distinct presentation IDs, and the regular intent carried only contract, kind and event. Durable drill rows carried preparation and goal, with no post ID. |
| **LEARN-R2 · Session and private origin** | P1 | **Still blocked.** The former `LOCKED` result leaked a visible post link. R1 closes on a 401 or `UNAUTHENTICATED` from either resource. Neutral post revocation removes the link while preserving the lesson, a temporary failure stays unknown, and a visible post leaves a withdrawn lesson withdrawn. A delayed response is dropped after A→B. The new same-generation offline transition below still releases a new drill and a private origin link. |
| **LEARN-R3 · Localization and SDL** | Original P1 | **Cleared.** In the old publication gate, remove the English variant label and set the diagram kind to `UNKNOWN`. Publication accepts the content. In R1, both fail before publication. Independent mutations also tested a blank Portuguese group, a missing explicit-null finger tip and a mismatched adjusted facelet state. Executed both locales against graphql-js 16.11.0 with the repository SDL plus the proposal. Localized instructions differ, and geometry and preparation agree. |
| **LEARN-R4 · Immutable catalog and permission boundary** | Original P1, remaining P2 | **Partially cleared.** The native SQL run reproduced the old mutable step, withdrawn pointer and malformed locale records. R1 SQL refused those writes and invalid position references. A completion kept its original lesson under both publisher and owner attempts to retarget the step. Archived step completion was omitted from current progress and came back when the same step was republished. The model still replaces a published path at the same UUID, and the elevated lock function captures an ambient search path. See details below. |
| **LEARN-R5 · Nullable inputs and path revisions** | Original P2 | **Cleared.** In the old model, omit the GUIDE variant and receive `INVALID_POSITION`, then supply null and succeed. Old position writes accepted historical r1 while current r2 was withdrawn. R1 normalized null and omission to one receipt for both GUIDE position and mark clearing. It refused a fresh pinned-r1 path write after withdrawing r2, preserved an authorized post pinned to r1, and restored PATH at current r2 with default variant and move 0 after publication. Removed steps disappear from path destinations and old receipt replays preserve their applied revision. The GraphQL fixture carries `errors[0].extensions.currentRevision`. |
| **LEARN-R6 · Slug to UUID** | Original P2 | **Cleared at the contract level.** On both `e7d0f12` and the handoff's `133fc9e`, the explicit BE4 integration fixture, social test and local guide still use `333-oll-sune`. The Learn model resolves it through `slug` and refuses it through `id` or the post adapter. UUID plus revision succeeds. R1 specifies the atomic fixture cutover, a neutral legacy lesson omission from otherwise readable posts, an inventory query before any retained database is touched, and expiry or staleness for in-flight previews. Preserve the existing receipt branch for exact pre-cutover retries. Actual BE4 preview and write behavior remains an integration check. |

The Algorithms lookup used the alternate left-hand notation under OLL and resolved the same canonical UUID as the lesson. It left all maps identical for fresh accounts A and B. After A explicitly paused a beginner GUIDE, both members repeated the lookup and A's saved position and progress stayed identical. The queries expose no Timer write. The synthetic drill book kept its records account-scoped and separate from training-v1. An integrated test still needs to observe storage and training operations during navigation.

## Remaining defects

### P1 · LEARN-R2 · Online-only reads and handoff survive a switch to local-only

Start a POST drill and call `returnFromTimer` with lesson and post responses deferred. Change only `session.mode` from `ONLINE` to `LOCAL_ONLY`, retaining the member, generation and a valid offline grant. Resolve the pending responses with HTTP 200 for the pinned lesson and the post. `startDrill` returns `STARTED`, `DrillBook.accept` returns `OPEN` and the return result opens `LESSON` with a `POST` destination containing the UUID. An online-authorized intent delivered to the Timer after the same transition is accepted by the same guard.

The training access gate can derive a `LOCAL_ONLY` state from a prior gate while retaining its generation. The model checks `ONLINE` on entry, and its checks after awaited answers use `holds`, which accepts local-only. Require online authority again before emitting a new drill or content/link state, and at the Timer's first acceptance. Preserve local grant authority for an already accepted drill's finish and the owner's history. Add a deferred test for both post and PATH return and for the interval between authorization and first acceptance.

### P2 · LEARN-R4 · Reference path creation replaces a published revision

Given the published CFOP path, call `createPath` with the same UUID and a different slug. The old path then returns `NOT_FOUND`. Publish path r1 with different titles under that UUID and observe revision 1 with the replacement slug and title. With the actual DDL, the equivalent duplicate insert is refused by `learn_paths_guard`. Make path creation reject duplicate identity and match the SQL uniqueness rules. Verify that path publication and progress replay keep the original revision and identity after a refused creation.

### P2 · LEARN-R4 · Elevated lesson-lock function captures the migration session's search path

After applying the shipped SQL and grants on PostgreSQL 17.12, the `pg_proc` record for `learn_lock_lesson(uuid)` showed `SECURITY DEFINER` with `search_path="$user", public`. `has_database_privilege` reported `TEMP` for the API role. The function uses an unqualified relation. PostgreSQL advises excluding writable schemas from an elevated function's path and explicitly putting `pg_temp` last. Fix the setting to a trusted schema path, qualify the catalog relation and assert the deployed function settings and allowed roles in the SQL test. The probe inspected configuration and ordinary permissions. [PostgreSQL 17 CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html#SQL-CREATEFUNCTION-SECURITY)

### P2 · SQL evidence harness · Native Windows psql emits CRLF

With the native PostgreSQL 17.12 client wired directly via `LEARN_PSQL`, both checkouts ran all 58 tests and failed two checks. `tables.test.mjs` at lines 287 and 459 compares multiline `Session.run` output to LF strings. Native stdout contained CRLF. The first failure masked the remaining assertions in the current-pointer test. An external, disposable stdout/stderr wrapper that changed only line endings yielded 58 of 58 in both checkouts against the same database server. Normalize the child process output in the test harness and rerun with direct native `psql`. Retain the native results when reporting this revision.

## PostgreSQL concurrency and permissions

Ran 64-bit PostgreSQL and psql `17.12` on Windows, in a new loopback-only cluster, using the five existing migration Up sections and separate databases for old and revised DDL. The suite's SQL tests observed blocked backends through `pg_blocking_pids`. They covered both orderings of position versus withdrawal, two publishers and path publication versus withdrawal, eight duplicate writes, eight competing writes and one operation ID used on separate paths.

An independent SQL probe used separate API, publisher and observer connections on both trees. Backend PIDs were `11408 / 22412 / 33968` at the head and `33928 / 12324 / 25376` in the combination. The publisher role loaded synthetic catalog rows and published the path. API catalog UPDATE, publisher access to marks, and the outside role's lock call were denied. The observer saw the publisher block behind the API's mark lock, then the earlier mark committed and survived withdrawal. In the reverse order, the done claim waited behind the publisher and then read null from the lock function. Rolling it back removed the tentative progress row and left no done row. The independent probe also checked member deletion cascades and retained catalog rows. Session isolation between members remains a service responsibility because the API role is shared.

## Commands and limits

Windows, Node `24.13.0` and pnpm `9.11.0`. The checkout dependency used for composed schema execution was graphql-js `16.11.0` from the pinned workspace install. Disposable scripts and data were used for independent tests. No toolchain dependency was added to the repository.

| Command | Result |
| --- | --- |
| `git fetch origin`, `git ls-remote origin` for the four branch refs, `git merge-tree --write-tree origin/main 22505eb` | Exit 0. Remote base, proposal and planning matched the pins, the report ref was absent before publication, and the combined tree equals the exact head tree. |
| `git diff --check ee0b9dd 22505eb` | Exit 0. All 11 paths are in the proposal directory. |
| `node --test docs/harness/proposals/learn-v1/contract.test.mjs` at `ee0b9dd` | Exit 0, 20 passed. The independent comparison and SQL before-test additionally reproduced the blocked behaviors. |
| `node --test docs/harness/proposals/learn-v1/*.test.mjs` with native `LEARN_PSQL` at head and combination | Exit 1 each, 56 passed, 2 failed, 0 skipped. Both failures were CRLF comparisons. |
| Same test command with disposable LF adapter for `psql` | Exit 0 each, 58 passed, 0 skipped. All 12 SQL tests executed with PostgreSQL 17.12. |
| `node --test <scratch>/model-probe.test.mjs` with `LEARN_OLD` pointing at the old checkout | Exit 0 each, 8 passed. Two cases assert and reproduce the remaining model defects. |
| `node <scratch>/sql-probe.mjs` with native `psql` | Exit 0 each. The independent SQL observations are above. The probe normalizes line endings while reading child output. |
| `pnpm check:specs` and `pnpm test:harness` | Exit 0 on head, combination and report. Harness 4 passed in each. |
| `git diff --cached --check` | Exit 0 on the staged report. |

For a native client, `LEARN_PSQL` was a space-free executable path followed by `-h 127.0.0.1 -p <port> -U postgres`. The normalization run used `node <scratch>/psql-lf.mjs` in place of the executable, passing through every argument and converting CRLF on the client's two output streams. The server, DDL, queries and assertions were the same. The cluster showed zero remaining review databases and roles before shutdown.

The contract test scope covers fixture projection, the reference model and proposed DDL. Gqlgen, BE2, BE4, WEB5, browser storage, actual Timer operations and real media or device behavior remain untested.

## Correction and rollback

> Update `docs/learn-contract-draft` within `docs/harness/proposals/learn-v1/`. For LEARN-R2, fence online operations after delayed replies and at first Timer acceptance, and keep the local-only finish rule for an already accepted drill. For LEARN-R4, make duplicate path creation fail, pin the definer function's relation and trusted search path, and extend role assertions. Normalize native psql output in the harness. Add regressions for these cases and return a head with direct PostgreSQL 17 runs and all SQL tests enabled.

Reverting `22505eb` on the proposal branch would return to the earlier blocked draft. The report can be reverted independently with a normal revert of its one documentation commit. The disposable cluster was shut down after its test databases and roles were removed. This review introduces no application or migration rollback.
