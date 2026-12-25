# WEB5-LEARN-B R1 retest · Accepted

[Board](../README.md) · [Review procedure](../review.md) · [Acceptance IDs](../../../specs/learning/README.md) · [First review](https://github.com/RenzoGT/cubecore/blob/a28f6f7/docs/harness/reviews/herdr-18-review.md)

Independent retest on 25 December 2026 of `feat/learn-paths-web` at `a5876a149e2ac20c21d5cb67133897b6a259ffc4`, base `4f7badc5f7899cabd579d061497d0e0866c7539a`. The planning packet, board and shared rules were read at `83e6eaa`. The target was not edited.

## Verdict by SHA

| Revision | Scope | Verdict |
| --- | --- | --- |
| `a5876a1` | R1 corrections on top of `6674cac` | **Accepted.** The blocking LEARN-WEB-B-1 no longer reproduces and B-2 to B-8 are resolved. Two P3 notes remain |
| Combination with main | `origin/main` is still `4f7badc`, an ancestor of the head. The merge tree equals the head tree, `0700433a00445e5311e441db47178ee9a9caf783` | **Accepted.** One set of runs covers both. Repeat if main moves |
| `6674cac` | Previous head | Still not accepted. Superseded by `a5876a1` |

`01f95d2` (#99) and `60f25a2` (#109) are ancestors of the target and are not in main yet, so merging this branch also brings in both. Their merges `f181b33` and `126c860` equal the automatic merge of their parents. R1 changes 14 files, all in the Learn feature, its tests and its review folder.

## LEARN-WEB-B-1 retest

Device A saves move 3 in Sune and advances to 4. Device B then saves move 6. A learns of the new revision and leaves without asking to save. Before R1 the server went back to 4.

Device B was a second Chrome context with its own sign-in to the same account. In each row its first save used the screen and later saves used the API. "Immediate" leaves right after the trigger, before the notice appears.

| How A learns | Exits tried in sequence | A's writes after the trigger | Server | Screen |
| --- | --- | --- | --- | --- |
| Focus, settled | Back to the case, Next step, tab hide, browser Back in Learn | 0 in all four | 6 | Moved to 6 with a notice |
| Focus, immediate | Same four | 0 in all four | 6 | Not checked |
| Stale "Mark step as done", settled | Same four | 0 in all four | 6 | Moved to 6 with a notice |
| Stale "Mark step as done", immediate | Same four | 0 in all four | 6 | Not checked |

Pause was checked separately with normal motion. Without a second device it saved the new move. After B's save and a focus event it sent nothing.

| Related case | Result |
| --- | --- |
| Own done, undo and case mark, then a move | Pass. No false notice, and later checkpoints used revisions 2, 4 and 6 |
| Another device completes a different step | Pass. The screen kept its move and the next checkpoint was saved |
| Explicit save before A knows of the newer position | Pass. Refused as stale and reopened at 6. Leaving sent nothing |
| Explicit save at 4 after the notice | Pass. Accepted at revision 2, and later checkpoints worked again |
| Lost reply, B saves 6, then Retry | Pass whether or not the first write had committed. The server kept 6 and A moved to 6 |
| B saves the other variant | Pass. A changed variant and move, focus went to the heading and leaving sent nothing |
| New lesson revision while checkpoints were on | Pass. Restarted at move 0 with the lesson update notice and no write |

## Earlier P3 findings

| ID | Result |
| --- | --- |
| LEARN-WEB-B-2 | Resolved. The checked-in slice A suite passes 9 of 9 |
| LEARN-WEB-B-3 | Resolved. Saving the same place sent one write, confirmed it and moved the resume card back to this path. A double click still sent one write |
| LEARN-WEB-B-4 | Resolved, by the author's connected test. Retry reused the same input and the later checkpoint was saved |
| LEARN-WEB-B-5 | Resolved by documentation, as the first review allowed. A full navigation to `/training` still loses the newer move (6 on screen, server at 4). The author's README now says so |
| LEARN-WEB-B-6 | Resolved. A checkpoint held before or after commit survived two quick hide and show cycles with no Retry prompt |
| LEARN-WEB-B-7 | Resolved. The direct guide address explains itself and links to paths in EN and PT-BR |
| LEARN-WEB-B-8 | Resolved. The selected mark is at full opacity, 5.46:1 in light and 9.16:1 in dark |

"Progress saved." now clears when the member moves on.

B-6 let writes outlive a session recheck, so account changes were tested again. With a checkpoint reply held, the cookies were replaced by a second member's. Both a focus event and the access broadcast closed the lesson, offered no Retry and left the second member with no progress. Losing the connection closed the lesson, and Retry reused the same operation ID on return.

## Remaining notes, not blocking

| ID | Severity | Observed | Suggestion |
| --- | --- | --- | --- |
| LEARN-WEB-B-9 | P3 | If the newer save is on a **different step**, the open case jumps from move 6 to 0. The code also returns to the first variant (`catalog-case-screen.tsx:302`). Nothing is overwritten, but the member loses their place with no benefit | Turn checkpoints off and show the notice, but keep the current move and variant |
| LEARN-WEB-B-10 | P3 | After a stale explicit save, "We’re loading the latest progress." stays on screen once loading has finished | Clear it or change it when the read completes |

## Commands

Windows amd64, Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17, installed Chrome 159.0.8154.113 headless. Loopback ports 45180 to 45189 and 55518, a new cluster and synthetic data. Connected runs used a production webpack build with `next start`.

| Check | Result |
| --- | --- |
| `catalog-browser.test.mjs --paths-lab`, connected, unmodified | 9 passed |
| `path-browser.test.mjs`, connected, unmodified, separate database | 7 passed |
| `browser.test.mjs`, standalone player | 38 passed |
| Learn unit tests, training unit tests | 31 passed, 59 passed |
| Independent probes | All scenarios above passed on their final run |
| Notice and guide screens, EN and PT-BR, light and dark | No overflow at 320, 390 and 1280 px, no axe WCAG A or AA violation |
| Web production build, `check-types`, scoped lint | Exit 0 |
| `generate-learning.mjs` twice, then `--check` | Exit 0. SHA-256 `c99655e3…c229a`, no content change |
| learn-v1 contract suite | 54 passed, 20 skipped because `LEARN_PSQL` was not set |
| `pnpm check:specs`, `pnpm test:harness` on the target | Exit 0, 8 harness tests including the 3×3 brand guard |

Failed attempts came from the test setup and passed when repeated: the second device needed a sign-in code, ports or a database were not ready, a radio selector was too broad, a used database already held lesson revision 2, and the API sign-in limit returned HTTP 429.

## Limits

- Chrome was headless. Opening a second tab fired no focus or visibility event there, so those events were synthetic.
- Not tested: physical phones, other browsers, screen-reader speech, real providers, closing a tab.
- Go tests and root lint were not rerun. `services/` and `packages/` are identical to `6674cac`, where they passed.
- Free disk space fell below 3 GB during the run. No new build or install was made after that. The checkout, build output and test binaries were removed. Logs, probes, screenshots and the stopped database remain in the sibling folder `herdr-18-r1-scratch`.

## Rollback

Before the merge, leave the branch unmerged. After it, reverting only `a5876a1` brings back the rewind, so prefer reverting `a5876a1` and `6674cac` together through a PR. That returns to the slice A catalog and player, needs no migration and keeps saved progress. Reverting #99 or #109 is a separate decision, and #99 has its own database procedure.

## Follow-up

1. Coordinator: `a5876a1` can proceed to the merge checks. If main or the head changes, repeat both connected suites. Decide whether #99 and #109 merge first or arrive with this branch.
2. Author: LEARN-WEB-B-9 and B-10 can go in a later Learn change.
3. Repeat the focus and tab sequences on a physical phone at the planned device check.
