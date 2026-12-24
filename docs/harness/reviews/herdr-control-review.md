# Herdr control review

[Board](../README.md) · [Review procedure](../review.md) · [PR #73](https://github.com/RenzoGT/cubecore/pull/73)

## Verdict

**Changes requested at `2d5b43cb1b0d2be43454cdde2d7fbe19b1ffae3b`.** No P1. Provider routing, model and effort arguments, isolation and duplicate prevention passed. Reservation recovery did not meet the assignment, and the quota fallback accepts a review that already finished. Five P2 findings should be fixed before merge.

The same SHA remains usable under supervision if the coordinator reads worker status from `hc`, not from `cc status`, and follows the interim steps below. This verdict covers coordination infrastructure only. It approves no queued product work.

| Item | Value |
| --- | --- |
| Reviewer and author | Claude Opus 5.6 reviewing Codex-authored work, fresh session and worktree |
| Base | `f0aca83259307758ca22a7bf52a93de529a10227`, equal to remote main and to the merge base |
| Target | `chore/herdr-control`, remote branch and PR head both at the reviewed SHA |
| Combination | Disposable merge with the base, no conflicts. Tree `356976390ff6ef3e47d43cb6b47737bc55b04465`, identical to the head tree |
| Environment | Windows 10, Node 24.13.0, Git 2.42.0, hc 0.1.23, codex-cli 0.180.0, Claude Code 2.1.358 |

## Results

| Area | Observed | Result |
| --- | --- | --- |
| Model and effort | Manager gets `gpt-6.3-astra`, Codex workers `gpt-6.2-sol`, Claude workers `claude-opus-5-6`, all high. Labels and receipts match the arguments. A Claude manager is refused | Pass |
| Provider routing | Each author goes to the opposite provider. When Codex substitutes for a Claude implementer, the review routes to Claude from the recorded provider | Pass |
| Queue authorship | All eight queued review pins equal the remote branch and PR head. Commit trailers agree with the Claude entries. The Codex entries carry no trailer, so they are consistent but not proved | Pass |
| Parent addressing | The prompt names the terminal that ran the launcher. This review's own terminal has parent `t12`, which is `cc-manager` | Pass with F8 |
| Review dispatch | Dirty checkout, unpushed commit, missing receipt and review of a review are refused. The prompt carries the exact remote SHA | Pass with F7, F10, F11 |
| Fallback | Refused without the flag, for an implementation, for a live reviewer, for a Codex reviewer and on missing login. Old work is preserved | Fail, F5 |
| Pin verification | Moved main and moved review source are refused after fetch | Pass with F1, F6 |
| Reservation | A competing receipt written after the duplicate checks causes EEXIST. No branch or terminal is created and the winner's receipt is intact | Pass |
| Reservation recovery | See F3 and F4 | Fail |
| Isolation | Each worker gets its own branch and worktree from the pinned base. The control checkout keeps its branch. `.worktrees/` is ignored only through this machine's `info/exclude` | Pass |
| Duplicate prevention | Refused for an active worktree, existing receipt, existing local branch and a branch pushed by another machine | Pass |

## Findings

### P2

**F1. A queue merged to main can never dispatch.** `verifyPins` requires remote main to equal `queue.base`, but a commit cannot contain its own SHA. Merging #73 moves main, after which every `run`, `review` and `fallback` exits 1 with "Main moved". Committing and merging a new pin moves main again and fails the same way. Both steps were reproduced. It fails closed, but the only working state is an uncommitted or unmerged queue, which the runbook does not say. The current dispatch checkout already runs with an uncommitted queue entry. Keep the active pin outside main, or accept a base that is an ancestor when the only later changes are coordination files.

**F2. `cc status` hides blocked and finished workers.** [cc.mjs line 259](https://github.com/RenzoGT/cubecore/blob/2d5b43cb1b0d2be43454cdde2d7fbe19b1ffae3b/tools/herdr/cc.mjs#L259) prints `t.state`. In hc 0.1.23 that field is `live` for every listed terminal, and activity is in `t.status`. A read-only listing showed `cc-01a` and `cc-02` with `state=live status=done`. A fake terminal with `status=blocked` printed `live`. The runbook relies on this command to separate finished, idle and blocked work. Print `t.status` and add both fields to the fixture.

**F3. A launch without a returned address cannot be recovered.** The receipt is reserved first and gains its address only after `hc run` returns. If hc times out after creating the terminal, the worker is live but the receipt has no address. `status` shows the terminal, yet `review` always exits 1 with "Need a recorded implementation", even after a clean push. A launch that fails outright leaves the receipt, branch and worktree, and the ID stays blocked. Preserving the reservation is right. What is missing is a reconcile command that adopts the one live terminal matching name, worktree and job label, plus exact written steps for the case with no terminal.

**F4. One damaged receipt disables all jobs.** Every control command parses every receipt before acting, and the address update rewrites the file in place. After truncating one receipt, `status` and an unrelated `run` both exit 1 with "Unexpected end of JSON input" and no filename. Write updates to a temporary file and rename it. Report an unreadable receipt by name, block only that ID and keep `status` working.

**F5. Fallback can replace a completed Claude review.** After a synthetic Claude reviewer committed and pushed a rejection and its terminal closed, `fallback dev-review --claude-quota` exited 0 and started a Codex reviewer. This permits a second opinion under the quota exception. The receipt stores `quota: true` but no reason, although the runbook requires one. Refuse when the review branch is ahead of its base unless the operator explicitly acknowledges the partial report, and require a recorded reason for every quota substitution.

### P3

- **F6. Deleted sources still pass.** The fetch does not prune. After the source branch was deleted remotely, a review of its old pin still dispatched from the cached ref. Query the remote ref directly or prune the relevant ref. `plan` does not fetch either, so its output can show a pin that has moved. Label it as cached.
- **F7. Long IDs fail late.** IDs allow 19 characters, but `-review` and `-fresh` are validated against the same limit. A 13-character implementation ran and was then refused review with "Invalid task ID". Reserve room for the suffixes when validating the queue.
- **F8. The parent address is fixed at launch.** It is the caller, not necessarily `cc-manager`, and becomes stale if the manager is replaced. Outside Herdr the prompt has no address. `hc send` accepts names, so prefer `cc-manager` and keep the address as a hint.
- **F9. Windows path case.** `start` compares paths exactly. The same checkout with a lower-case drive letter was rejected as "Another checkout owns cc-manager". Use the normalization already present in `focus`.
- **F10. Removing a finished job blocks its review.** The runbook permits moving finished tasks out of the queue, but `review` then reports "Unknown job" despite a valid receipt. Read the job from the receipt or state the required order.
- **F11. Review starts while the author is working.** The launcher does not check author activity. The runbook assigns this check to the coordinator, but F2 makes it easy to miss. Warn or refuse on `working` and `blocked`.
- **F12. No CI coverage.** Neither `pnpm test:harness` nor the workflow runs `tools/herdr/cc.test.mjs`. The suite does not cover F1 to F5.
- **F13. Fixed planning filename and deprecated option.** Dispatch requires `parallel-after-r5.md`, so a later packet needs a code change. Codex 0.180.0 help marks `--config` as deprecated. Record a tested CLI version or move to the supported setting when it changes.

## Evidence

| Check | Head | Combined |
| --- | --- | --- |
| `node --test tools/herdr/cc.test.mjs` | 5 of 5 | 5 of 5 |
| `pnpm check:specs` | Exit 0, 122 files and 43 IDs | Same |
| `pnpm test:harness` | 4 of 4 | 4 of 4 |
| Independent launcher probes, 13 groups | Completed, findings above | Same output after normalizing SHAs and temporary paths |

The probes ran the unmodified `cc.mjs` and `lib.mjs` in throwaway repositories with a local bare remote. A stub replaced hc, Codex, Claude and the Herdr app, and aborted on any executable except Git. The probes are not committed because this assignment owns one file. To reproduce, extend the existing fixture as follows.

| Finding | Reproduction | Observed |
| --- | --- | --- |
| F1 | Commit the queue and push main, then `run dev`. Repin, commit, push and repeat | Exit 1 both times |
| F2 | Give the fake terminal `state: "live", status: "blocked"`, then `status` | Prints `live` |
| F3 | Register the terminal but return a timeout from `hc run`. Commit and push, then `review dev` | One live terminal, no address, exit 1 |
| F4 | Empty `dev.json`, then `status` and `run other` | Exit 1 for both |
| F5 | Push a report from the review worktree, remove its terminal, then run fallback | Exit 0, Codex launched, no reason stored |
| F6 | Delete the remote source branch, then run a review pinned to it | Exit 0 |

The bundled Codex catalog lists both configured models with high effort. Claude Code help accepts `--effort high`. The Windows wrapper returned exit 1 for an invalid login target and exit 0 for a passthrough to a fake.

## Limits

- No agent was launched and no setting or existing session was changed. Live inspection was limited to terminal metadata, launch receipts and Git state. No screens were read.
- Actual model selection and effort inside provider sessions were not verified. The live manager has no model or effort label, so its profile is unrecorded.
- Setup, browser login, trust prompts and the real Herdr window were not exercised. Neither were macOS and Linux.
- Real quota exhaustion was not tested. The launcher trusts the operator's flag.
- GitHub CLI is unavailable here. PR text, comments and CI status were not checked.

## Rollback

The change adds files and two documentation pointers. It touches no product code, dependency or CI workflow. Revert it through a PR. A revert leaves local receipts under `cubecore-herdr` in the common Git directory, worker branches, worktrees and live terminals. Preserve them until each delivery is reconciled.

## Author follow-up

Return to the Codex author on `chore/herdr-control`.

1. Fix F1 to F5 and add a regression test for each.
2. Fix F6, F7 and F9 in the same round if practical. Record a decision for the remaining P3 items.
3. Run the launcher suite in CI or `pnpm test:harness`.
4. Submit a new SHA for a fresh Claude review under a new ID. This verdict does not carry over.

Until then, use `hc ls --table` or `hc get` for worker status, back up a receipt before repairing it by hand, check the review branch for a report before any fallback, and keep the active queue pin in the dispatch checkout.
