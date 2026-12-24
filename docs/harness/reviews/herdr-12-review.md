# LEARN-3D-R1-REVIEW · Sune player

## Verdict by revision

| Scope | Revision | Verdict |
| --- | --- | --- |
| Standalone right-hand demo | [`fix/sune-player-r1` at `7d905eb0f6ddaa69f52345ea8fd3716a2aef350e`](https://github.com/RenzoGT/cubecore/commit/7d905eb0f6ddaa69f52345ea8fd3716a2aef350e) | Pass. Close both original P2 findings for this SHA. |
| Demo on the assigned main base | `f8316be6cbeb3c932c2150735a961a1407b70810` plus the exact head above | Pass at the same head and tree `30db4e85ffa3a3213964ade424f67893d925035e`. The base is already an ancestor of the submitted head. |
| WEB5 binding and G2 | Same combination | The two P1 adapter obligations remain open. Connected acceptance is pending. |

Origin reported the pinned head and base. The setup commit `f9c60ed46c92a0eeb908d6d3d54d1f4db7a2870d` carries the same demo files as #55 at `4ea41924b8c40262242152c86778636e5ee55fd8`. The two author commits after setup touch ten files under the learning feature, harness and review folders. The total base-to-head delta consists of 45 additions in those three folders. I used separate sparse checkouts of the identical head and combined tree, with cached dependencies and no merge. The planning packet, board and round handoff were read from `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. [Planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md) · [Original review](https://github.com/RenzoGT/cubecore/blob/b22c644/docs/harness/reviews/sune-player-review.md)

## Findings and owner follow-up

### P1 · Case variants and goals before WEB5

The standalone validator still accepts `exact-solved` and the built-in player still presents the right-hand case. The catalog keeps the shared setup `R U2 R' U' R U' R'`, one left-hand `U` adjustment, and the seven moves `L' U2 L U L' U L` with goal `LAST_LAYER_ORIENTED`. The contract regressions used the independent cube model to verify the two hands, including the left-hand start and the oriented top with intact lower layers.

The player and WEB5 owners should carry the recognition diagram, setup, adjustment, adjusted start, goal and variant separately. Show the single `U` before the seven numbered moves and before timing. Reset to solved before each new left-hand repetition, adapt the endpoint copy and key playback and resume by UUID, revision and variant. Test both hands through replay, fallback, practice and return. [Adapter obligations](https://github.com/RenzoGT/cubecore/blob/7d905eb0f6ddaa69f52345ea8fd3716a2aef350e/apps/web/review/LEARN-3D/README.md#web5-adapter-obligations) · [Catalog fixtures](../proposals/learn-v1/fixtures.json)

### P1 · Fresh Start authorization and independent return reads before WEB5

On each tree, I opened the brief, withdrew the synthetic lesson while the brief stayed open and pressed **Start drill**. The demo emitted one intent with zero fresh source reads. The host must treat that intent as a request. At Start, confirm the same member, session generation, online gate, revision and variant through a fresh read. Present changed content before proceeding. Hand the Timer the full, single-use drill intent within the contract window and keep drill history scoped to the member and separate from regular attempts and PBs.

Resolve the lesson and post or path independently on return. Loss of session on either read closes the whole return. An inaccessible post removes its link while an authorized lesson can reopen. Preserve variant and move for the same revision, use the pinned revision for posts and reset with a change notice when an unpinned catalog or path entry advances. The host owns the in-memory step across a Timer remount, a fresh screen on member or generation change, and the separate offline, withdrawn, unknown, failed and lost-session states. [Practice and return contract](../proposals/learn-v1/README.md#practice-and-return)

### P3 · Align the demo README with the catalog identity contract

The adapter section correctly requires the catalog UUID for identity and the slug for addressing. The limits section still describes that decision as open. The player author should update the limits entry to identify `333-oll-sune` as the synthetic demo identity and point WEB5 to the accepted UUID boundary. The catalog resolves slug separately and post references use UUID plus exact revision. [Demo README](https://github.com/RenzoGT/cubecore/blob/7d905eb0f6ddaa69f52345ea8fd3716a2aef350e/apps/web/review/LEARN-3D/README.md#limits-and-open-questions) · [Catalog contract](../../../services/api/docs/learn-catalog.md#posts-uuid-transition)

### P3 · Reconnect can change the focused Retry action to Back

On both trees, return offline from the brief, focus **Try again**, set the fixture to withdrawn, then trigger `online`. **Lesson unavailable** appears and the focused element is reused with label **Back**. Access remains closed. The action under the keyboard changes without moving focus to the new explanation. The player author should announce the terminal outcome or focus the withdrawal heading when the focused recovery action changes, while preserving focus outside the refusal panel. This is separate from solution reveal and does not block standalone R1.

## Acceptance evidence on both checkouts

| ID | Observed | Verdict |
| --- | --- | --- |
| LEARN-01 | Synthetic post entry and localized grip and setup. Language changes kept the move and a held older response could not replace the current locale. | Pass for the demo. Real tagged-post entry is pending. |
| LEARN-02 | Eight boundaries matched the 54 facelets, including rendered pixels and animated forward and backward steps. The unit suite matched the boundaries against `cubing.js`. The right-hand sequence still has seven moves and one numbered `U2` step. | Pass for the right-hand player. Left-hand binding remains P1. |
| LEARN-03 | Mouse and emulated touch orbit, cancelled touch, keyboard control, camera reset, themes, speed, hidden-tab pause and idle draws. | Pass for Chrome on the review machine. |
| LEARN-04 | Disabled WebGL, failed renderer load, context loss and recovery, server-rendered diagrams and reduced motion preserved instructions and access to practice. At keyboard reveal the solution group received visible focus in EN and PT-BR. Chrome's accessibility tree exposed the moves and assisted description. Tab then reached **Start drill**, and the submitted intent carried `assisted: true`. | Original keyboard-focus P2 passes. Screen-reader speech remains unverified. |
| LEARN-05 | Drill and regular intents stayed distinct. The first included case, setup, grip and assistance. The second carried only event `333`. Simulated repetition counts were separate from solve and PB counters. | Pass for the isolated handoff. Real timing, scramble generation and persistence are pending. |
| LEARN-06 | At `/?locale=en&webgl=off&step=5`, both brief and simulated Timer return removed the lesson while offline. After another failed answer, a fresh successful read restored **Step 6 of 7**, with `U2` active. A dynamically chosen nonzero move also survived automatic 3D recovery. During successful reconnect, focus on the offline heading or Retry moved to the lesson heading. Back and external focus stayed in place, including during a held reply. The kept move did not carry through the tested source or post changes or withdrawal. | Original offline-brief P2 passes. Real session and separate origin authorization remain P1. |

## Checks and limits

Windows, Node `24.13.0`, pnpm `9.11.0` and installed Chrome `159.0.8154.113` using cached Playwright and axe. The WebGL observations are from headless Chrome. Browser runs used ports `45124–45125` for head and `45126–45127` for the combination. The independent probes used `45128` sequentially.

| Check | Result |
| --- | --- |
| `node --test apps/web/tests/learning/unit.test.mjs` | 20 passed per checkout. |
| `node apps/web/tests/learning/browser.test.mjs <tools> <port>` | 38 passed per checkout, including both P2 regression tests, both axe themes, 320/390/430 px and desktop widths, 200% text, keyboard and touch emulation. |
| Independent Chrome probes | On each checkout at 320 px in dark mode, keyboard retry restored `U2` and focused the lesson heading. The revealed solution had a visible 2 px outline and Tab reached **Start drill**. Also reproduced the stale Start and the reconnect-to-withdrawal focus change above. |
| `eslint --max-warnings 0 features/learning tests/learning`, `next typegen`, `tsc --noEmit --incremental false` | Exit 0 per checkout. |
| `node --test docs/harness/proposals/learn-v1/contract.test.mjs docs/harness/proposals/learn-v1/regressions.test.mjs` | 49 passed on the combination, including the historical comparisons after exposing the local Git objects to the disposable checkout. Reference-model evidence only. |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --check f8316be6 7d905eb0` | Exit 0. Harness 4/4. |

The first browser build hit Windows directory access restrictions. The first unit runs used a scratch path under `node_modules`, where Node disables TypeScript stripping. The first type check lacked the cached Three.js dependency, and the first reference-model run lacked the training examples and Git context. An independent browser rerun timed out with mixed React dependency links and passed with consistent links. Scoped tool access, a scratch path outside `node_modules`, and the exact local dependencies and fixture resolved these setup failures. The passing runs above used the submitted sources.

Physical phones, real GPU performance, screen readers, Safari, Firefox, full `pnpm verify`, Go/PostgreSQL, actual connectivity loss with the product session, durable Timer history and the connected G2 journey were outside the observed checks. The demo used synthetic access answers and in-memory history. The two lesson translations still need editorial review.

## Rollback

If the standalone R1 change needs rollback after integration, revert `7d905eb0f6ddaa69f52345ea8fd3716a2aef350e` and then `17402e82a538e1a1cd43fe138e2c084346e98bd7` through the coordinator's normal review flow. This returns the demo to the setup commit and restores both original P2 defects. To withdraw the entire standalone slice, also revert setup commit `f9c60ed46c92a0eeb908d6d3d54d1f4db7a2870d` on this ancestry. The demo rollback requires no data or catalog migration. If WEB5 has since adopted the player, roll back its host binding alongside the player. The review report can be reverted separately.
