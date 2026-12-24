# LEARN-3D-REVIEW · Sune player

## Revisions and verdict

| Scope | Revision | Verdict |
| --- | --- | --- |
| Standalone right-hand demo, [#55](https://github.com/RenzoGT/cubecore/pull/55) | `4ea41924b8c40262242152c86778636e5ee55fd8`, tree `442f1e011951cf0c4e62354c3ec2fe1923aeff7b` | Hold this head for the two P2 defects below. Right-hand cube math, playback and fallback pass. |
| Same demo on the [#75](https://github.com/RenzoGT/cubecore/pull/75) base | `f8316be6cbeb3c932c2150735a961a1407b70810` with the exact #55 additions, tree `50dcb7a817949e5e5604c52f22b3dc7d0f4cd198` | Same demo verdict. All 43 additions apply without a path collision. The catalog and demo remain independent in this tree. |
| WEB5 binding and connected learning journey | Same combination | Blocked by the P1 adapter requirements below. The connected Timer and authorized post route remain unverified. |

The assigned #75 base supersedes the base in the [planning packet at 83e6eaa](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md). I used sparse disposable snapshots with cached dependencies and the exact #55 additions from common ancestor `13ae4f7dbd5b3f1107df2aeb222c8816a28593da`. Planning was read at the pinned revision. This branch changes only this report.

## Findings and author follow-up

### P1 · Represent both case goals and the left-hand adjustment before WEB5

`prepareCase` accepts only `exact-solved`. `PracticeBrief` uses playback boundary zero as the setup diagram, then emits setup and orientation without an adjustment, adjusted start or goal. Completion always says “Case solved.” This works for the right-hand fixture. The catalog includes a distinct left-hand endpoint. [Player case validator](https://github.com/RenzoGT/cubecore/blob/4ea41924b8c40262242152c86778636e5ee55fd8/apps/web/features/learning/case.ts) · [Catalog fixture](../proposals/learn-v1/fixtures.json)

I ran both catalog sequences through the player’s cube model. The shared setup `R U2 R' U' R U' R'` produced the recognition diagram. The right-hand `R U R' U R U2 R'` solved all 54 facelets. The left hand required one `U` to reach the declared `startFacelets` before `L' U2 L U L' U L`. Its declared endpoint `UUUUUUUUUBFBRRRRRRRBRFFFFFFDDDDDDDDDFRFLLLLLLLLLBBBBBB` had a uniform top, intact lower layers and last-layer pieces still permuted. Zero or two adjustments left the top unoriented. Feeding `LAST_LAYER_ORIENTED` into the player threw `unsupported goal`. Folding the adjustment into setup and forcing `exact-solved` threw `goal not reached`.

The player author and WEB5 adapter owner should carry `diagram.facelets`, `setup`, `adjustment`, `startFacelets`, `goal` and `variantKey` separately. Validate the 54 facelets after setup and adjustment. Show the once-only `U` before move 1, outside the numbered playback sequence and timed interval. Validate both goals, including intact lower layers for the orientation goal, and localize completion copy and drawings accordingly. Key player reuse by canonical lesson, resolved revision and variant. The existing reuse key is ID and revision, so switching variants of the same revision would retain the previous player. Test both hands through replay, fallback, practice and return, including the solved-cube reset for each new left-hand repetition. [Approved practice contract](../proposals/learn-v1/README.md#practice-and-return)

### P1 · Authorize Start and resolve return in the WEB5 host

In both demo trees, setting the synthetic lesson to withdrawn with the brief open, then pressing **Start drill**, emitted one intent with zero fresh source loads. This reproduces the demo handoff. In WEB5, treating the callback as authorization would let a stale brief start practice. The current `LessonRequest` also combines lesson and post, collapses unavailable lessons into `gone`, and emits only the move for resume. [Player screen](https://github.com/RenzoGT/cubecore/blob/4ea41924b8c40262242152c86778636e5ee55fd8/apps/web/features/learning/lesson-screen.tsx)

At Start, perform a fresh lesson read. Verify the same eligible member, session generation and online gate before and after the response. Resolve the displayed revision and variant and show the changed brief before an obsolete start can proceed. Give the Timer the in-memory `DRILL` intent with intent identity and authorization time, case identity, setup, adjustment, start state, goal, assistance, repetitions and return context. Test one acceptance per intent within the contract window and local completion after acceptance. Scope history to the member and enforce the local gate at save. `REGULAR` carries only the event and requests a fresh scramble. Keep drills outside regular `training-v1` attempts and PBs.

On return, read the lesson and post or path independently, then reconcile the results against the current gate. A lost session from either read closes the whole return. Hide a post link during a failure and retry as appropriate. A revoked post removes its link while an authorized lesson stays open. Distinguish withdrawn, unknown, offline, failed and lost-session outcomes. Retain local history for its owner. Keep the same variant and move for the same revision, including across offline retries. Reset to the default variant and move zero with a change notice for a new catalog or path revision. Post return uses the post’s pinned revision. Test both response orders, transition to local-only during the requests, generation changes and session expiry. [Approved return contract](../proposals/learn-v1/README.md#coming-back)

### P2 · An offline return from the brief loses the current move

On both trees, open `/?locale=en&webgl=off&step=5`, confirm that `U2` is active, select **Practice this case**, set the fixture to offline and select **Back to the lesson**. The offline screen correctly clears the player. Restore connectivity and select **Try again**. Expected `U2`, observed the first `R`. The equivalent offline retry after a return from the simulated Timer preserved `U2`.

The author should retain the same-visit boundary separately from the authorized content. On retry, restore it only after a fresh answer for the same revision and context. Add a nonzero boundary assertion to both return paths.

### P2 · Revealing the solution drops keyboard focus

In both trees, focus **Show the solution** on the English practice brief and press Enter. The hint renders and its trigger unmounts. Chrome reports `document.activeElement.tagName` as `BODY`. Keep a stable control or move focus deliberately to the revealed region or next action. Retest keyboard order and assisted-state feedback with a screen reader. [Practice brief](https://github.com/RenzoGT/cubecore/blob/4ea41924b8c40262242152c86778636e5ee55fd8/apps/web/features/learning/practice-brief.tsx)

## UUID and slug boundary at #75

- `learnLesson` accepts exactly one of `id` or `slug` and an optional positive revision. A human-readable route resolves `slug: "333-oll-sune"`. Sending both references returns `INVALID_REFERENCE`. Sending the slug as `id` returns `INVALID_ID`. The independently executed fixture probe verified that the player’s ID is the slug, and the catalog and post fixture use the UUID `70000000-0000-4000-8000-000000000027` at revision 1. [Catalog contract](../../../services/api/docs/learn-catalog.md) · [Merged Go assertions](../../../services/api/internal/app/learn_test.go)
- Use the returned UUID in player identity checks, posts, drafts, progress and drill data. Keep slug separate for URLs. Tagged posts open by UUID and exact revision. Open superseded pins stay readable. A new slug-based preview is rejected with `LESSON_NOT_REVIEWED`. An authorized post containing a legacy slug or a withdrawn revision remains readable with `lesson: null`. Keep existing rows as they are and omit unresolved references. [Posts UUID transition](../../../services/api/docs/learn-catalog.md#posts-uuid-transition)
- WEB4-DRAFT already validates lesson UUIDs and blocks lesson publication in local previews. Lift that blocker with the authorized catalog binding. Check that both `PT_BR` and `EN` return the same identity and cube states while retaining localized text. Use authenticated, no-store reads and independently recheck post or path access. [Draft validator](../../../apps/web/features/post-drafts/model.ts) · [Preview projection](../../../apps/web/features/post-drafts/preview.ts)

## Independent acceptance evidence

| ID | Observation on both trees | Verdict for this scope |
| --- | --- | --- |
| LEARN-01 | Synthetic tagged-post entry and both locales were exercised. The locale test preserved the step and discarded a held older reply. | Pass for the demo. Connected entry remains pending. |
| LEARN-02 | Eight boundaries matched the 54-facelet fixture. The logic was also checked against `cubing.js`. Chrome compared rendered pixels and exercised animated forward and backward stepping. `U2` occupied one step. | Pass for the right-hand fixture. Left-hand binding is blocked by P1. |
| LEARN-03 | Mouse, emulated touch, keyboard orbit, reset, speed, light and dark themes, hidden-tab pause and idle draw checks passed. | Pass for the demo. Device GPU and touch remain unverified. |
| LEARN-04 | Reduced motion, disabled WebGL, failed renderer download, context loss and recovery, server-rendered diagrams and practice access passed. Keyboard playback, axe in both themes, 320/390/430 px and desktop layouts, and 200% text passed. | Fallback passes. Standalone accessibility remains on hold for the focus defect and screen-reader retest. |
| LEARN-05 | The simulated Timer received distinct drill and regular intents; the demo kept its in-memory drill count separate from solve and PB counters. The withdrawal-at-Start probe found the P1 adapter gap. | Demo intent separation passes. Real timing, scramble generation and durable per-member history remain pending. |
| LEARN-06 | Synthetic offline, withdrawn and revoked responses hid unavailable content or links and preserved the demo history. Timer retry preserved the nonzero move. Brief retry reset it to move one. | Partial pass, with P2 for brief resume and P1 for authorized integration. |

| Check | Result |
| --- | --- |
| `node --test apps/web/tests/learning/unit.test.mjs` | 20/20 at each tree. The first sandboxed run passed 18/20 with two esbuild checks blocked by Windows directory access. The scoped rerun passed. |
| `node apps/web/tests/learning/browser.test.mjs <tools>` | 27/27 at each tree using installed Chrome `159.0.8154.113`, cached Playwright and axe, and a launch shim for loopback ports `45103` and `45203`. An early run cancelled when Chrome could not create a profile on the full volume. Both suites passed on retry. |
| Independent Chrome probes | Confirmed the two P2 defects and the synthetic Start gap. The Timer return control case passed. |
| Catalog fixture cross-check | Reproduced both endpoints and the left-hand result with zero, one and two adjustments. Reproduced rejection by the existing player. |
| `node --test docs/harness/proposals/learn-v1/contract.test.mjs docs/harness/proposals/learn-v1/regressions.test.mjs` | 49/49 on `f8316be`, including both hands, UUID and slug, session and return ordering. These tests exercise the reference model. |
| `pnpm check:specs`, `pnpm test:harness` | Passed in the review worktree with Node `24.13.0` and pnpm `9.11.0`. |
| Live catalog integration test | Go test compilation ran out of disk space. The dedicated PostgreSQL preflight also found insufficient space, so no review database started. The catalog comparison used the merged implementation, its integration assertions and executable contract fixtures. |

Physical devices and GPU performance, Safari, Firefox, screen readers, live service reads, real Timer persistence, account changes and the G2 journey remain unverified. Both lesson translations are synthetic and require editorial review. BE5-LEARN-B owns path writes and marks. Durable drill sync requires a training contract revision. [Implementation split](../proposals/learn-v1/README.md#implementation-split)

## Rollback and retest

Revert the report independently if needed. If #55 is integrated at this scope and needs rollback, the coordinator can revert `4ea41924b8c40262242152c86778636e5ee55fd8` through the normal review flow. Its additions are isolated to `apps/web/features/learning`, `apps/web/tests/learning` and `apps/web/review/LEARN-3D`. The #75 catalog, database migration and stored post references are independent of the demo rollback. Once WEB5 imports the player, withdraw that host binding in the same rollback.

Return the P2 fixes to the #55 author and the P1 adapter work to the WEB5 owner with the player author. Retest the changed head and its combination with current main. For live UUID, withdrawal and legacy post evidence, run `TestLearnCatalogGraphQLAndPostWithdrawal` on fresh disposable PostgreSQL. Then exercise the connected post-to-Timer journey in both languages and both hands, including stale Start and offline return.
