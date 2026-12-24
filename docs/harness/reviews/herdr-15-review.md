# WEB5-LEARN-A-REVIEW · Learn catalog and case player

## Verdict by revision

| Scope | Revision | Verdict |
| --- | --- | --- |
| WEB5-LEARN-A, [#109](https://github.com/RenzoGT/cubecore/pull/109) | `feat/learn-web` at [`61b224dff28ab002860f9c8d20db3c278fd3ab0c`](https://github.com/RenzoGT/cubecore/commit/61b224dff28ab002860f9c8d20db3c278fd3ab0c) | Changes requested. Fix the two P2 findings, then retest them. No P0 or P1 found. |
| Combination with main | Base `f8316be6cbeb3c932c2150735a961a1407b70810` plus the head above | Same verdict. The base is an ancestor of the head, and both the simulated merge and the head have tree `3f3fe4bb6e34ef434d3ec175018026562b8425be`. |
| WEB5-LEARN-B, WEB5-LEARN-C and G2 | Outside this delivery | Not assessed. Still pending. |

Main on origin was still `f8316be` during the review. The delta reviewed is `1f3e978..61b224d`, 31 files, on top of the player accepted at `7d905eb` in the [#96 report](https://github.com/RenzoGT/cubecore/blob/a5943d7/docs/harness/reviews/herdr-12-review.md). Because the trees are identical, one disposable checkout covers the head and the combination. The planning packet, board and handoff were read at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. The target branch was not edited.

## Findings and author follow-up

### P2 · Returning to the window discards the member's place in Learn

`useLearnSession` runs a full access check on every window `focus` and `visibilitychange`. While it runs, the state becomes `checking` and the catalog or case is removed from the page. [Source](https://github.com/RenzoGT/cubecore/blob/61b224dff28ab002860f9c8d20db3c278fd3ab0c/apps/web/features/learning/use-learn-session.ts#L73-L94)

| Screen | Before a `focus` event | After the check, same member and online |
| --- | --- | --- |
| Algorithms | Search text and category chosen but not submitted, focus in the search field | Both fields empty, focus on the **Cases** heading |
| Player | Move 4 selected and focused, page scrolled 500 px | Move 4 kept, page at the top, focus on the lesson heading |

Switching windows to copy an algorithm, or returning to the browser with a cube in hand, is ordinary use here. Keyboard and screen-reader users lose their position each time.

Follow-up: keep the fresh check, and keep closing the content when the check reports offline, a lost session, another member or withdrawal. When the same member and revision are confirmed, preserve the draft filter, scroll position and focused control. Add a connected test for each screen.

### P2 · A new revision can switch the learner to the other hand

Steps: open `/learn/rev-hands?variant=left-hand`, select **Right hand**, open the player at move 3, go offline, publish revision 2, reconnect. The player returns at move 1 with **Left hand** selected. The notice says only that the algorithm restarts.

The contract asks for the default variant, move 0 and a change notice on a new revision. The default here is the right hand, which was also the learner's choice. [`CaseContent`](https://github.com/RenzoGT/cubecore/blob/61b224dff28ab002860f9c8d20db3c278fd3ab0c/apps/web/features/learning/catalog-case-screen.tsx#L157-L172) falls back to the address instead. The left hand has a different algorithm, a `U` adjustment and another goal. [Return rules](../proposals/learn-v1/README.md#coming-back)

Follow-up: select the first variant after a revision change and cover it with an address that names another variant. If the product should keep the learner's hand instead, ask the coordinator for that decision first.

### P3 · Try again repeats a refused cursor

With a tampered cursor forwarded to the real API, the first request and three presses of **Try again** each returned `BAD_USER_INPUT` with `INVALID_CURSOR`. **Previous page** is absent in that state. Submitting the search form again recovers. The contract says to restart the list on a bad cursor. Normal use clears cursors when the filter, language or member changes, so this needs something like a changed server secret. Follow-up: clear the cursors on that reason. [Errors](../proposals/learn-v1/README.md#errors)

### P3 · Refusal screens are quiet and lack a main heading

Going offline replaces the case with a panel that has no live region. Focus moves only when the focused element was removed, so a screen-reader user whose focus was elsewhere may hear nothing. On case addresses the panel starts at `h2`, and axe reports `page-has-heading-one` in both themes. Follow-up: announce the refusal and give the page an `h1`.

### P3 · A catalog failure names a lesson

A failed list read shows **The lesson could not be opened**. Follow-up: use copy about the list, in both languages.

### Note · The first Timer visit in another tab closes the player

The first visit to `/training` as the same member sent one message on `cubecore-training-access-v1`. Learn started a new generation and returned to the case with the player closed. Further visits sent none. This matches the rule that a new local generation resets Learn, so no change is required.

## Status of the #96 obligations

| Obligation | Status at `61b224d` |
| --- | --- |
| P1 · Variants, adjustment, adjusted start and goals | Closed for the catalog and player, except for the variant chosen after a revision change above. Practice and return with both hands belong to C. |
| P1 · Fresh Start authorization and independent return reads | Open, assigned to C. Practice is disabled with a visible reason, so no intent can leave this screen. |
| P3 · Demo README identity | Closed. |
| P3 · Retry turning into Back | Closed on the catalog screens. Withdrawal after reconnecting moves focus to its heading. |

## Acceptance evidence

| ID | Observed | Result |
| --- | --- | --- |
| LEARN-01 | Live cards by notation and category, exact setup and grip in both languages. A held PT-BR answer did not replace English after switching back. | Pass for the catalog. Post entry belongs to C. |
| LEARN-02 | Both hands matched the reference model at eight boundaries, with seven moves and one `U2`. The left hand starts after `U` and ends with the last layer oriented. | Pass |
| LEARN-03, LEARN-04 | Player regression, WebGL failure, reduced motion, both themes and 320 px. A synthetic 14-move `FULL_CUBE` case drew 54 stickers, nine of each color. | Pass, with the P2 focus loss and P3 announcements open |
| LEARN-05 | Practice is disabled for every case and variant. | Boundary respected. Drills belong to C. |
| LEARN-06 | After a 503, a held answer and a real browser offline switch, no lesson appeared until access was confirmed, then the same move returned. HTTP 401 closed the case. Withdrawal between list and case showed the withdrawn state. The held answer of a previous member was rejected. | Pass for A. Post and Timer return belong to C. |

Also observed:

- **Pages.** 22 synthetic cases gave pages of 20 and 2. Back from a page 2 case, by button and by browser, returned to that page and card.
- **Paths.** Learning paths shows an unavailable state and sends no catalog request. A guide address shows the same state. Uppercase, nested and UUID addresses show **Case not found**.
- **Storage.** No lesson text or address was found in local or session storage, and there were no caches.
- **Scope.** The delta touches only the web app. The one change outside Learn adds its addresses to the sign-in return allowlist. No navigation, backend, path progress, Timer or post integration was added.

## Checks

Windows, Node 24.13.0, pnpm 9.11.0, installed Chrome 159.0.8154.113, the real Go integration server and native PostgreSQL on loopback. Ports 45150 to 45152, 45154, 45155 and 55515.

| Check | Result |
| --- | --- |
| `generate-learning.mjs` twice, then `--check` | Same blob as the commit, `a45a621b`, both times. Exit 0. Only the two catalog queries. |
| Learning unit tests | 25 passed |
| Author's connected suite | 4 passed |
| Author's standalone player suite | 38 passed |
| Independent connected probes | 17 scenarios completed, giving the findings above |
| axe at 320 px, light and dark | Paths, catalog, case, player and sign-in clean. Offline case reports the heading rule above. |
| `next typegen`, `tsc --noEmit`, scoped ESLint with no warnings | Exit 0 |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --check` | Exit 0. Harness 4 of 4. |

Two of my probes first failed on their own selectors and passed once corrected. One early probe returned to an unfiltered category after choosing the filter while the first list was loading. Three repeats that waited for the list kept the filter, so it is not reported as a defect. The first `next typegen` call lacked the binary on its path and passed when called directly.

## Limits

- Window focus was simulated with a `focus` event in headless Chrome. No physical window or phone app switch was made.
- The refused cursor was produced by altering the request. No server secret was rotated.
- The web ran in Next development mode. No production build, full `pnpm verify` or GitHub check status was observed here.
- Safari, Firefox, physical devices, screen-reader speech, real GPU performance and production identity providers were not tested.
- All lessons and members were synthetic. Lesson text still needs editorial review.

## Rollback

Revert `61b224dff28ab002860f9c8d20db3c278fd3ab0c` through the normal review flow. This removes the route, generated queries, catalog screens and allowlist entry, and leaves the standalone player from #92. If the pull request was merged with a merge commit, reverting that merge also removes the player. The slice has no migration and stores no learning data, so nothing needs cleaning up. This report can be reverted separately.
