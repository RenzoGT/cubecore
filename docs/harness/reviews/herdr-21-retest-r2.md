# G2-PRACTICE-CONTRACT · Independent retest R2

**Accept `615cc1b31d63fb1cc047a24df1bd362850de8682` as an offline rehearsal and as input for planning WEB5-C.** Both P3 test gaps from the [R1 retest](https://github.com/RenzoGT/cubecore/blob/9e603cc/docs/harness/reviews/herdr-21-retest-r1.md) are closed, and the scope accepted there still passes. One smaller P3 test gap remains and does not block acceptance. WEB5-C itself stays on hold for the P1 of #103. This does not accept #103, the connected G2 or any product integration.

| Item | Value |
| --- | --- |
| Target | [`docs/g2-practice-plan`](https://github.com/RenzoGT/cubecore/tree/615cc1b31d63fb1cc047a24df1bd362850de8682/docs/harness/proposals/g2-practice) at `615cc1b31d63fb1cc047a24df1bd362850de8682`, one commit after the accepted `049f7fd` |
| Base | `4b7dd11523fae4022bb8f90d1ae1d928985c1968`, the remote `main` during this retest |
| Combination | `--no-ff` merge in a disposable clone. Head and combination both have tree `bdf1644a6221fc7edac2cc022e6735cfd0bc5038` |
| Change since R1 | Two tests in `rehearsal.test.mjs`, and one evidence row plus the validation paragraph in the README. `rehearsal.mjs` is unchanged |
| Packet | [parallel-after-r5](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), its board and handoff. Planning was not merged |
| Environment | Windows, Node 24.13.0, pnpm 9.11.0. No install, build, port, database or service |

## Verdict by revision

| Scope | Verdict |
| --- | --- |
| Head `615cc1b`, offline rehearsal | Accepted |
| `615cc1b` combined with `4b7dd11` | Accepted, identical tree |
| README at `615cc1b` as input for WEB5-C | Accepted. The new row and the test counts match what I observed |
| Start of WEB5-C wiring | Not cleared. It waits for #103 and its P1 |
| Connected G2, browsers and phones | Not assessed. The target does not claim them |

## R1 findings

I broke the rules in a disposable copy, one change at a time, and ran both the R1 tests and the R2 tests against each change.

| Finding at `049f7fd` | Result at `615cc1b` | Evidence |
| --- | --- | --- |
| P3 · Offline playback and comments have no test | Closed | Seven changes passed all 13 R1 tests. Each now fails exactly one test, the new offline one. They include removing the network check from playback, comments or `addComment` separately, storing a comment that was refused, and not recovering after reconnection |
| P3 · Reads after the session limit have no test | Closed | Nine changes passed all 13 R1 tests. Each now fails exactly one test, the new deadline one. They include removing the limit for posts or lessons separately, moving it one tick either way, and answering an expired read as `FAILED` or `GONE` instead of `AUTH` |

## Remaining finding

No P0, P1 or P2 in the target.

1. **P3 · Playback, comments and publishing after the session limit have no test.** With only the time limit removed from `canView`, from `playback` or from `publish`, all 15 rehearsal tests pass. The unmodified rehearsal refuses all of these at the limit, so only the test is missing. The README claims the deadline for post and lesson reads only, which is accurate. R1 did not report this gap.

**Open outside the target.** P1 of #103: no independent evidence shows what a screen displays first when a hidden tab returns during a sign-out. The README still makes closing it a condition for WEB5-C. This retest adds no evidence on it.

## Commands and results

| Check | Head | Combination |
| --- | --- | --- |
| `node docs/harness/proposals/g2-practice/rehearsal.mjs` | exit 0, both hands | exit 0, both hands |
| Rehearsal and training-v1 tests with `node --test` | 19 of 19 | 19 of 19 |
| `contract.test.mjs` and `regressions.test.mjs` in learn-v1 | 49 of 49 | 49 of 49 |
| `pnpm check:specs` | 124 files, 43 IDs | 124 files, 43 IDs |
| `pnpm test:harness` | 8 of 8 | 8 of 8 |
| `git diff --check` from the base | exit 0 | exit 0 |

**Broken rules.** 37 single changes: the 16 above, five wider versions of the session limit changes, 12 older sharing, offline and account rules, and four new ones on publishing and the session limit. 34 were caught. The three that survived are the remaining finding. The unmodified control passed 15 of 15. The 12 older rules include the five that R1 confirmed as closed, and all 12 are still caught.

**Added probe on the unmodified rehearsal.** Playback, comments and `addComment` are refused for a follower at the limit and one tick after it, and for the owner offline and at the limit. Publishing at the limit returns no post. Refused comments were not stored.

**Failures on the way.** The first `check:specs`, `test:harness` and learn-v1 runs failed on both copies because my sparse copies lacked `packages/ui` and `apps/web/review`. With those folders present all passed. The target was not involved.

## Limits

- Everything ran in Node with synthetic members, media, clock and storage. No browser, phone, WebGL, IndexedDB, Go service or PostgreSQL. LEARN-03 and LEARN-04 have no evidence here.
- `tables.test.mjs` in learn-v1 needs PostgreSQL and was not run. The target does not touch it.
- The broken rules were chosen by hand. They do not prove that every rule has a test.
- The combination was tested as a second copy of the same tree, so it adds no separate behavior evidence.
- The state of #103 comes from the target README and the R1 report. I did not inspect or reproduce it again.

## Author follow-up

Optional, for the next change to this folder: in the deadline test, also assert that `playback`, `comments`, `addComment` and `publish` refuse at `until`.

Any new commit needs a check of its difference from `615cc1b`.

## Rollback

Target: revert `615cc1b` to return to the accepted `049f7fd`. To remove the slice, revert `615cc1b`, `049f7fd` and `2d1632c` in that order. No other file imports it, and it has no data, schema or dependency change. This review: revert the commit that adds this file.
