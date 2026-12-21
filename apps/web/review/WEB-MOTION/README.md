# WEB-MOTION review and runbook

Base `46aa247d876dc956a18589366b4390fdd3afd9d8` · planning `cc08f6b6c8f1c9de27ac29ae502722d08b8338ed` · branch `feat/web-motion`.
This package turns the approved [Motion Design System](../../../../docs/design/motion/README.md) into production components in `packages/ui` and wires them into the screens that exist today. The [founder decisions](../../../../docs/design/motion/README.md#founder-decisions--2026-12-20) override the gallery alternatives. It does not change the training data contracts, the service worker or any GraphQL surface. Social screens do not exist yet, so their motion ships as reusable components with isolated fixtures.

## What runs where

| Layer | Files | Notes |
| --- | --- | --- |
| Motion core | `packages/ui/src/motion/*.ts` | Tokens, exact cube state model, `CubeDirector` timeline, springs, one shared frame loop, preferences, renderers |
| Cube renderers | `cube-dom.ts` (CSS 3D, default), `cube-flat.ts` (economy and poster), `cube-webgl.ts` (opt-in) | One renderer contract; fallback WebGL → CSS → flat → poster |
| React components | `cube.tsx`, `cube-loader.tsx`, `personal-best.tsx`, `motion-hooks.tsx` | `MotionCube`, `ActivityStatus`, `LoopingCube`, `PageLoader`, `PaginationLoader`, `Splash`, `PersonalBest` |
| Social primitives | `motion-gestures.tsx`, `motion-social.tsx`, `motion-social.css` | Not imported by any production route yet; WEB4 imports them with the feed |
| Styles | `motion.css` (imported by `styles.css`), touch feedback at the end of `styles.css` | CSS names follow [tokens.md](../../../../docs/design/motion/tokens.md) |
| Production wiring | `components/login-cube-renderer.ts`, `features/training/*` | Login cube, Timer save/sync states, PB moment, splash on training start |

Rules kept everywhere:

- The cube loader plays the Sune `R U R' U R U2 R'`, holds 320 ms and plays the exact inverse `R U2 R' U' R U' R'` at about 3.5 turns/s. The camera is fixed except for the splash and page loader orbit (24 s per turn).
- Nothing shows for work under 400 ms. When the work ends, the cube takes the shortest path back to solved within 250 ms, reversing a half-turned layer in place when that is shorter. There is no minimum display time.
- `prefers-reduced-motion` is read at runtime and on change, with no app setting. Reduced motion shows a still solved poster, a fade instead of movement and no glow.
- Economy mode (Save-Data, battery ≤ 20 % and not charging, or a median of the first 30 frames over 20 ms) switches every cube to the flat renderer. Timings stay the same.
- Cubes stop drawing when the tab is hidden, when they are off screen and after unmount. Work queued while hidden is drained, so the cube still lands solved.
- WebGL loads only where a route passes `CubePolicy.loadWebgl`. No production route does today, so Three.js is not in the login, Timer or offline bundles. Where it is used, it loads after first paint in idle time and every cube shares one context.
- Timer: digits and the clock never animate. No cube, glow or transition runs during inspection or solving. The PB celebration starts only after the attempt is committed locally, plays once per attempt, never on a tie or the first attempt, and any press or Space cancels it at once. Timer navigation in `SlidingPages` is instant.

## Catalog matrix

Essential items come from the [catalog](../../../../docs/design/motion/README.md#catalog). "Production" means a real screen in this build. "Fixture" means the isolated motion fixture (`tests/motion/fixture.tsx`, synthetic data, never shipped).

| Item | Where it runs | Interface | Tests | WEB4 binding |
| --- | --- | --- | --- | --- |
| Cube loader (Sune and inverse) | Production: login cube, `Notice` loading tone, Timer save and sync status. Fixture: sizes 20–160 px, CSS, flat and WebGL | `CubeDirector`, `MotionCube`, `LoopingCube` | Unit: loop correctness, tempo, every 10 ms exit point. Browser: thresholds, 71 exit points, rapid cancel, fallbacks | None |
| Splash | Production: training app while its state loads, flies into the toolbar brand mark. Fixture | `Splash({ready, target, label})` | Browser: appears after 400 ms, name and cube 40 px apart, input ends the exit | Mount once in the social app shell with the header mark as `target` |
| Page loading | Fixture | `PageLoader({active, label})` | Browser: thresholds, layouts | Feed, profile and lesson route loading |
| Inline loading | Production: Timer save status, `Notice` loading tone (`LoadingMark`, also under `UploadProgress`). Fixture | `ActivityStatus({state, label, size})`, `LoadingMark({active, icon})` | Browser: none under 400 ms, CSS cube after, lands within 250 ms; the exported `Notice`/`UploadProgress` at 300, 400 and 1500 ms | Any inline save (like, follow, comment send); short media processing |
| Pull to refresh | Fixture | `PullToRefresh({onRefresh, label, refreshingLabel})` | Browser: mouse, CDP touch, keyboard action, springs back under 72 px | Feed refresh; `onRefresh` returns the network promise |
| Feed pagination | Fixture | `PaginationLoader({active, label})` | Browser: layout | Sentinel under the last post |
| Video upload and processing | Fixture | `UploadCube({phase, label})` (no ready hop under reduced motion; a hop in flight stops when it turns on) | Browser: layouts, reduced still, no geometric motion under reduced motion | Composer upload progress from BE4 upload events |
| Success | Production: Timer save and sync. Fixture | `ActivityStatus state="done"` (last move, hop, check) | Browser: lands solved then check | Same component |
| Error | Production: Timer save and sync. Fixture | `ActivityStatus state="failed"` (jam 18°, spring back, icon) | Browser and unit: jam commits nothing | Same component |
| Reconnecting and sync | Production: Timer sync counted by committed receipts per operation ID over every operation the sync is accountable for (`syncTraining(..., onProgress)` reports `{done, conflicted, total}`). Fixture | `ActivityStatus progress={{done, total}}` | Unit: held response plus enqueue, late add, late stale edit, fenced pending edit, lost acknowledgement and replay, repeat, account switch. Browser: moves only on confirmation, lands solved; a conflict ends as an error with the count, also when another tab's late write is rejected | Feed or draft outbox progress |
| Touch feedback | Production: every `Button` | CSS `:active` 90 ms, `snappy` release | WEB1/WEB2-UI regressions | None |
| Double-tap like | Fixture | `DoubleTapLike` | Browser: likes once, never unlikes | Post media |
| Reactions | Fixture | `ReactionButton` (hold 350 ms, drag, release; ArrowUp, arrows, Enter, Escape) | Browser: hold-drag and keyboard | Reaction mutation |
| Animated counters | Fixture | `AnimatedCount`, `formatCount` (pt-BR "1.000", "12,4 mil") | Browser: accessible final value | Like and comment counts |
| Bookmark | Fixture | `BookmarkButton` + `Toast` (only when saving, ≥ 5 s) | Browser | Save mutation |
| Post appearing in the feed | Fixture | `NewPostEnter` | Browser: enters at the top after server confirmation | Feed insert on confirmed publish |
| Following / For you | Fixture | `SlidingPages variant="tabs"` (follows a horizontal drag, commits at 35 % or 0.5 px/ms) | Browser: drag, vertical drag ignored, keyboard | Feed tabs |
| Bottom navigation | Fixture | `SlidingPages variant="destinations"` with `instant` for the Timer | Browser: slide in bar order, Timer in 0 ms | App shell navigation; mark the Timer destination `instant` |
| Full-screen video | Fixture | `ExpandableVideo` (modal: page behind is `inert`, Tab cycles inside; grows from the card, drag or Escape to close, a cancelled drag settles back, focus returns) | Browser: Tab/Shift+Tab, inert page, native playback, CDP touch cancel and dismiss, Escape | Post video |
| Timer → composer | Fixture | `sharedTransition(update)` + `view-transition-name: cc-time-card` | Browser: the time card keeps its value | Share action on the Timer result |
| Personal best | Production: Timer after the transaction that inserts a regular attempt, judged on the committed records. Fixture | `PersonalBest({celebration})` | Unit: first, tie, repeat, +2, DNF, concurrent tab. Browser: first attempt, record, tie, failed save then retry, repeats, stale same-account tab, remount, the first Space after a record starts the timer, layouts | None |
| Login cube (UI-03) | Production: `/login` | `mountLoginCube` on the shared CSS renderer and director, flat without orbit under the shared economy policy | WEB1 6/6 (motion, pause, resume, fallback). Motion browser: none, Save-Data and low battery with reduced motion off | None |
| Open a profile (optional) | Not built | `sharedTransition` covers it | — | Shared avatar on profile open |
| Theme transition (optional) | Not built | — | — | The theme radios commit through a server action, so a cross-fade needs the toggle's future home in Settings |
| Lesson completion (optional) | Not built | `CubeDirector.run` + `ActivityStatus` cover the cube part | — | No lesson surface yet |

## Run locally

Use Node 24, pnpm 9.11.0, Google Chrome and ffmpeg (clips only). Build before the production checks. All suites pick free loopback ports.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter web test:training
node docs/design/motion/prototypes/check-sequences.mjs
node --test apps/web/tests/motion/unit.test.mjs
pnpm --filter web build
tools=$(mktemp -d)
evidence=$(mktemp -d)
npm install --prefix "$tools" --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/motion/browser.test.mjs "$tools" "$evidence/motion"
node apps/web/tests/web1.test.mjs "$tools" "$evidence"
node apps/web/tests/web2.test.mjs "$tools"
node apps/web/tests/web2-ui.test.mjs "$tools" "$evidence/web2-ui"
node apps/web/tests/training/browser.test.mjs "$tools" "$evidence"
node apps/web/tests/training/be2-browser.test.mjs "$tools" "$evidence"
node apps/web/tests/post-drafts/browser.test.mjs "$tools"
# Optional: clips and stills, and a cost comparison with another checkout.
node apps/web/tests/motion/record.mjs "$tools" "$evidence/clips"
node apps/web/tests/motion/measure.mjs "$tools" . "$evidence/head.json"
node apps/web/tests/motion/measure.mjs "$tools" ../base-checkout "$evidence/base.json"
# Timer only, alternating base and head each round; add --react-production for the shipped React build.
node apps/web/tests/motion/measure.mjs "$tools" . "$evidence/timer-head.json" --timer-only --react-production
```

To look at the fixtures by hand, run `node apps/web/tests/motion/server.mjs "$tools" 4180` and open `http://127.0.0.1:4180/`. Query options: `?lang=en`, `?theme=dark`, `?webgl=1`, `?splash`.

## Acceptance evidence

All runs used Linux (Ubuntu 24.04 container), Node 24.22.3, pnpm 9.11.0 and Chrome for Testing 158.0.8127.88, headless with SwiftShader (software GL). Phones, touch, landscape, reduced motion and CPU slowdown were emulated. **No physical Android or iOS device was used**, and Safari and Firefox were not run.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | Lockfile adds only `three@0.170.0` and `@types/three@0.169.0` to `packages/ui` |
| `pnpm verify` | 0 | Specs, harness, lint, types, tests and builds |
| `pnpm --filter web test:training` | 0 | 59/59 |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0 | 804 loader cases |
| Motion unit suite | 0 | 10/10, including every 10 ms exit point over two loops (≤ 258 ms, ≤ 7 moves) |
| Motion browser suite | 0 | 22/22 (list below) |
| WEB1 browser suite | 0 | 6/6, including the login cube motion, pause, resume and fallback |
| WEB2 browser suite | 0 | 11/11 |
| WEB2-UI browser suite | 0 | 9/9 |
| Training browser suite | 0 | 7/7 (TIMER-01–07, offline cold start, UI-01–04 regressions) |
| BE2 browser suite | 0 | 2/2 |
| Post-draft browser suite | 0 | 5/5 |

The motion browser suite drives time with a paused Playwright clock, so thresholds are exact:

- loader thresholds (nothing for 300 ms work, cube after 400 ms, solved within 266 ms of completion, error jam then icon)
- 47 interruption points across a full loop, worst landing within the 250 ms budget plus one frame
- 24 rapid start/finish cycles leave no scrambled or running cube
- reduced motion switched at runtime: poster, PB without glow, and back
- hidden tab and off-screen cubes stop drawing and resume
- renderer failure: no `preserve-3d` falls back to flat, no WebGL falls back to CSS
- WebGL is requested after the entry script, and extra cubes reuse the same context (probe plus one renderer)
- splash, sync progress, all social primitives with mouse, CDP touch and keyboard
- no horizontal overflow at 320, 390, 430 px, 844 × 390 landscape and 1440 px in both themes and locales, and at 200 % text
- the real Timer screen with the PB chip at 320 px, 390 px, landscape and 200 % text in both themes and locales, chip fully inside the viewport
- production bundles: no `WebGLRenderer` or `cube-webgl` in any script of `/login` or `/training`, nor in the offline shell
- Timer: no running animation and no cube during inspection and solving
- the shared `Notice` and `UploadProgress` below, at and above 400 ms, text released at once and a solved exit
- production login under Save-Data and low battery (flat, no orbit) and without economy (CSS 3D), pause and resume intact
- reduced motion: upload ready keeps check and label with no hop, and no entry or exit in the fixture moves geometry; a hop held mid-flight is cancelled when the preference turns on
- personal best: repeats, a stale same-account tab, remount and retry never celebrate
- sync: complete only with every receipt; a conflict is reported and kept
- sync: a write queued in a second tab of the same account during a held sync, then rejected, ends as a conflict ("1 of 2 confirmed. 1 in conflict"), never Sync complete
- the first Space hold after a timed personal best starts the timer

### Cost against the base

`measure.mjs` ran on the base checkout and on this branch with the same browser, a 390 × 844 phone profile at DPR 3 and caches disabled. Transfer is the compressed size on the wire from `next start`. First contentful paint is the median of three loads with a 4× CPU slowdown, and the whole measurement was repeated three times.

| Route | JS transfer (decoded) base → head | CSS transfer (decoded) base → head | FCP median, three repeats base → head |
| --- | --- | --- | --- |
| `/login` | 152.8 KB (494.5) → 161.2 KB (515.5), +8.4 KB | 4.8 KB (18.8) → 6.5 KB (25.7), +1.6 KB | 128, 132, 136 ms → 128, 128, 144 ms |
| `/training` | 159.1 KB (516.6) → 168.2 KB (541.2), +9.2 KB | 7.2 KB (27.1) → 8.9 KB (34.1), +1.7 KB | 92, 100, 120 ms → 96, 104, 100 ms |
| Offline shell `offline-training.js` (decoded) | 258.3 KB → 282.5 KB, +24.2 KB | | |

The opt-in WebGL chunk (Three.js) is 480 KB decoded, 123 KB gzip, and is fetched only by a surface that provides `CubePolicy.loadWebgl` (only the fixture today).

| Frame pacing | Base | Head |
| --- | --- | --- |
| Login cube, 3 s, 4× CPU | median 16.7 ms, p95 16.7, 0 frames over 20 ms, 0 long tasks | median 16.7 ms, p95 16.8, 0 over 20 ms, 0 long tasks |
| Timer idle, frame callbacks requested in 3 s | 0 | 0 |
| Running animations while solving | 0 | 0 |

Idle screens request no frames: the shared loop stops as soon as no cube is busy.

#### Timer running at 4× CPU, re-measured after review

The first comparison (above, three repeats, base first) pooled 59.2 % of frames over 20 ms on base against 71.2 % on head. It was re-run in the same conditions with the order alternated each round (`measure.mjs --timer-only`, same browser, phone profile at DPR 3, three solves × 3 s per run, inspection off). Each cell is frames over 20 ms / frames for the three solves, then the share. Main-thread task time is the sum over the three 3 s windows, from `Performance.getMetrics`. Precision counts saved raw times equal to `floor(stop keydown − start keyup)` from the event timestamps.

The training harness bundles React in **development** mode. A CPU profile of a running solve shows `jsx`/`jsxs`, `createTask` and the dev validators taking most of the time on both builds, and the main thread is busy about 2.95 s of every 3 s window at 4× CPU. Frame pacing is therefore saturated, and the share of slow frames swings with small differences in per-frame work and with scheduling:

| Round | Order | Base | Head | Head / base | Task ms base / head | Precision base · head |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | base→head | 39/504 (7.7%) | 92/455 (20.2%) | 2.61 | 8856 / 8929 | 3/3 · 3/3 |
| 2 | head→base | 97/446 (21.7%) | 62/466 (13.3%) | 0.61 | 8876 / 8907 | 3/3 · 3/3 |
| 3 | base→head | 51/495 (10.3%) | 48/497 (9.7%) | 0.94 | 8851 / 8861 | 3/3 · 3/3 |
| 4 | head→base | 93/453 (20.5%) | 107/439 (24.4%) | 1.19 | 8932 / 8948 | 3/3 · 3/3 |
| 5 | base→head | 93/448 (20.8%) | 149/388 (38.4%) | 1.85 | 8873 / 8909 | 3/3 · 3/3 |
| 6 | head→base | 110/426 (25.8%) | 131/397 (33.0%) | 1.28 | 8930 / 8897 | 3/3 · 3/3 |

Pooled: base 483/2772 (17.4 %), head 589/2642 (22.3 %). Head was worse in 4 of 6 rounds and better in 2; the round ratio ran from 0.61 to 2.61.

With `--react-production` (the same harness entry bundled with `NODE_ENV=production`, as the app ships it):

| Round | Order | Base | Head | Head / base | Task ms base / head | Precision base · head |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | base→head | 0/540 (0.0%) | 0/541 (0.0%) | n/a | 2749 / 2464 | 3/3 · 3/3 |
| 2 | head→base | 0/540 (0.0%) | 0/541 (0.0%) | n/a | 2368 / 2405 | 3/3 · 3/3 |
| 3 | base→head | 0/540 (0.0%) | 0/540 (0.0%) | n/a | 2528 / 2729 | 3/3 · 3/3 |
| 4 | head→base | 0/540 (0.0%) | 0/540 (0.0%) | n/a | 2419 / 2986 | 3/3 · 3/3 |
| 5 | base→head | 0/541 (0.0%) | 0/540 (0.0%) | n/a | 2359 / 2488 | 3/3 · 3/3 |
| 6 | head→base | 0/540 (0.0%) | 0/542 (0.0%) | n/a | 2384 / 2877 | 3/3 · 3/3 |

Pooled: 0/3241 frames over 20 ms on base and 0/3244 on head, p95 16.7 ms on both. Head spends more main-thread time while a solve runs: 15.9 s against 14.8 s over the 18 windows, about +8 % or +63 ms per 3 s window. That is the extra per-frame render of the save status and personal-best components (the Timer input model re-renders the screen every frame, unchanged). A second projection of the records per frame was removed in `ef2234e`. Precision held in every run of both builds, 36/36 solves on each: each saved raw time equals the difference of the event timestamps, so no loss of precision was observed. Raw JSON, per-solve data and both CPU profiles are in the evidence bundle under `review-fixes/timer/`.

### Clips and stills

Real-time clips (360 px GIF and cropped WebM) are in the evidence bundle delivered with the report, recorded by `record.mjs` from the fixtures, the training harness Timer and the production `/login`. Each exists in light and dark: `loader-sune`, `inline-success-error`, `sync`, `page-pagination`, `splash`, `upload`, `pb-fixture`, `social`, `navigation`, `moments`, `timer-pb` and `login-cube`. Reduced-motion stills: `reduced-login`, `reduced-cubes`, `reduced-inline`, `reduced-pb`. Stills for the review fixes are in `review-fixes/stills/` of the bundle. Layout stills from the browser suite cover the fixture at 390 and 1440 px and the Timer PB at 320 px, landscape and 200 % text. They are not committed, to keep the repository small; the commands above regenerate them.

## Review fixes (review of `fb30fce`)

Each finding was reproduced against `fb30fce` first; every regression test below fails there and passes on this branch.

| Finding | Fix | Regression tests (failure on `fb30fce`) | Evidence |
| --- | --- | --- | --- |
| P1 · false personal best on a repeat session or from a stale same-account tab | `newPersonalBest` judges only a regular attempt against the committed records returned by the transaction, and only when that transaction inserted it (`8335d4b`) | Unit: first, tie, repeat, +2, DNF, concurrent save. Browser: repeats, stale tab, remount, retry ("a repeat attempt is not a personal best 1 !== 0") | `timer-pb-*` stills |
| P1 · sync progress counted by queue length; a conflict ended as "Sync complete" | Progress counts committed receipts by operation ID among the operations queued at the start; conflicts are counted apart. "Complete" needs every receipt; otherwise a partial or conflict error with counts (`6d9b101`) | Unit: held response plus enqueue (was 0/1), conflict, lost acknowledgement, account switch. Browser: conflict reported and kept | `sync-conflict-en.png` |
| P1 · PB glow overflowed 19–22 px at 320 px with 200 % text | Glow sized `min(364px, 100%)` with keyframes that end at scale 1; chip wraps inside the column (`20ba2a8`) | Browser: overflow sampled every frame for 1 s while a new PB enters at 320 px, landscape and 200 % text ("320x700 light pt-BR overflow") | `timer-pb-320-text-200-{light,dark}.png` |
| P2 · full-screen video without a focus trap; a cancelled touch drag left the sheet translated | Page behind is `inert`, Tab cycles inside the dialog; `pointercancel` and lost capture settle the sheet back; drags skip the native controls band (`76d8d49`) | Browser: Tab and Shift+Tab, inert page, native `play()`, CDP touch cancel then a full drag, Escape | `video-modal-focus-trapped.png` |
| P2 · production login ignored economy | The login adapter reads the shared policy: flat cube without orbit under Save-Data, low battery or a slow first second, remount on change (`94287dc`) | Production browser: none, Save-Data, low battery with reduced motion off; pause and resume ("saveData: CSS 3D rig") | `login-economy-{saveData,lowBattery}.png` |
| P2 · shared Notice mounted the cube at once | `LoadingMark` shares the loader presence: nothing for 400 ms, then the mini cube, solved exit within 250 ms (`ee9bde9`) | Browser: exported `Notice`/`UploadProgress` at 300, 400 and 1500 ms | `notice-200ms-no-cube.png`, `notice-600ms-cube.png`, `notice-ready.png` |
| P2 · UploadCube ready hopped under reduced motion | No hop when reduced; a hop in flight (UploadCube and `ActivityStatus`) is cancelled when the preference turns on (`dcf1058`) | Browser: under reduced motion no entry or exit in the fixture moves geometry (upload, inline, sync, Notice, PB, page, pagination, splash, like, count, toast, new post, video); a hop held mid-flight is cancelled | `reduced-upload-ready.png` |

### Intermittent BE2 offline hold

`be2-browser.test.mjs` failed in 4 of 6 clean uninstrumented runs before the fix ("waiting for `[data-phase="running"]`"). An instrumented copy logged every Space edge, its `defaultPrevented`, the focus, the pad phase and the status texts. The first divergence came right after a timed solve that set a personal best: the next Space keydown reached the page with focus on the pad, a scramble ready and the timer enabled, yet it was **not prevented** and no hold began; the celebration ended on that same keydown, and the release was ignored.

- Test sync race: no. Each step waited for the saved status and a fresh scramble, and the timer was enabled when the key arrived.
- Offline shell startup: no. The shell was served by the worker, enrollment and four earlier holds in the same page had worked.
- Space handling: yes, a real defect from this package. The celebration ended on a passive window `keydown` listener. Once any render followed the celebration (a timed solve always renders a new scramble), that listener ran before the timer's Space handler. Its state update flushed synchronously, the Timer input effect re-attached its listeners mid-dispatch, and the removed handler never saw the key. A user's first Space after a record was dropped.

Fix (`ff8b80f`): the celebration ends from the timer's own state (any hold, inspection or solve); no extra listener competes with the Timer input model, which is unchanged. A motion browser test reproduces it deterministically (3/3 failures before, 3/3 passes after). The BE2 suite then passed 10/10 clean uninstrumented runs, plus the full-suite run. Whether a given BE2 run sets a record depends on the solve times, so the deterministic test is the guard. Logs are under `review-fixes/be2/`.

### Late writes during a running sync (retest of `0219aaf`)

The retest found one P1 still open. Two tabs of account A: 8.00 is synced, the server revision moves on, a new attempt syncs with its response held, and the second tab edits 8.00. On release the new attempt was acknowledged, the late edit was sent and rejected with `STALE_REVISION`, it stayed queued with no receipt, and the first tab still said `Sync complete`.

Cause: the outcome tracked only the operations queued when the sync started, while the sync loop kept sending operations queued later. A late rejection belonged to no tracked operation.

Strategy: count everything the sync sends. Each operation joins the tracked set before it is sent, including operations queued after the sync started by this or another tab, and whatever is still queued when the sync ends (fenced behind a conflict or its parent) joins as pending. Done still needs a committed receipt by operation ID and conflicted a recorded rejection; nothing is discarded, no receipt is inferred and queue length is not used. The total can grow while a sync runs, and the terminal status says what happened: complete only when every tracked operation has a receipt, otherwise the partial or conflict message with counts. Transactions, replay, account isolation, account switch, expiry and the PT-BR/English messages are unchanged.

| Check | Before (`0219aaf`) | After |
| --- | --- | --- |
| Two-tab late conflict, motion browser | Fails: outcome `done`, status `Sync complete`, 3 receipts, 1 queued `UPDATE` with `STALE_REVISION` | Passes: `1 of 2 confirmed. 1 in conflict, kept for review.`, same receipts and queue, no success check |
| Unit: late add, late stale edit, fenced pending edit, late lost response with replay and an idempotent repeat | 3 tests fail | 59/59 |
| Training browser TIMER-05/07 with the exact `Syncing…` text | Times out before the A/B switch (exit 1) | Waits for `Syncing… · 0 of 3 confirmed`; 7/7 with the hold, B isolation, original A queue and replay assertions unchanged |

Full run at `9ecf0ff` after a production build, all exit 0 with no skipped tests: `pnpm verify`, `test:training` 59/59, check-sequences, motion unit 10/10, motion browser 22/22, training browser 7/7, BE2 2/2, post-drafts 5/5, WEB1 6/6, WEB2 11/11, WEB2-UI 9/9. Sanitized evidence (status text, receipt count, queue kinds and expected revisions, rejection codes) is in `review-fixes-2/` of the bundle.

## Decisions and limits

- Production cubes use the CSS 3D renderer. It needs no WebGL context, costs nothing to load and matched the gallery at 20–110 px. WebGL is kept for large opt-in surfaces.
- The first attempt in a session with no earlier best never celebrates; there is nothing to beat. Repeat-session attempts, ties, +2 that do not beat the best, DNF and replays never celebrate.
- Sync says "Sync complete" only when every operation it was accountable for (queued at the start, sent during the run, or still queued at the end) has a committed receipt; conflicted operations stay queued for review. Two tabs of one account share the queue, so the tab that syncs reports the other tab's late writes too.
- The splash exit compresses the settle to the 250 ms exit budget instead of the gallery's 360 ms.
- Profile open, theme transition and lesson completion are optional and not built (see the matrix).
- The Timer frame comparison uses the training harness (React in development by default; `--react-production` for the shipped mode), not the production `/training` route with a real identity.
- Physical devices, Safari, Firefox and real GPUs were not measured. SwiftShader inflates WebGL cost: in headless runs without a paused clock, the economy frame budget switches the fixture to flat cubes, which is the intended behaviour on slow devices.

## Rollback

Revert the branch's commits through the coordinator's integration PR. No storage, schema, queue, service-worker or contract changes are involved: IndexedDB, pending records, drafts and grants are untouched, and `syncTraining` only gained an optional progress callback. The offline shell is content-addressed (`/training-assets/shell-<hash>/`), so the reverted build publishes the previous shell and `training-worker.js` swaps caches on activation as in any release. Devices that stay offline keep the shell they have until they reconnect, and their queued attempts sync normally with either build.
