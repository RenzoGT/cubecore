# TRAINING-V2-IMPORT evidence

Worker proposal on `docs/training-v2-import` from `4f7badc5f7899cabd579d061497d0e0866c7539a`. Windows PowerShell, Node 24.13.0 and pnpm 9.11.0. The [contract](README.md) lists adoption gates, open decisions and rollback.

| Acceptance | Synthetic observation |
| --- | --- |
| TIMER-08 | Cancel and unresolved event mapping produced no writes. Five rows survived the first confirmation, including two equal rows. A fresh exact-file review produced no new command after remapping. Negative inputs report the row or refuse the whole file. |
| TIMER-08 and preview retest | The changed penalty is flagged without suppressing the separately dated same-time solve. A CSV clock interpreted under the wrong mapping triggered `TIMEZONE_CONFLICT` against the csTimer UTC start. Correcting the mapping yielded `SAME_SECOND`. A New York fold and gap were refused. Two explicit offsets preserved their distinct starts. |
| TIMER-05 | Reopening the synthetic journal offline preserved pending identity. Losing the peer reply and failing the local acknowledgement still converged to one five-row batch. A modified replay failed. |
| TIMER-06 | A capacity refusal or injected commit failure saved zero rows. The same ID succeeded after capacity recovered. An unsent rollback left no local or remote rows. |
| TIMER-07 | Switching owners retired staging. A peer commit immediately followed by a switch retained A's command without exposing rows to B. Reauthentication of A replayed the command. |
| Concurrency and rollback | A stale matching revision or competing exact-file import blocked the entire second batch. Undo tombstoned its own batch, replayed its receipt and blocked a delayed import. A late edit blocked the entire undo. |

The preview was reviewed via Git. The local execution environment stalled while opening the first file writes. A scoped command retry recovered access and tests ran in this worktree. All parser fixtures and test accounts are synthetic. No storage service, database, provider or port was needed. Real exports, physical devices, browser storage and quota, authenticated API sync, SQL concurrency, full workspace verification and deployment remain outside this evidence.

## Commands

| Command | Observed result |
| --- | --- |
| `node --test docs/harness/proposals/training-v2-import/contract.test.mjs docs/harness/training-v1/contract.test.mjs` | Exit 0. 15 import tests and 4 v1 tests passed. |
| `pnpm check:specs` | Exit 0. Checked 128 files and 43 acceptance IDs. |
| `pnpm test:harness` | Exit 0. Eight tests passed. Node emitted the module-type warning for the existing UI motion module. |
| `git diff --check` and `git diff --cached --check` | Exit 0. The staged paths were confined to this proposal. |

C: had 9.19 GiB free at start and 8.48 GiB after validation. No disposable test outputs were created in the worktree.

## R1 at the reviewed base

R1 starts at `7c155a4a76ad21f99a60a8f4f10bbd7d33c210ad` and addresses the [independent findings](https://github.com/RenzoGT/cubecore/blob/406647e/docs/harness/reviews/herdr-20-review.md). The model and data remain synthetic and in memory.

| Review finding | R1 observation |
| --- | --- |
| Final vs. uncertain | A retired version rejects a new command with an operation-bound final refusal. Local rollback, reopen and fresh import recover. Receipts still replay after retirement. A transport failure carrying an identical-looking code keeps the journal until receipt reconciliation. |
| Untimed DNFs | The dated and undated cross-export fixtures require separate choices. Unix-second and matching-scramble candidates remain distinct from a timed DNF. The shifted-zone case and its missing-scramble limit are both covered. |
| Late changes | UPDATE and DELETE send revision-checked commands and replay receipts. Pending creation blocks edits. A stale deletion rolls back, a confirmed deletion reserves its source key, and undo rejects an edited or deleted target. A stale acknowledgement leaves the next command queued. |
| Batch, provenance and undo disclosure | Preflight reports command bytes before the candidate screen. An oversized re-export with 80 rows is blocked by candidate bytes. Explicit exclusions retain row markers. A later skip is disclosed before undo, stale disclosure requires renewed review, and reopening the later file can recover the skipped row. Conflicting structural profiles for the same bytes are refused before and after undo. |
| Mixed queues | Existing v1 operation bytes, cursor and regular history survive a lost import reply and owner switch. A fixture v1 acknowledgement during import replay removes only its v1 entry. Import undo leaves v1 Ao5 at 10,000 ms. |

The first R1 contract run passed 23 of 25 cases. The timezone fixture needed a deliberate choice for its newly matched untimed DNF. The oversized-command test needed more explicit exclusions to fit the measured envelope. The corrected run also adds the same-generation late-acknowledgement case.

| R1 command | Observed result |
| --- | --- |
| `node --test docs/harness/proposals/training-v2-import/contract.test.mjs docs/harness/training-v1/contract.test.mjs` | Exit 0. 26 proposal and 4 v1 tests passed. |
| `pnpm check:specs` | Exit 0. 130 files and 43 acceptance IDs. |
| `pnpm test:harness` | Exit 0. Eight tests passed with the existing module-type warning. |
| `git diff --check` and `git diff --cached --check` | Exit 0. Git emitted working-copy line ending conversion notices. |

C: had 6.94 GiB free at the start of R1 and 8.44 GiB after validation. No disposable outputs were created. Persistent storage, authorized real exports, device and browser behavior, and production API and SQL integration remain adoption gates.
