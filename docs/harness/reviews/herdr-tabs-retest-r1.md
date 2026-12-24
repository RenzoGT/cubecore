# Herdr worker tabs retest R1

[Board](../README.md) · [Review procedure](../review.md) · [PR #73](https://github.com/RenzoGT/cubecore/pull/73) · [First review at 84d4a30](https://github.com/RenzoGT/cubecore/blob/84d4a30/docs/harness/reviews/herdr-tabs-review.md)

## Verdict

**F1 to F4 accepted at `cdc05ab4f0d3e107c13793e18ea521bb81e1845c`.** The P2 is fixed. No P1 or P2 was found in the retested behavior. Four P3 items remain, none blocking this scope.

This verdict covers only the four findings raised at `0b04cde6d3487c484b37e2bd03b4157581891f5d`. It does not approve #73, and the other open findings against that PR still apply.

| Finding | Verdict at `cdc05ab` | Observed |
| --- | --- | --- |
| F1, P2. A failed worker looks like it is connecting | Fixed | `error` shows "🔴 Erro", including as the first state. A missing, null or unrecognized state shows "Estado desconhecido". Recovery from `error` to `working` updates the title |
| F2, P3. A title can freeze permanently | Fixed for every reported case | The title recovers after a lost reply, a non-JSON reply, a rename that was not applied, and an empty or failed listing. Manual renames are still respected. R1 below is a rarer ordering |
| F3, P3. The last title survives the attachment | Fixed where possible, limit documented | Closing sets "Desconectado" and preserves the exit code. If the window call fails at that moment, the old title stays, as `herdr.md` now says |
| F4, P3. The view process has no test | Accepted with gaps | A new test runs `attach` with the schema's status object and covers states, a lost reply, a missing listing and close. R2 below lists what it misses |

## Revisions

| Item | Value |
| --- | --- |
| Reviewer | Claude Opus 5.6, separate session and worktree |
| Base | `f8316be6cbeb3c932c2150735a961a1407b70810`, equal to remote main |
| Target | `chore/herdr-control`, remote head equal to the reviewed SHA |
| Change since `0b04cde` | `worker-view.mjs`, `cc.test.mjs` and `docs/harness/herdr.md` only |
| Combination | Merges without conflicts. Tree `3d78f95ba1f631b321166cb99c812f0e8969d137` |
| `tools/herdr` tree | `4ff503f1be64840ea6eb652edb4e7b833393ef2a` on both head and combination |
| Environment | Windows 10, Node 24.13.0, hc 0.1.23 for static help and schema only |

## Remaining findings

All are P3.

- **R1. A very late rename can still freeze the title.** The view recognizes only its last known title and its latest request. If a timed-out rename to "Trabalhando" lands after a later rename to "Bloqueado", neither matches. The view then treats its own title as a manual rename, and later `error` and detached updates are skipped. This needs a rename applied out of order after a 5 s timeout, and it was only produced with mocks. Recognizing any title the view itself requested would close it.
- **R2. The new test misses some regressions, including one form of F2.** Its fake timer keeps the old callback after it fires. A view that stops scheduling after a missing listing therefore still passes, although the process probe shows that version freezing. Clear the callback before each tick and assert that a new one was scheduled. Manual renames, address reuse, spawn errors, window failure on close, exit codes and the idle delay are also unprotected. The probes found the current code correct in each of those cases.
- **R3. A title can be stale while still attached.** If `hc get` keeps failing, the last state stays visible with no sign that it is old. The same happens if the address starts reporting another worker name, because refresh stops. Consider "Estado desconhecido" after several failed reads.
- **R4. Detaching replaces an error.** When a failed worker's attachment ends, "🔴 Erro" becomes "Desconectado". This matches the documented rule, but the tab no longer shows that the worker failed. Check `cc status` or `hc get` before treating a detached tab as harmless.

## Evidence

| Check | Result |
| --- | --- |
| `node --test tools/herdr/cc.test.mjs` | 7 of 7 on head and on combination |
| View process, 33 mocked scenarios | Head and combination gave identical output. `0b04cde` reproduced F1, F2 and F3 |
| Three further scenarios, `0b04cde` and head | Late rename (R1), missing executable, and error followed by a closed tab |
| Missing executables without mocks, head | Prints "Cannot attach to t5" and exits nonzero |
| 13 deliberate regressions against the two view tests | 5 detected, 8 not detected. One of the 8, parsing the rename reply, still recovers on the next refresh. The other 7 are the gaps in R2 |
| `pnpm check:specs`, this worktree | Exit 0, including this report |
| `pnpm test:harness`, this worktree | 4 of 4 |

Selected title sequences, all starting at "Conectando":

| Mocked sequence | `0b04cde` | `cdc05ab` |
| --- | --- | --- |
| `working`, `error`, close | Trabalhando, Conectando | Trabalhando, 🔴 Erro, Desconectado |
| `working`, missing status, close | Trabalhando, Conectando | Trabalhando, Estado desconhecido, Desconectado |
| `working` with its reply lost, `blocked`, close | Trabalhando | Trabalhando, 🟠 Bloqueado, Desconectado |
| `working`, `blocked` with one empty listing, `blocked`, close | Trabalhando | Trabalhando, 🟠 Bloqueado, Desconectado |
| `working`, manual rename, `error`, `done`, close | Manual title kept | Manual title kept |
| `working`, close with exit 7 | Trabalhando, exit 7 | Trabalhando, Desconectado, exit 7 |
| `working`, close while the listing fails | Trabalhando | Trabalhando |

The probes ran the unmodified `worker-view.mjs` as a process, with a preloaded module replacing `spawn`, `execFileSync` and timer delays. They are not committed because this assignment owns one file. In the first pass, the mocked missing-executable case reported exit 0 because of a probe error. The corrected mock and the run without mocks both exited nonzero. Five regressions were also rerun after a line-ending mismatch had prevented them from being applied.

## Limits

- No Herdr window, live agent or setting was used. Real rename timing, rendering, and whether a closing tab leaves time for the detached title are unverified. The observations of the real app in `herdr.md` are the author's.
- The view no longer reads the `tab.rename` reply, so its format does not affect these results. The real reply was not observed.
- Timers were shortened. Requested delays were checked, not elapsed time.
- Only `tools/herdr` was exported for head and combination. The specification and harness checks ran on the base plus this report, not on those trees.
- macOS, Linux, GitHub CI and the rest of #73 were not checked. Views opened before this change keep their old behavior.

## Rollback

Revert `cdc05ab` through the PR branch. It touches only the three files listed above and leaves the tabs working as at `0b04cde`, with F1 to F4 open again. Workers, receipts, branches and worktrees do not depend on it. Restart open views to change their behavior.

## Author follow-up

1. No correction is required to close F1 to F4.
2. In the next change to this file, fix the fake timer in R2 first, then add the manual rename, address reuse and close failure cases.
3. Fix R1 with a test for a late rename. Decide whether R3 and R4 need a visible title or only documentation.
4. A new SHA needs a new check of the delta. Resolve the other open #73 findings separately before merge.
