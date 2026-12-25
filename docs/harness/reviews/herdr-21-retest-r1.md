# G2-PRACTICE-CONTRACT · Independent retest R1

**Accept `049f7fdf862789c6a66409dfb226e31bd6438a7e` as an offline rehearsal and as input for planning WEB5-C.** The P2 and the three P3 findings of the [first review](https://github.com/RenzoGT/cubecore/blob/099660a/docs/harness/reviews/herdr-21-review.md) are closed. WEB5-C itself stays on hold: the P1 of #103 on the first displayed frame is still open. This does not accept #103, the connected G2 or any product integration.

| Item | Value |
| --- | --- |
| Target | [`docs/g2-practice-plan`](https://github.com/RenzoGT/cubecore/tree/049f7fdf862789c6a66409dfb226e31bd6438a7e/docs/harness/proposals/g2-practice) at `049f7fdf862789c6a66409dfb226e31bd6438a7e`, one commit after the reviewed `2d1632c` |
| Base | `4b7dd11523fae4022bb8f90d1ae1d928985c1968`, the remote `main` when fetched for this retest |
| Combination | `--no-ff` merge in a disposable clone. Head and combination both have tree `a8d75a50ab6b1ddd3f8bdab7327891d34b86a438` |
| Packet | [parallel-after-r5](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), its board and handoff. Planning was not merged |
| Held #103 | `f97be6f207107db0052226f1c2d8d61c2a703106`, read through git only |
| Environment | Windows, Node 24.13.0, pnpm 9.11.0. No install, build, port, database or service |

## Verdict by revision

| Scope | Verdict |
| --- | --- |
| Head `049f7fd`, offline rehearsal | Accepted |
| `049f7fd` combined with `4b7dd11` | Accepted, identical tree |
| README at `049f7fd` as input for WEB5-C | Accepted. The correction required at `2d1632c` is present |
| Start of WEB5-C wiring | Not cleared. It waits for #103 and its P1 |
| Connected G2, browsers and phones | Not assessed. The target does not claim them |

## Earlier findings

| Finding at `2d1632c` | Result at `049f7fd` | Evidence |
| --- | --- | --- |
| P2 · README omits the open P1 of #103 | Closed | A separate paragraph names the P1, says that `return-to-hidden-tab` checked document state only, and makes closure a condition for WEB5-C. The owner decisions and the desktop and phone checklists repeat it. This matches the report at `f97be6f`. The refusal without a cover is also stated |
| P3 · Five rules could break without a failing test | Closed | I broke each rule again, one at a time. Each now fails exactly one test: deleted attempt, media that is not a video, offline post read, another post ID, withdrawn lesson kept on its post |
| P3 · Offline answers have the wrong meaning | Closed | Offline post and lesson reads both decode as `FAILED`. A locked session decodes as `AUTH` and a revoked post as `GONE`. Five ways of undoing this were all caught |
| P3 · Return to a path is not rehearsed, and not stated | Closed | The README says it is untested here and why. The learn-v1 regressions it cites do cover a missing path and a step that left its path, and they pass |

## Remaining findings

No P0, P1 or P2 in the target. Neither item blocks acceptance.

1. **P3 · Offline playback and comments have no test.** With the network check removed from `canView`, a follower can play, read comments and comment while offline, and all 13 rehearsal tests pass. The unmodified rehearsal refuses all three, so only the test is missing.
2. **P3 · Reads after the session limit have no test.** With the time limit removed from `readFailure`, reads still work after `until`, and all 13 pass. The unmodified rehearsal answers `AUTH`. The limit on accepting a drill is tested.

**Open outside the target.** P1 of #103: no independent evidence shows what a screen displays first when a hidden tab returns during a sign-out. This retest adds none.

## Commands and results

| Check | Head | Combination |
| --- | --- | --- |
| `node docs/harness/proposals/g2-practice/rehearsal.mjs` | exit 0, both hands | exit 0, both hands |
| Rehearsal and training-v1 tests with `node --test` | 17 of 17 | 17 of 17 |
| `contract.test.mjs` and `regressions.test.mjs` in learn-v1 | 49 of 49 | 49 of 49 |
| `pnpm check:specs` | 124 files, 43 IDs | 124 files, 43 IDs |
| `pnpm test:harness` | 8 of 8 | 8 of 8 |
| `git diff --check` from the base | exit 0 | Not applicable |

**Broken rules.** 20 single changes to a disposable copy of `rehearsal.mjs`: the five above, five on offline meaning, eight older sharing and session rules, and two new ones. 18 were caught. The two that survived are the remaining findings. The unmodified control passed 13 of 13.

**Added probes, all as the contracts say.** Disposable, not committed.

| Probe | Observed |
| --- | --- |
| Post revoked while the viewer is offline | `FAILED` offline, then `GONE` for the post and `OK` for the lesson once online |
| Post read fails at transport during an online return | Lesson opens, post state unknown, no post link |
| Lesson read fails at transport during an online return | Try again, no lesson shown |
| Start from a path, then return | Starts. The return keeps the given step because there is no path reader, as the README now warns |

**Failure on the way.** The first `check:specs` run failed on both copies and on the base, because my sparse copies lacked linked files under `services/api` and `.github`. With those folders present it passed. The target was not involved.

## Limits

- Everything ran in Node with synthetic members, media, clock and storage. No browser, phone, WebGL, IndexedDB, Go service or PostgreSQL. LEARN-03 and LEARN-04 have no evidence here.
- `tables.test.mjs` in learn-v1 needs PostgreSQL: 20 of its 21 tests were skipped. The target does not touch it.
- The 20 broken rules were chosen by hand. The 40 of the first review were not all repeated.
- Legacy browser validation was left out by Renzo's decision, as given in this assignment. I did not judge the refusal without a cover.
- The state of #103 comes from its own report. Its results were not reproduced.

## Author follow-up

Optional, for the next change to this folder:

1. Assert that `playback`, `comments` and `addComment` refuse while `LOCAL_ONLY`.
2. Assert that post and lesson reads decode as `AUTH` once the clock reaches `until`.

Any new commit needs a check of its difference from `049f7fd`.

## Rollback

Target: revert `049f7fd` for this correction, then `2d1632c` to remove the slice. No other file imports it, and it has no data, schema or dependency change. This review: revert the commit that adds this file.
