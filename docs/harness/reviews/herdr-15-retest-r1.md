# WEB5-LEARN-A-RETEST-R1 · Learn catalog and case player

## Verdict by revision

| Scope | Revision | Verdict |
| --- | --- | --- |
| WEB5-LEARN-A R1, [#109](https://github.com/RenzoGT/cubecore/pull/109) | `feat/learn-web` at [`e1573270d84ac3a917ee5c0c5e813ab3f2e741d9`](https://github.com/RenzoGT/cubecore/commit/e1573270d84ac3a917ee5c0c5e813ab3f2e741d9) | Accepted for scope A. Both P2 findings and all three P3 findings are closed. Three new P3 items remain, none blocking. |
| Combination with main | Base `f8316be6cbeb3c932c2150735a961a1407b70810` plus the head above | Accepted. The simulated merge and the head have the same tree, `762acd685d8dc409e926b146194f17179e38fb8e`, so one run covers both. |
| WEB5-LEARN-B, WEB5-LEARN-C and G2 | Outside this delivery | Not assessed. Still pending. |

Main on origin was still `f8316be` at the end of the retest. The delta reviewed is `61b224d..e157327`, 11 files, all in the web app. It follows the [first review](https://github.com/RenzoGT/cubecore/blob/f0e75f6/docs/harness/reviews/herdr-15-review.md) at `f0e75f6`. The planning packet, board and handoff were read at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. The target branch was not edited.

## Earlier findings

| Finding | Observed at `e157327` | Status |
| --- | --- | --- |
| P2 · Returning to the window loses the member's place | Page 2 of a filtered list kept its two cards, the focused card and an unsubmitted search, even with three focus events during one check. Page 1 kept a focused card and its 640 px scroll. The player kept its move, and focus stayed on the slider, a hand option or the open Settings dialog. Player scroll was confirmed through the author's suite. | Closed |
| P2 · A new revision switches the hand | The original steps, with a left-hand address and **Right hand** selected, now return with **Right hand** at move 1 and the update notice. | Closed |
| P3 · Try again repeats a refused cursor | The real API refused a tampered cursor with `INVALID_CURSOR`. The client sent one new request for page 1 with the same search. When every request was refused, it stopped after two and showed the list failure. | Closed |
| P3 · Quiet refusals without a main heading | Offline, access failure and unknown case each had one `h1` and an alert in both languages and themes at 320 px, with no axe violations. In English, sign-in at 390 px and withdrawal at 320 px also had one `h1` and no axe violations. Focus stayed on Settings when it was there. | Closed |
| P3 · A list failure names a lesson | A 503 on the list shows **Could not load algorithms** and its PT-BR equivalent. | Closed |

### Hand selection

The first review proposed the default variant and asked for a decision if the learner's hand should be kept. The coordinator's R1 assignment to the author says to keep the hand on a new revision, so that is the rule tested here.

| Change | Result |
| --- | --- |
| New revision lists the hands in the opposite order | Chosen hand kept, move 1 |
| Hand changed on the case screen, player closed | Chosen hand and its algorithm kept |
| Chosen hand removed | First available hand at move 1. The PT-BR notice says the variant is unavailable |
| Removed hand published again | The hand in use stays selected |

The [learn-v1 return table](../proposals/learn-v1/README.md#coming-back) still asks for the default variant. The coordinator should record the decision there before WEB5-LEARN-C implements the Timer and post returns.

### Account and access changes

| Change during a check | Result |
| --- | --- |
| Another member's session before the check | Player closed, case at its start |
| Another member on page 2 of a search | One request for page 1 with no search. The previous member's search and cursor were gone |
| Access message from another tab | Lesson removed from the page at once, late answer ignored |
| Session lost while the answer was held | Sign-in screen, no lesson content in the page |
| Offline while the answer was held | Offline screen, no lesson content. The move returned after reconnecting |
| Withdrawal | Withdrawn screen, focus on its heading |

## New findings

### P3 · The screen is blank while access is checked

On a window return, the case page shows only the header until the lesson read finishes. The main region has no text, no heading and no status for a screen reader. Algorithms keeps its tabs above an empty panel. With a read that never answered, the case stayed blank for 12.4 seconds before the failure screen appeared.

This is new in R1. At `61b224d` the same check showed **Checking access to Learn**. The new code [hides that status](https://github.com/RenzoGT/cubecore/blob/e1573270d84ac3a917ee5c0c5e813ab3f2e741d9/apps/web/features/learning/learn-app.tsx) on a window return and shows nothing in its place.

Author follow-up: show and announce the existing loading text outside the hidden region when the check is not immediate. A short delay would avoid a flash on fast connections.

### P3 · Learning paths reports an algorithms failure

When the access check itself fails on **Learning paths**, the page says **Could not load algorithms** and asks to load the list again. No list was requested on that tab. Author follow-up: use neutral access copy when the check fails, and keep the list copy for a failed list read.

### P3 · Focus is dropped in two recovery paths

- A list read that fails on a window return leaves focus on the page body when it was in the search field. The draft text is kept, and the failure is an alert.
- If the window regains focus while the first read after reconnecting is still travelling, the case returns with focus on the page body. Without that extra event it goes to the lesson heading.

Author follow-up: move focus to the available heading when the saved control cannot be restored.

### Note · The first click after returning is ignored

A click on another move sent right after the focus event did nothing, because the content is hidden during the check. The earlier version also removed the content at that point. This follows from closing the lesson until access is confirmed, so no change is requested.

## Checks

Windows, Node 24.13.0, pnpm 9.11.0, installed Chrome 159.0.8154.113, the real Go integration server and native PostgreSQL. Ports 45150 to 45152, 45154, 45155 and 55515.

| Check | Result |
| --- | --- |
| `node --test apps/web/tests/learning/unit.test.mjs apps/web/tests/learning/catalog-unit.test.mjs` | 25 passed |
| `node apps/web/tests/learning/catalog-browser.test.mjs ../web4-c-review-tools <learn-publish>` | 9 passed, twice, each on a fresh database |
| `node apps/web/tests/learning/browser.test.mjs ../web4-c-review-tools 45154` | 38 passed |
| Independent connected probes | 16 scenarios completed, giving the results above |
| `generate-learning.mjs` twice, then `--check` | Same blob as the commit, `a45a621b`. Exit 0 |
| `next typegen`, `tsc --noEmit --incremental false`, scoped ESLint with `--max-warnings 0` | Exit 0 |
| `git diff --check f8316be e157327` | Exit 0 |
| `pnpm check:specs`, `pnpm test:harness` | Exit 0. Harness 4 of 4 |

Six probe scenarios first stopped at the synthetic sign-in limit, because each one created its own members. They passed with three shared members after a server restart on a new database. The first hand probe read the theme option instead of the hand. It was corrected and repeated. No product check failed on a first run.

No lesson text was found in local or session storage, and there were no caches.

## Limits

- Window returns were simulated with `focus` and `visibilitychange` events. Opening a real second tab in headless Chrome raised neither event, so no physical window or phone app switch was observed.
- The refused cursor was produced by altering requests. No server secret was rotated.
- The web ran in Next development mode. No production build, full `pnpm verify` or GitHub check status was observed.
- Safari, Firefox, physical devices, screen-reader speech, real GPU performance and production identity providers were not tested.
- All lessons and members were synthetic. Lesson text still needs editorial review.

## Rollback

Revert `e1573270d84ac3a917ee5c0c5e813ab3f2e741d9` to return to the first version of WEB5-LEARN-A, which brings back the five earlier findings. Revert `61b224dff28ab002860f9c8d20db3c278fd3ab0c` as well to remove the catalog and leave the standalone player. Neither commit has a migration or stored learning data. This report can be reverted separately.
