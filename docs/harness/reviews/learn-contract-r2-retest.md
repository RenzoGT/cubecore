# BE5-LEARN-CONTRACT-R2 independent retest

**Approved for merge at `78c1d63` within the proposed learn-v1 contract scope.** The remaining LEARN-R2 and LEARN-R4 findings and the Windows SQL harness failure reproduced at `22505eb` and cleared at this head. LEARN-R1, R3, R5 and R6 retained their contract-level results.

## Revisions

| Revision | Commit | Tree |
| --- | --- | --- |
| Assigned base and fetched `origin/main` | `e7d0f128c81821e735d6e89002507c0cc2cd8503` | `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94` |
| Prior blocked proposal | `22505eb1ccf02c0ba5342ab0bc591267247a69f1` | `2dfe1be857a133ce4944be8cc28ce7f7117ae06a` |
| Fetched `docs/learn-contract-draft` | `78c1d6331863efe176dd0c704229636416f82111` | `8da748ca3b5a974dbdea9276a06e76d7d26c027f` |
| Disposable combination with `origin/main` | `78c1d6331863efe176dd0c704229636416f82111` | `8da748ca3b5a974dbdea9276a06e76d7d26c027f` |
| Fetched planning `origin/planning/web4-refresh` | `d6baa3d7320d774c16155f0042c4d137ef398695` | `aeed0c9952d7d780163662ae0f39823f8961bcc2` |

