# G2-PRACTICE-CONTRACT · Independent review

**Accept `2d1632c14cef61ad83aed25c541fb5815b0dd069` as an offline rehearsal, with one documentation correction before it guides WEB5-C.** The model runs, agrees with learn-v1 and training-v1, and stays inside its scope. This does not accept the connected G2, #103 or any product integration.

| Item | Value |
| --- | --- |
| Target | [`docs/g2-practice-plan`](https://github.com/RenzoGT/cubecore/tree/2d1632c14cef61ad83aed25c541fb5815b0dd069/docs/harness/proposals/g2-practice) at `2d1632c14cef61ad83aed25c541fb5815b0dd069`, one commit, three new files |
| Base | `4b7dd11523fae4022bb8f90d1ae1d928985c1968`, still the remote `main` at the end of this review |
| Combination | The target's parent is the base. A `--no-ff` merge in a disposable clone gives tree `b436ff53f3fe5314be2e24291350c111f0b7dcb4`, the same as the head |
| Packet | [parallel-after-r5](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), its board and handoff. Planning was not merged |
| Held #103 | `f97be6f207107db0052226f1c2d8d61c2a703106`, read through git only |
| Environment | Windows, Node 24.13.0, pnpm 9.11.0. No install, build, port, database or service |

## Verdict

| Scope | Verdict at `2d1632c` |
| --- | --- |
| Offline rehearsal of Post → Sune → Timer → return | Accepted |
| Combination with `4b7dd11` | Accepted, identical tree |
| README as input for WEB5-C | Accepted after finding 1 is corrected |
| Connected G2, browsers and phones | Not assessed. The target does not claim them |

## Findings

No P0 or P1. The target was not edited.

1. **P2 · The summary of #103 leaves out its open P1.** The README lists 32 passing scenarios, excluded transition races, an unstable title and untested devices. The report at `f97be6f` also says "P1, the first presentation during a sign-out: open", with no independent sample. It asks the coordinator to confirm that Learn refuses browsers without the cover, a change from main. WEB5-C depends on that boundary, so a reader of this handoff could take it as closer to ready than it is.
2. **P3 · Five rules of the rehearsal can break without a failing test.** I broke 40 rules one at a time. The rehearsal tests caught 34. Of the six that survived, learn-v1's own suite catches one: a new revision that keeps the variant key. No test I ran catches the other five:
   - sharing a deleted attempt
   - sharing media that is not a video
   - reading a post while offline
   - reading a post with another ID
   - a withdrawn lesson that stays referenced on its post
3. **P3 · Offline answers have the wrong meaning.** While offline, the synthetic post read decodes as `GONE`, the answer for a revoked post, and the lesson read decodes as `AUTH`, a lost session. A real network failure is neither. The session check runs first and hides this today. It would mislead anyone who reuses these readers in WEB5-C.
4. **P3 · Return to a path is not rehearsed, and the README does not say so.** The contract table says that path entry resolves current content, but the rig has no path reader. A start from a path works. Its return treats the missing reader as a failed read and keeps whatever step it was given. The learn-v1 tests cover the real rule.

## Author criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| Runnable offline journey | Pass | The CLI completed both hands and returned to the post, exit 0 |
| Reviewed Sune through seven moves, `U2` as one step | Pass | Eight boundaries of 54 facelets match the reviewed fixture. Back and restart work |
| Both hands, adjustment, orientation, grip | Pass | The left hand needs its `U` exactly once. A second left-hand repetition without solving the cube again starts from the wrong pattern, as the README warns |
| Local result and authorized return | Pass | Same variant and move. Lesson and post are read again, separately |
| Sharing, playback and comments | Pass as preconditions | One in-memory step stands for preview and publication. Findings 2 and 3 apply |
| Revoked or missing post, withdrawn lesson | Pass | Both post cases give the same answer. The server code also hides a withdrawn lesson from its post and keeps an older open revision readable |
| Lost connectivity and account change | Pass | Late save, history and return are dropped for another member. See the added probes |
| No full solve, sync or implicit completion | Pass within the model | Deliberate leaks into the queue, attempts, marks and drill row were all caught. No product code is exercised |
| Generic by case, revision and variant | Pass | Anti-Sune uses the same code. So did a third case of mine, below |
| Checklist and open decisions | Pass | Covers desktop, phone and every G2 item in the [review gates](../review.md#review-gates), with mocked and real evidence kept apart |
| Scope | Pass | Only `docs/harness/proposals/g2-practice`. No application change, policy, account, download or service |

The README statements about the base are accurate. The Learn SDL accepts a revision while the web query omits it, the catalog practice control is disabled, and training-v1 has no drill record.

## Commands and results

| Check | Head | Combination |
| --- | --- | --- |
| `node docs/harness/proposals/g2-practice/rehearsal.mjs` | exit 0 | Not repeated, same tree |
| Rehearsal and training-v1 tests with `node --test` | 16 of 16 | 16 of 16 |
| `contract.test.mjs` and `regressions.test.mjs` in learn-v1 | 49 of 49 | Not repeated, same tree |
| `pnpm check:specs` | 124 files, 43 IDs | 124 files, 43 IDs |
| `pnpm test:harness` | 8 of 8 | 8 of 8 |
| `git diff --check` from the base | exit 0 | Not applicable |

The base alone gives 123 files, 43 IDs and 8 of 8.

**Added probes.** Disposable scripts, not committed. All behaved as the contracts say.

| Probe | Observed |
| --- | --- |
| Third case as data only: a PLL of 14 moves, plus a variant with an adjustment | Both variants reached their goal, saved and returned to the right move and post |
| Post revoked while the viewer is offline | Nothing shown offline. Online again, the lesson opens, the post link is gone and the drill remains |
| Locked device | No save, no history, Learn home |
| Account A to B and back to A | The old drill cannot save or return |
| Network error while the session still counts as online | Try again, post state unknown, no post link |
| Failed local write, then a retry | One row. The target does not rehearse this case |

**Failure on the way.** One learn-v1 file first failed in a reduced copy that lacked `packages/ui`. The unmodified code failed there in the same way. With that folder present it passed 49 of 49, and the broken revision rule gave 48 of 49.

## Limits

- Everything ran in Node with synthetic members, media, clock and storage. No browser, phone, WebGL, IndexedDB, Go service or PostgreSQL. LEARN-03 and LEARN-04 have no evidence here.
- Server behavior was compared by reading the code at the base, not by running it.
- The 40 broken rules were chosen by hand. They are a sample, not a coverage figure.
- The state of #103 comes from its own report. Its results were not reproduced.
- Free disk space fell below the agreed 1 GB during the review. Work stopped until the coordinator confirmed space, and no required check was dropped.

## Author follow-up

1. Name the open P1 and the browser refusal in the #103 paragraph, and make closing that P1 a condition for resuming WEB5-C.
2. Add assertions for the five rules in finding 2. Check the content of the post read after a withdrawal, not only that the lesson does not open.
3. Return a failed transport from both offline reads, and assert that they decode as `FAILED`.
4. Say that return to a path is outside this rehearsal, or give the rig a path reader and one test.

Items 2 to 4 do not block acceptance. Any new commit needs a check of its difference from `2d1632c`.

## Rollback

Target: revert its single commit. It adds three files that nothing else imports, with no data, schema or dependency change. This review: revert the commit that adds this file.
