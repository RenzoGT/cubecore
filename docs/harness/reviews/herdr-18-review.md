# WEB5-LEARN-B review · Changes requested

[Board](../README.md) · [Review procedure](../review.md) · [Acceptance IDs](../../../specs/learning/README.md)

Independent review on 25 December 2026 of `feat/learn-paths-web` at `6674cace65ecf13c06b06afe0fc00026be49d6a3`, base `4f7badc5f7899cabd579d061497d0e0866c7539a`. The planning packet, board and shared rules were read at `83e6eaa`. The contract is `docs/harness/proposals/learn-v1/README.md` in the target. The target was not edited.

## Verdict by SHA

| Revision | Scope | Verdict |
| --- | --- | --- |
| `6674cac` | Path screens, resume, progress writes, player integration | **Not accepted.** LEARN-WEB-B-1 (P2) lets an automatic save overwrite a newer position |
| Combination with main | `origin/main` is still `4f7badc`, an ancestor of the head. The merge tree equals the head tree, `cd61374f18e97bf2fd71dfab9de4a852f8a87b88` | **Not accepted**, same finding. One set of runs covers both. Repeat if main moves |
| `f181b33`, `126c860` | Coordinator merges of #99 and #109 | Clean. Each tree equals the automatic merge of its parents |

`01f95d2` (#99) and `60f25a2` (#109) are ancestors of the target. Neither is in main yet, so merging this branch also brings in both. The author's commit changes only the Learn feature, its tests, generator and review folder. It has no backend, shell, Timer, post or brand edits.

## Findings

| ID | Severity | Observed | Expected |
| --- | --- | --- | --- |
| LEARN-WEB-B-1 | **P2, blocking** | An automatic checkpoint replaces a newer position from another device and reports "Progress saved." See below | The contract says to drop an old position, "so a second device never rewinds the first" |
| LEARN-WEB-B-2 | P3 | The checked-in slice A connected suite, `catalog-browser.test.mjs`, now fails 2 of 9. Lines 241 and 249 still expect "Learning paths are unavailable" and no path reads. With only those two assertions updated, 9 of 9 pass, so the Algorithms tab itself did not regress. The author's report does not mention this suite | Tests change with behavior, and the report lists the suite |
| LEARN-WEB-B-3 | P3 | Save position does nothing when the path already holds that place (`path-route.tsx:181`). With a newer save in CFOP, pressing it on the beginner Sune sent no request and showed no message. "Continue where you left off" stayed on CFOP | An explicit save confirms itself. Resume follows the last save |
| LEARN-WEB-B-4 | P3 | When the first explicit save is confirmed through Retry, later checkpoints stay off. Saved at 2, retried, moved to 5, returned to the case: the server kept 2 and nothing was shown | The delivery note says a confirmed explicit save enables them |
| LEARN-WEB-B-5 | P3 | With checkpoints on, a full navigation from the player to `/training` lost the newer move (5, server kept 2). Browser Back to another document also lost it. The write first waits for the session lock and a viewer request, and it has no `keepalive` | The contract saves on leaving and on page hide. Deliver it or state that only in-Learn departures and tab switches are covered |
| LEARN-WEB-B-6 | P3 | Session revalidation on focus aborts a write in flight. Hiding and immediately showing the tab turned an automatic checkpoint into "We couldn't confirm the save", which blocks other progress writes until Retry or Discard | A quick tab switch should not require a manual decision |
| LEARN-WEB-B-7 | P3 | A guide opened at `/learn/333-second-layer` still says "Learning paths are unavailable. Guides will be available in learning paths." | Paths now exist. Update the text or link to them |
| LEARN-WEB-B-8 | P3 | The selected case status is `aria-disabled` and drawn at 70% opacity (`paths.css:168`). In light that is about 3.1:1. axe skips disabled controls, so its clean result does not cover this | The current choice stays readable, 4.5:1 |

Smaller notes: "Progress saved." remains on screen after the member moves to an unsaved step. Anonymous deep links return to `/learn` instead of the path, as the author disclosed.

### LEARN-WEB-B-1 · An automatic save rewinds another device

`expectedRevision` comes from the latest path read (`path-route.tsx:192`), while the move on screen and the permission for automatic checkpoints survive that read (`catalog-case-screen.tsx:272`). A revalidation therefore gives an old position a fresh revision, and the server cannot refuse it.

1. Device A opens Sune in the beginner path, saves at move 3 and advances to 4.
2. Device B saves move 6. The path is now at revision 2.
3. Device A's window regains focus. Learn reads revision 2 and still shows move 4, with no notice.
4. The member presses Back to the case, without asking to save.

| Run | Write sent by A | Server position |
| --- | --- | --- |
| Focus before step 4, run twice on separate databases | Position 4 with revision 2, accepted | **4**, was 6 |
| Mark step as done instead of focus. It is refused as stale, then Back to the case | Position 4 with revision 2, accepted | **4**, was 6 |
| Control, no focus event | Position 4 with revision 1, `STALE_REVISION` | 6, correct |

Pause, tab hide, Next step and in-Learn Back call the same function. They were not each run against a second device. The author's stale test has no revalidation between the two saves, so it only covers the control.

This is private progress, and the member can move forward again. It still blocks because the write is silent, automatic and breaks an explicit rule of the accepted contract.

## Acceptance evidence

"Probe" means an independent temporary Chrome script against real Go and PostgreSQL. "Author" means the submitted suite, rerun here.

| Criterion | Source | Result |
| --- | --- | --- |
| Listing, detail, sequence and progress | Author, probe | Pass |
| Resume, variant and move | Author, probe | Pass, except LEARN-WEB-B-3 |
| No accidental start or completion | Probe | Pass. Opening, reaching the last move, focus and leaving sent 0 mutations and `viewer` stayed null |
| No duplicate progress | Author, probe | Pass. A double click sent one write. Retry reused the same input and ID |
| `currentRevision` | Author, probe | **Fail**, LEARN-WEB-B-1. A direct stale write is refused correctly |
| New lesson revision | Author, probe | Pass. An old save was refused and the case restarted at move 0 with a notice |
| Withdrawn and removed steps | Author | Pass. Done stays, undo works, next skips it |
| Offline | Author, probe | Pass. The lesson closed. A completion committed as the connection dropped was confirmed once on return |
| Account change and lost session | Author, probe | Pass. The pending write was dropped, the second member stayed empty and no lesson remained on screen |
| Algorithms tab and player | Author, slice A suite | Pass in behavior, LEARN-WEB-B-2 for the suite |
| Focus after writes | Probe | Pass for done, undo, mark, save, retry and return to the case |
| EN and PT-BR, light and dark | Probe | Pass. Six screens in all four combinations had no overflow at 320, 390 and 1280 px and no axe WCAG A or AA violation. LEARN-WEB-B-8 is outside axe |
| Studio and Atlas | Visual comparison | L01 and L02 compared with the Atlas light board. Structure and hierarchy match within the contract's fields. The canonical 3×3 mark is present |

## Commands

Windows amd64, Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17, installed Chrome 159.0.8154.113 headless. Loopback ports 45180 to 45189 and 55518, a fresh cluster and synthetic data. The connected suites ran against a production build with `next start`, not the author's dev server.

| Check | Result |
| --- | --- |
| Learn unit tests | 30 passed |
| `path-browser.test.mjs`, connected | 4 passed |
| `browser.test.mjs`, standalone player | 38 passed |
| `catalog-browser.test.mjs`, connected, ports changed only | **7 passed, 2 failed**. 9 passed with the two assertions updated |
| `generate-learning.mjs` twice, then `--check` | Exit 0. Both SHA-256 `c99655e3…c229a`, no content change |
| Web production build | Exit 0. The author had not run it |
| Root `pnpm lint` and `pnpm check-types`, scoped lint | Exit 0 |
| Go Learn tests in `internal/app` | 5 passed |
| Training unit tests, `pnpm test:api` | 59 passed, 1 passed |
| learn-v1 contract suite | 54 passed, 20 skipped because `LEARN_PSQL` was not set. `services/api` and the suite are identical to `01f95d2`, accepted earlier with all 74 |
| `pnpm check:specs`, `pnpm test:harness` on the target | Exit 0, 8 harness tests |

Clean reruns: some probes first hit the API's sign-in limit (HTTP 429) from creating many accounts. They passed on a restarted API with a new database. One root lint run failed only on warnings in a temporary probe file and passed without it.

## Limits

- Chrome was headless. Focus and visibility changes were synthetic events, and the second device was a direct API write with the same session.
- Not tested: physical phones, other browsers, screen-reader speech, real providers, closing a tab, session expiry during a write.
- LEARN-WEB-B-8 is calculated from computed colors and opacity. The dark theme was not calculated.
- Timer handoff, post integration and G2 are outside this slice.

## Rollback

Before the merge, leave the branch unmerged. After it, revert `6674cac` through a PR to return to the slice A catalog and player. That needs no migration and keeps saved progress. Reverting the merges of #99 or #109 is a separate decision, and #99 has its own database procedure.

## Follow-up for the WEB5-LEARN-B author

1. **LEARN-WEB-B-1, required.** Tie the position on screen and its checkpoint permission to the path revision the member last saw it with. When a read returns a newer position that this visit did not write, stop automatic checkpoints and drop or reopen the old position with the stale notice. This visit's own done writes also advance the revision and should not trigger it. Decide what an explicit save does in that state. Add connected tests for the focus and stale-done sequences above.
2. **LEARN-WEB-B-2, same round.** Update the two slice A assertions and record a 9 of 9 run.
3. LEARN-WEB-B-3 to B-8 are small and can go in the same round. For B-5, narrowing the documented promise is enough for this slice.

Retest the new SHA with both connected suites and the sequences in LEARN-WEB-B-1.
