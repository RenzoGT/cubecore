# Herdr worker tabs review

[Board](../README.md) · [Review procedure](../review.md) · [PR #73](https://github.com/RenzoGT/cubecore/pull/73)

## Verdict

**Changes requested at `0b04cde6d3487c484b37e2bd03b4157581891f5d`, for one P2.** A worker that reports `error` is titled "Conectando" (connecting). No P1. Launching, background placement, terminal addressing, deduplication and failure isolation passed. The tabs are usable under supervision if the coordinator takes worker state from `cc status` or `hc get`, not from tab titles.

This verdict covers only the worker tabs and status output added since `a3e0cb9`. It does not approve #73. The [earlier review at `67dc3df`](https://github.com/RenzoGT/cubecore/blob/67dc3df/docs/harness/reviews/herdr-control-review.md) still applies to everything else.

| Item | Value |
| --- | --- |
| Reviewer | Claude Opus 5.6, fresh session and worktree |
| Base | `f8316be6cbeb3c932c2150735a961a1407b70810`, equal to remote main |
| Target | `chore/herdr-control`, remote head equal to the reviewed SHA |
| Combination | Disposable merge of base and head, no conflicts. Tree `5a81c52d8dc0261b747a1aa6b4061c6a748c65e7` |
| Environment | Windows 10, Node 24.13.0, hc 0.1.23 for static help and schema only |

## Results

Head and combined trees gave the same results, except that view closure was probed on the head only.

| Area | Observed with mocks | Result |
| --- | --- | --- |
| Background tab | Requests one tab with `focus: false` in the manager's space. Falls back to the active local space for the checkout. Remote spaces and settled or different manager tabs are ignored | Pass |
| Correct terminal | The view attaches to the address in the receipt. It stops updating if that address reports another name. The receipt holds the address before the first window call | Pass |
| Deduplication | An existing title or attached terminal prevents a second tab, including after a manual rename. `t55` does not match `t5`. Closed tabs and remote terminals with the same address do not match | Pass |
| Working, blocked, done, idle | Distinct titles in every transition tried. Refresh asks for 5 s, or 20 s when done or idle | Pass |
| Error | Title returns to "Conectando" | Fail, F1 |
| `cc status` | Prints working, blocked, done, error and idle from the schema's status object, and also accepts a string. Without a status it prints `live`. This fixes F2 of the earlier review | Pass |
| Window failures at launch | Timeout, invalid JSON, missing tab ID and no local space each exit 0 with a warning and the address. One worker is launched, and a repeated `run` is refused | Pass |
| Attachment errors | A missing executable prints "Cannot attach to t5" and exits nonzero. Exit code 7 is preserved | Pass with F3 |
| Failures during refresh | Failed status reads and renames that were not applied are retried without ending the attachment | Pass with F2 |
| Shutdown | Refresh stops when the attachment closes. Killing the view also ended its attach process. The view never calls `hc kill`, `rm` or `send` | Pass |

## Findings

### P2

**F1. A failed worker looks like it is connecting.** The hc 0.1.23 schema lists five states: "idle, working, done, blocked or error". `caption` in [worker-view.mjs](https://github.com/RenzoGT/cubecore/blob/0b04cde6d3487c484b37e2bd03b4157581891f5d/tools/herdr/worker-view.mjs#L7) maps the first four and sends anything else to "Conectando". With the states `working` then `error`, the title changed from "Trabalhando" back to "Conectando" and stayed there. The owner sees a harmless startup label on the worker that most needs attention. Add a distinct error title. Give an unknown or missing status a neutral label once the view has connected.

### P3

- **F2. A title can freeze permanently.** If a rename is applied but its reply is lost or is not JSON, the view keeps the old title in memory. At the next state change it finds a different name, treats it as a manual rename and stops. One empty window list has the same effect once the tab ID is known. In all three probes the title stayed "Trabalhando" after the worker became blocked. Compare the tab with both the previous and the requested title, and retry when the tab is absent from one listing. The real reply format of `tab.rename` was not checked. If it is not JSON, every view would freeze after its first rename.
- **F3. The last title survives the attachment.** When the attachment ended while the worker was working, the title stayed "Trabalhando". The launcher also counts a created tab as a confirmed view, so it stays silent if the attachment then fails. Set a detached title on close where possible, or document that a title is valid only while its view is attached.
- **F4. The view process has no test.** The suite covers `caption`, `showWorker` and the launch path, but never runs `attach`. Its status fixture is a string, while the schema defines an object. Cover the refresh, rename, error and close paths, and use the schema's shape.

## Evidence

| Check | Head | Combined |
| --- | --- | --- |
| `node --test tools/herdr/cc.test.mjs` | 6 of 6 | 6 of 6 |
| Specification check | Exit 0, 122 files and 43 IDs | Same |
| Harness tests | 4 of 4 | 4 of 4 |
| Tab selection and deduplication, 17 cases | Completed | Same output |
| Launcher failure modes, 6 cases | Completed | Same results |
| View process, 14 scenarios | Completed, F1 to F3 above | Same titles and exit codes |

The first specification run failed on both trees because the sparse filter had excluded PNG files. It passed after they were restored.

The probes ran the unmodified `cc.mjs` and `worker-view.mjs`. They are not committed because this assignment owns one file. To reproduce the view cases, preload a module that replaces `spawn` and `execFileSync`, shortens timers and keeps one tab in memory. Then run `worker-view.mjs hc app t5 cc-dev LABEL`.

| Finding | Mocked sequence | Final title |
| --- | --- | --- |
| F1 | `working`, then `error` | Conectando |
| F2 | `working`, then `blocked`, with the first rename applied but its reply lost | Trabalhando |
| F2 | Same states, with one empty `ls` after the first rename | Trabalhando |
| F3 | `working`, then the attachment exits 0 | Trabalhando |

## Limits

- The real Herdr window was not used. Actual focus preservation, tab rendering, accented titles, the `tab.rename` reply and what happens to a tab after its process exits are unverified.
- No agent was launched or attached to, and no desktop setting was changed. View closure was tested by killing the process, not by closing a real tab.
- Timers ran 50 times faster. The requested delays were checked, not real elapsed time.
- macOS and Linux were not tested. GitHub CI and PR text were not checked.
- The commit also changes queue entry 14 and records wave 4 evidence. Those edits are outside this review. Other findings from the earlier review were not retested.

## Rollback

Revert `0b04cde` through the PR branch. That also reverts its queue and wave 4 record changes, so keep those if they are still needed. To remove only the tabs, drop the `showWorker` import and call in `cc.mjs`, `worker-view.mjs` and their tests, and keep the `cc status` fix. Workers, receipts, branches and worktrees do not depend on the view. Open views keep running until closed, and closing one should leave its worker alive.

## Author follow-up

Return to the author on `chore/herdr-control`.

1. Fix F1 and add a test for `error` and for a missing status.
2. Fix F2 in the same round if practical. Confirm the real `tab.rename` reply and record the tested app version.
3. Add `attach` coverage for F4. Fix F3 or document it.
4. Submit a new SHA for a fresh review. The open findings from the earlier review still need their own resolution before #73 can merge.