Main is an ancestor of the proposal. `git merge-tree --write-tree` returned the exact head tree, so the detached combination used the same commit in a second worktree. Both worktrees ran the checks independently. The delta from `22505eb` touches eight files under `docs/harness/proposals/learn-v1/`. The working agreement, delivery board, shared boundaries, review procedure, product and architecture references, round handoff, prior review and R2 README informed the retest. The planning revision supplied context only. The report branch starts at the reference main. [R2 proposal](https://github.com/RenzoGT/cubecore/tree/78c1d6331863efe176dd0c704229636416f82111/docs/harness/proposals/learn-v1) · [Prior retest](https://github.com/RenzoGT/cubecore/blob/106c989b86fae92d568356fe5447285e0d83fef2/docs/harness/reviews/learn-contract-r1-retest.md) · [Fetched handoff](https://github.com/RenzoGT/cubecore/blob/d6baa3d7320d774c16155f0042c4d137ef398695/docs/harness/round-handoff.md)

## Verdict by finding

| Finding | Verdict | Reproduction and observed result |
| --- | --- | --- |
| **LEARN-R1 · Prepared drill** | P1 remains cleared | The independent cubie-model probe matched all eight forward and reverse boundaries for both variants. The left-hand handoff carried a single initial `U` and `LAST_LAYER_ORIENTED`, while the right hand reached `EXACT_SOLVED`. `U2` counted once. Redelivery reused the same drill, equal durations had distinct presentation IDs and the ordinary Timer intent carried only contract, kind and event. |
| **LEARN-R2 · Online authority and private origin** | P1 cleared | Defer a valid lesson and post response and switch to `LOCAL_ONLY` with the original member, generation and valid offline grant. At `22505eb` the model started a drill, let the Timer accept it and returned the private post link. At `78c1d63`, a delayed start returned `OFFLINE` with a null intent and a delayed return returned `OFFLINE` with no lesson, variant, post state or destination. Tried catalog, post and path, with each relevant read as the last response, plus late auth and transport failures. Online retry returned the intended destination. A first acceptance while local-only was refused with no stored drill and succeeded on redelivery online. Once accepted, a repetition with a save already in flight completed on the local grant even after withdrawal. A repeated intent and history stayed scoped to the owner. A changed member or expired grant discarded late replies. |
| **LEARN-R3 · Localized publication** | P1 remains cleared | Ran both locales through graphql-js with the composed SDL. Geometry and variant starts agreed while labels and instructions localized. Blank text, a missing nullable leaf, an unknown diagram kind and adjusted facelets that differ from the moves all failed publication. |
| **LEARN-R4 · Published identity** | P2 cleared, original storage checks preserved | At `22505eb` calling `createPath` with an existing published UUID and a different slug hid the old path and let a new revision 1 replace it. At R2, attempts to reuse the ID, slug or position raised `IDENTITY_TAKEN`. The entire state, existing revision, A's position and exact receipt replay remained identical. PostgreSQL also refused duplicates in concurrent connections and preserved the published path and completed step. |
| **LEARN-R4 · SQL resolution and permissions** | P2 cleared | The prior DDL's lock had an ambient `search_path`. The proposal's before/after SQL tests reproduced the old incorrect relation selection and verified stable resolution with the revised SQL. The independent probe installed under a non-superuser owner in a separate schema. The function body resolved the schema-qualified lesson relation, and the stored path was `pg_catalog, pg_temp`. The invoker functions pinned the installation schema in their search path. From the API role, the qualified lock call still returned revision 1 with a different caller search path. The publisher and unrelated role could not execute it. The API could not edit the catalog, the publisher could not read marks, and neither service role could create objects in the catalog schema. |
| **LEARN-R5 · Inputs and path revision** | P2 remains cleared | An omitted GUIDE variant and explicit null replayed the same receipt. The same held for mark clearing. A removed step retained its historical completion and stopped counting until republished. PATH used the new current revision and reset the variant and position. POST kept its authorized pin. A new path position against an older pin was refused after withdrawal of the current revision. |
| **LEARN-R6 · Slug and UUID** | P2 remains cleared at contract level | The slug resolved only as a slug input, and the post adapter used UUID plus revision. Alternate notation lookup by fresh and paused members preserved all Learn maps, including progress, receipts and the saved position. The published cutover rule remains in place. Applying it to BE4 and auditing any retained database belong to implementation. |
| **Windows SQL harness** | P2 cleared | With direct native `psql` against the same PostgreSQL server, `22505eb` failed the multiline comparisons in its pointer and member-cascade tests on CRLF. At R2 both tests and the full suite passed. The revised harness preserved a lone carriage return in data and decoded the expected SQLSTATE from stderr. |

## PostgreSQL evidence

PostgreSQL and native Windows `psql` were both 17.12, x86-64. A fresh temporary cluster listened on loopback. The suite applied the five existing migration Up sections and the proposal SQL to generated databases using synthetic fixtures. Separate PostgreSQL backends exercised both orderings of withdrawal against position, completion and mark writes. They also exercised concurrent publishers, duplicate path creation, replay and stale revision conflicts, and receipt contention across paths. The test watcher observed the constituent waits through `pg_blocking_pids`.

The independent probe used three distinct API, publisher and observer connections in each worktree. At the exact head the PIDs were `39896 / 24516 / 18876`, and in the combination they were `39012 / 5824 / 3496`. The watcher observed the publisher wait behind the mark transaction, after which the mark committed and survived withdrawal. Reversing lock order for a done claim returned a null revision after publication of the withdrawal, and rollback removed the tentative progress row. Attempts to retarget a completed step were refused under publisher and owner roles. Deleting the member removed private rows and preserved the catalog.

The separate-schema probe supplied `USAGE` when provisioning its service roles. The grant script covers table, column and function privileges. For a custom schema, BE5 provisioning needs schema `USAGE` for both service roles and `CREATE` restricted to the owner. The probe verified those permissions and the function binding with distinct roles.

## Commands and results

Windows, Node `24.13.0`, pnpm `9.11.0` and graphql-js `16.11.0` from the pinned workspace installation. `LEARN_PSQL` pointed directly at the native executable and used `-h 127.0.0.1 -p <port> -U postgres`. The installed client libraries were on `PATH`. The independent scripts lived in a disposable directory.

| Command | Observed result |
| --- | --- |
| `git fetch origin`, `git ls-remote origin` and `git merge-tree --write-tree origin/main 78c1d63` | Exit 0. Confirmed the three upstream revisions, the report ref was absent before publication, and the combined tree matched the head. |
| `git diff --check 22505eb 78c1d63` | Exit 0. The delta stays within the proposal directory. |
| `node --test docs/harness/proposals/learn-v1/*.test.mjs` at `22505eb`, direct native `psql` | Exit 1. 56 passed, 2 CRLF failures, 0 skipped. |
| Same command at `78c1d63` and in the combination, direct native `psql` | Exit 0 on each. 74 passed, 0 failed, 0 skipped. All PostgreSQL and previous-revision cases ran. |
| `node --test <scratch>/contract-r2-probe.test.mjs` | Exit 0 on each. Six independent cases reproduced the old model behavior and checked delayed replies, handoff, offline completion and immutable path creation. |
| `node --test --test-name-pattern='^(R1 whole|R3 composed|R4/R5 step|R6 canonical)' <previous-scratch>/model-probe.test.mjs` | Exit 0 on each. All four selected prior independent regression cases passed, with 0 skips reported. |
| `node <scratch>/sql-r2-probe.mjs` | Exit 0 on each with native `psql`. Independent custom-schema role, relation and lock checks passed. |
| `pnpm check:specs` and `pnpm test:harness` | Exit 0 on head, combination and report. Four harness tests passed on each. |
| `git diff --cached --check` | Exit 0 on the staged report. |

## Limits, handoff and rollback

The approval covers the proposal, the reference model, the composed GraphQL SDL and disposable PostgreSQL behavior. Go migrations and bindings, integrated BE2 and BE4 authorization, browser and IndexedDB behavior, the real Timer, WEB5, physical offline transitions and devices remain unverified. Model connection changes were simulated through the session gate. The PostgreSQL lock contention and role privileges were observed on the native server.

No blocking finding remains in the reviewed contract. The next gate is BE5 implementation and independent integration testing with the final roles, migration and real application transactions. The approved revision defines the contract for WEB5, whose acceptance remains separate.

The report can be rolled back with an ordinary revert of its one documentation commit. Reverting the proposal change would restore the earlier blocked `22505eb` contract. The test databases and roles were removed and the temporary cluster was stopped. The retest changed no application schema or runtime state.
