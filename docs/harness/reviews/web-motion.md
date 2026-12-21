# WEB-MOTION independent review

[Delivery board](../README.md) · [Execution packet](../prompts/web-motion.md) · [Founder decisions](../../design/motion/README.md#founder-decisions--2026-12-20) · [Executor runbook at the reviewed head](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/review/WEB-MOTION/README.md)

## Disposition

- Integration into main is blocked. A repeat-session attempt can trigger a false personal best, sync progress can misrepresent receipt state, and the Timer can overflow at 320 px with 200% text. The submitted motion browser suite exited 1.
- WEB4 can use the component interfaces listed below as a reference. Adopt the cleared primitives when a reviewed revision lands. Full-screen video, sync, inline feedback, reduced-motion upload completion and the economy behavior require corrections. Connect social events to the reviewed contracts in the separately scheduled integration.
- Reviewed branch `feat/web-motion` at `fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb`. Implementation base and actual merge-base `46aa247d876dc956a18589366b4390fdd3afd9d8`. Planning `cc08f6b6c8f1c9de27ac29ae502722d08b8338ed`. Fetched main `ea37ec347d0b8c7fb619dd4807ac86e554aaaf04`. Simulated merge tree `48a7013e1b2bd3b32786b02bee429518330e044c`, exit 0. Both three-dot and tip-to-tip diff checks exited 0. All 38 branch paths are in the web and UI scope or the matching lockfile. The tip-to-tip harness differences belong to the planning and BE4 review commits on main and survive the simulated merge.
- The reviewed branch changes no existing browser or unit tests. Its lockfile change adds importer entries for Three.js and its types, both already resolved in the lockfile. No changes to the service worker source, training migrations, private drafts, Go service, provider configuration or CI.

## Product findings

| Severity | Finding and reproduction | Required regression evidence |
| --- | --- | --- |
| P1 | Save 10.00 and 9.00 in a regular session, then repeat the setup and save 1.00. The real TrainingScreen with browser IndexedDB shows “Personal best · −8.00 s” while its record still says 9.00. The persisted attempt is correctly a repeat. The celebration compares the candidate with a render-time reference, bypassing the regular-session filter. A stale same-account tab can also compare against an obsolete best. [TrainingScreen commit](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/features/training/training-screen.tsx#L314) · [Scoring](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/features/training/scoring.ts#L61) | Derive eligibility and the prior value from the same committed transaction and scoring rules. Cover repeat, concurrent same-account saves, first attempt, tie, penalty, DNF, quota, retry, replay, remount and immediate next input. |
| P1 | Hold the response for the only queued operation and enqueue an unrelated operation in the same account. After the original receipt is committed, progress stays at 0/1 because the queue length is still 1. A stale revision alone fulfills the sync promise with 0/1 and a conflict still queued. The pre-existing completion label is now paired with a success check and the loader can finish remaining progress visually. This obscures whether the local record reached the server. [Progress](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/features/training/sync.ts#L205) · [Status mapping](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/features/training/training-screen.tsx#L492) · [Loader completion](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/packages/ui/src/cube-loader.tsx#L122) | Count committed receipts by operation ID with explicit batch membership. Show a pending or conflict result for unconfirmed items and retain the original queued IDs and account-generation fences. Test lost response, concurrent enqueue, conflict, retry and a delayed response across A/B. |
| P1 | At 320 px and 200% text in PT-BR light, save a regular PB. The motion browser suite measures 19 px of horizontal overflow. The independent sweep found 22 px in both languages and themes from the expanded glow, while the chip remained in bounds. The narrow layout must keep all text and controls reachable with no page-wide horizontal scroll. [PB glow styles](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/packages/ui/src/motion.css#L225) · [Failing assertion](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/tests/motion/browser.test.mjs#L578) | Keep the chip and prior best within the available width during entry and after animation. Rerun PT-BR and English, both themes, 320 px, landscape and 200% text with chip bounds and document scroll width asserted. |
| P2 | Open the synthetic full-screen video and press Tab from Close. Focus reaches Share time and other controls behind the scrim despite aria-modal. Starting a 70 px touch drag and dispatching touch cancellation leaves the sheet translated 70 px and scaled. The supplied test exercises Escape and focus return. A clean downward touch drag also dismissed the video and restored the opener. [Dialog and gesture handlers](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/packages/ui/src/motion-gestures.tsx#L502) | Trap Tab and Shift+Tab, isolate background controls, restore the opener on close, distinguish media controls from drag gestures, and clear the transform on pointer cancel or lost capture. Test playback, Escape, touch dismissal and aborted movement. |
| P2 | Emulate Save-Data with reduced motion off. The shared component renders flat, while production login keeps its 26-piece CSS 3D renderer and orbit through the dedicated adapter. The shared economy policy is bypassed by login. [Login adapter](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/apps/web/components/login-cube-renderer.ts#L7) · [Economy selection](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/packages/ui/src/cube.tsx#L75) | Test production login under Save-Data and low battery independently of reduced motion. Preserve pause, resume, visibility and poster fallback. |
| P2 | The shared Notice mounts its looping cube on the first render without the 400 ms gate or solved exit. Its calls in this checkout are exercised on fixture surfaces. This matters if WEB4 uses UploadProgress for short processing. [Notice loading branch](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/packages/ui/src/feedback.tsx#L33) | Exercise the real exported Notice and UploadProgress below, at and above the threshold and release the layout at once when ready. |
| P2 | With system reduced motion already enabled, set the synthetic upload phase to Ready. The actual UploadCube runs a 1 → 1.08 → 1 WAAPI scale on the poster alongside the fade. [Ready effect](https://github.com/RenzoGT/cubecore/blob/fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb/packages/ui/src/motion-social.tsx#L455) | Keep the ready check and label, remove the geometric hop under reduced motion, and cancel existing scale when the preference changes. Check other entry/exit outcomes separately. |

## Essential catalog

“Production observed” covers running product routes with a disposable browser profile and synthetic identity where needed. A “component exercised in fixture” uses the actual shipped component directly in an isolated harness. “Demonstration” means the surrounding workflow exists only in the fixture. “Not verified” marks an unobserved live path.

| Item | Classification and evidence | WEB4 handoff |
| --- | --- | --- |
| Rounded Sune loader and exact inverse | Production observed on login. Component exercised in fixture at 20, 24, 32, 40 and 96 px, with CSS 3D, flat and opt-in WebGL. | Reuse director and shared cube. Keep Three.js opt-in. |
| Splash | Component exercised in fixture. Production startup includes the splash but a slow authenticated startup was not verified. | Bind readiness and a header mark. Keep ready controls immediately actionable. |
| Page loading | Component exercised in fixture. Centered orbit, no skeleton and ready content during exit. | Bind to actual page load. |
| Inline loading | Component exercised in fixture. Observed a 24 px CSS cube with a 575 px perspective and rounded faces. Save integration and shared Notice have different rules. | Use the corrected shared 400 ms and exit behavior. |
| Pull to refresh | Component exercised in fixture with keyboard, mouse and emulated touch. | Return the actual refresh promise; verify nested scrolling. |
| Feed pagination | Component exercised in fixture. Cube-only 32 px indicator below the last card. | Connect sentinel and actual pagination state. |
| Video upload and processing | Component exercised in fixture with synthetic byte steps, processing and ready. | Drive by owned upload events. Verify reduced-motion outcomes and retry. |
| Success and error | Component exercised in the isolated motion and TrainingScreen fixtures. The real local persistence paths were exercised. | Bind outcome to confirmed success or explicit failure. |
| Reconnect and sync | Production path inspected and BE2 read-only route exercised. Write progress individually exercised with the real adapter and a synthetic peer. Integrated write progress UI was not verified. | Correct receipt accounting before reuse. |
| Touch feedback | Production observed on existing buttons. | Shared CSS applies; preserve target size and instant Timer entry. |
| Double-tap like and reactions | Components exercised in fixture. Mouse, emulated touch and keyboard paths exercised in the suite. | Bind to real account-scoped mutations and stable accessible labels. |
| Animated counts | Component exercised in fixture. Final accessible number and locale formatting exercised. | Bind confirmed or explicitly optimistic counts. Keep times static. |
| Bookmark | Component exercised in fixture. Save shows the private toast; removing does not. | Bind account-scoped saved state and the saved destination. |
| Confirmed new post | Component exercised in fixture. Explicit synthetic confirmation precedes insertion. | Mount animation on idempotent publish confirmation, with real audience information. |
| Following / For you and bottom navigation | Components exercised in fixture. Keyboard, drag and zero-duration Timer destination exercised. | Bind shell navigation and preserve per-feed scroll and focus. |
| Full-screen video | Component exercised in fixture. Playback and Escape work. Modal focus and cancellation are blocked by the finding above. | Integrate after correction with authorized media URLs. |
| Timer to composer | Demonstration for the composer workflow. The fixture uses the reusable same-document helper and the time card value remains unchanged. | Bind to the actual private draft and accessible composer entry. |
| Personal best | Actual TrainingScreen and IndexedDB exercised in fixture. First attempt, tie, failure, retry, cancellation and glow covered. Repeat false positive and text overflow block. | Existing Timer feature. Leave it with the motion owner. |
| Login cube (UI-03) | Production observed on /login with Y orbit, real layer turns, pause/resume and reduced-motion poster. | No new social binding. Apply the economy correction. |

Profile transition, theme transition and lesson completion remain optional for this delivery. The branch does not deliver a social backend or certify media, account or publication integration.

## Tests and evidence

Windows, Node 24.13.0, pnpm 9.11.0, Next.js 16.3.0, installed Chrome 159.0.8154.108 in headless Playwright 1.58.2, esbuild 0.25.12, axe-core 4.11.1 and FFmpeg 9.1. The independent WebGL2 query reported ANGLE Direct3D11 on a desktop NVIDIA GPU. The executor used SwiftShader on Linux. Phone dimensions, touch, safe-area insets, CPU throttling and browser preferences here were emulated. No physical phone, Safari, Firefox, human-operated screen reader, real user or production provider was used. Browser focus, status labels and accessibility assertions were exercised.

| Command | Exit | Independent result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` with the existing shared pnpm store on base and head | 0 / 0 | Pinned install in both isolated checkouts. |
| `pnpm verify` on head and `pnpm --filter web build` on base | 0 / 0 | The restricted Windows shell initially returned 1 on ancestor-directory access by esbuild in both checkouts. Both succeeded under the normal Windows account. Production browser checks started after those builds. |
| `pnpm --filter web test:training` | 0 | 54/54, 0 skipped. Monotonic start and stop, repeated edge, cancel, wall correction, +2/DNF scoring, original replay IDs, cursor expiry and switched/aborted receipt cases. |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0 | 804 gallery cases. |
| `node --test apps/web/tests/motion/unit.test.mjs` | 0 | 10/10, 0 skipped. The production model uses the exact forward and inverse sequences, ~3.5 turns/s and the specified hold. |
| `node apps/web/tests/motion/browser.test.mjs` | 1 | 13/14, 0 skipped. The Timer overflow case failed. The layout sweep confirmed up to 22 px of horizontal overflow in head in all four theme/locale combinations. Base was 0 px. The glow grew to 364 px from x = -22 to 342; the chip remained within x = 32 to 288. |
| `node apps/web/tests/web1.test.mjs` | 1 initially | 5/6, 0 skipped. The legacy fixture video playback wait timed out in the first group run. Targeted repeat passed 1/1 on head and base. A full head rerun passed 6/6, exit 0. |
| `node apps/web/tests/web2.test.mjs` | 0 | 11/11, 0 skipped. |
| `node apps/web/tests/web2-ui.test.mjs` | 0 | 9/9, 0 skipped. |
| `node apps/web/tests/training/browser.test.mjs` | 0 | 7/7, 0 skipped. First inspection frame, early release and arming, Space and touch, cancellation and one stop, decimal point, safe-area centering, quota retry, cold offline restart, expiry, and A/B delayed response. |
| `node apps/web/tests/training/be2-browser.test.mjs` | 1 initially | 1/2 on both unchanged full head runs, 0 skipped. The offline hold for Space timed out waiting for running. The unchanged full base run passed 2/2, exit 0. Targeted unchanged repeats passed the affected case on both revisions. Instrumented repeats passed on both revisions with focused, visible keyboard edges 343–357 ms apart. The intermittent offline input failure remains a release risk. The suite used the read-only build gate and synthetic HTTP identities. |
| `node apps/web/tests/post-drafts/browser.test.mjs` | 0 | 5/5, 0 skipped. Private draft expiry, logout, delayed callbacks, concurrent edits, quota, offline recovery and previews. |
| `node apps/web/tests/motion/record.mjs` | 0 | 24 sanitized WebM clips and 24 GIF renditions across light and dark, plus eight reduced-motion stills. Reviewed extracted frames against the founder gallery. The CSS cube has visible volume and actual layer turns, and the 24 px inline renderer is rounded. The login orbit and pause/resume were reproduced on the production route. |
| `node apps/web/tests/motion/measure.mjs` for base and head | 0 on six runs | Three sequential runs per checkout with matching browser, viewport 390 × 844 at DPR 3, disabled route cache and 4× CPU. Reversed base/head order in the second pair. |

The isolated Timer displayed the focus layout immediately through inspection, arming, early release and solve. The unchanged event handling reads a monotonic timestamp before state updates, fences a repeated stop, and preserves the wall clock for occurrence metadata. The PB test checked first attempt, tie, quota, retry and input cancellation. Independent probes saved a timed +2 attempt using its effective score (816 ms raw, 2.81 s shown) and a timed DNF with no chip. They also reproduced the repeat false positive and the video focus and cancellation defects. A follow-up capture recorded normal touch dismissal and focus return. Reload did not replay the celebration. The cold training and draft suites preserved original queue entries, rejected foreign access and dropped stale response effects after A/B. A live BE3 write integration, same-generation PB race at browser level and service-worker rollback exercise remain open.

The independent inline test used a paused browser clock. There was no cube at 399 ms, and a 24 px CSS cube appeared at 400 and 401 ms. The displayed cube could be solved within a 250 ms manual step. In a 971-point sweep of the underlying director, all exits were complete by 250.001 ms with a direct clock step. Observed maxima were 251, 252 and 256 ms when sampling at 1, 4 and 16 ms. Floating-point residuals and browser frame sampling explain the observed overage in these probes. The 258 and 266 ms bounds in the executor report do not establish a designed animation delay. The browser tests separately checked ready content during the visual exit, rapid cycles, hidden/visible, intersection, runtime reduced motion, WebGL failure fallback and release of mounted WebGL views. The module-wide frame scheduler and battery observer remain session-scoped.

The production route inventory and import audit excluded the motion fixtures and gallery. Downloaded login and training scripts and the offline shell passed the Three.js renderer checks. The opt-in WebGL chunk is served only by the isolated fixture in this scope. The production Next route inventory has no gallery or motion fixture.

### Size and timing

All sizes below are decimal kB. Route columns show CDP transfer and decoded body sizes. The shell column is the decoded script on disk.

| Surface | Base JS → Head JS | Base CSS → Head CSS | FCP medians for the three repeated runs, base → head |
| --- | --- | --- | --- |
| Login | 152.8 → 161.2 transfer and 494.5 → 515.5 decoded | 4.8 → 6.5 transfer and 18.8 → 25.7 decoded | 276, 208, 272 → 244, 232, 264 ms |
| Training | 159.1 → 168.2 transfer and 516.6 → 541.2 decoded | 7.2 → 8.9 transfer and 27.1 → 34.1 decoded | 140, 128, 124 → 124, 124, 136 ms |
| Offline shell | 258.253 → 282.472 decoded, +24.219 kB (+9.38%) | — | — |

Across three 4× CPU measurements, Timer intervals over 20 ms were 238/456 (52.2%), 310/422 (73.5%), 237/448 (52.9%) on base and 299/429 (69.7%), 280/443 (63.2%), 332/408 (81.4%) on head. The pooled proportions were 59.2% and 71.2%. The paired result changes sign under the reversed order and p95 ranges overlap. This is a frame-pacing concern to rerun on a target device. It does not show an elapsed timestamp error. Both revisions recorded zero idle rAF requests in three seconds, zero running non-clock animations and zero detected long tasks during the sampled solves. The login cube recorded zero intervals over 20 ms on base and one across the three head runs. The route size deltas were stable.

The coordinator did not approve or merge the implementation. The public GitHub list had no WEB-MOTION PR at lookup time. An authenticated GitHub UI or API is required to open the two draft PRs and establish PR CI.

## Risk and rollback

Keep the implementation branch pending and send fixes to the web executor. If a later reviewed integration is reverted, revert its merge through a PR and rebuild the web assets. Retain IndexedDB, local drafts, signed grants, pending queues, and browser storage. The existing service worker uses content-addressed shell assets. An already-offline installation keeps the shell it cached until the normal activation path runs after reconnection. Recheck the neutral cold route, five solves, same-owner replay and per-account status after the rollback. The rollback procedure was inspected; a deployed rollback was not exercised.

## Opus handoff

```text
Resume feat/web-motion at the reviewed head and keep fixes in that branch.
Read this independent review, the original packet and the founder decisions.
Use an isolated checkout and preserve the Timer input model, account-scoped
persistence, private drafts, worker, and existing test coverage.

Fix false PBs in repeat and replay paths using the saved record and the durable
previous regular-session best. Add overlapping same-account writes, quota retry,
first attempt, tie, +2, DNF, remount and immediate next solve cases.

Track the actual committed receipts by operation ID in sync. Cover an enqueue
during a held response, a lost acknowledgement, a conflict, expiry and an A/B
switch during the response. Map a partial or conflicted completion explicitly.

Fix the narrow PB layout at 320 px and 200% in both locales and themes. Trap focus
inside the open video and clear canceled drags, leaving native controls usable.
Apply economy to the real login and use the shared threshold and solved exit for
inline notices. Verify reduced-motion outcomes and cancellation on preference
changes. Keep zero-delay Timer entry and no animations during timing.

Reproduce and resolve the intermittent offline BE2 hold. Rerun the failed and added tests on a completed production build, then rerun
pnpm verify, all browser groups and the same-condition base comparison. Refresh
sanitized proof, give exit codes and provide the new head SHA for coordinator
review. Leave the delivery draft. Do not take on BE4, WEB4 or mobile experiments.
```
