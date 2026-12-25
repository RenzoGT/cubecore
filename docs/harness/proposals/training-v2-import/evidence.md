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
