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
| Inline loading | Production: Timer save status, `Notice` loading tone. Fixture | `ActivityStatus({state, label, size})` | Browser: none under 400 ms, CSS cube after, lands within 250 ms | Any inline save (like, follow, comment send) |
| Pull to refresh | Fixture | `PullToRefresh({onRefresh, label, refreshingLabel})` | Browser: mouse, CDP touch, keyboard action, springs back under 72 px | Feed refresh; `onRefresh` returns the network promise |
| Feed pagination | Fixture | `PaginationLoader({active, label})` | Browser: layout | Sentinel under the last post |
| Video upload and processing | Fixture | `UploadCube({phase, label})` | Browser: layouts, reduced still | Composer upload progress from BE4 upload events |
| Success | Production: Timer save and sync. Fixture | `ActivityStatus state="done"` (last move, hop, check) | Browser: lands solved then check | Same component |
| Error | Production: Timer save and sync. Fixture | `ActivityStatus state="failed"` (jam 18°, spring back, icon) | Browser and unit: jam commits nothing | Same component |
| Reconnecting and sync | Production: Timer sync with real confirmed counts (`syncTraining(..., onProgress)`). Fixture | `ActivityStatus progress={{done, total}}` | Browser: moves only on confirmation, lands solved | Feed or draft outbox progress |
| Touch feedback | Production: every `Button` | CSS `:active` 90 ms, `snappy` release | WEB1/WEB2-UI regressions | None |
| Double-tap like | Fixture | `DoubleTapLike` | Browser: likes once, never unlikes | Post media |
| Reactions | Fixture | `ReactionButton` (hold 350 ms, drag, release; ArrowUp, arrows, Enter, Escape) | Browser: hold-drag and keyboard | Reaction mutation |
| Animated counters | Fixture | `AnimatedCount`, `formatCount` (pt-BR "1.000", "12,4 mil") | Browser: accessible final value | Like and comment counts |
| Bookmark | Fixture | `BookmarkButton` + `Toast` (only when saving, ≥ 5 s) | Browser | Save mutation |
| Post appearing in the feed | Fixture | `NewPostEnter` | Browser: enters at the top after server confirmation | Feed insert on confirmed publish |
| Following / For you | Fixture | `SlidingPages variant="tabs"` (follows a horizontal drag, commits at 35 % or 0.5 px/ms) | Browser: drag, vertical drag ignored, keyboard | Feed tabs |
| Bottom navigation | Fixture | `SlidingPages variant="destinations"` with `instant` for the Timer | Browser: slide in bar order, Timer in 0 ms | App shell navigation; mark the Timer destination `instant` |
| Full-screen video | Fixture | `ExpandableVideo` (grows from the card, drag or Escape to close, focus returns) | Browser: focus and Escape | Post video |
| Timer → composer | Fixture | `sharedTransition(update)` + `view-transition-name: cc-time-card` | Browser: the time card keeps its value | Share action on the Timer result |
| Personal best | Production: Timer after a successful local save. Fixture | `PersonalBest({celebration})` | Browser: first attempt, record, tie, failed save then retry, Space cancels, layouts | None |
| Login cube (UI-03) | Production: `/login` | `mountLoginCube` on the shared CSS renderer and director | WEB1 6/6 (motion, pause, resume, fallback) | None |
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
```

To look at the fixtures by hand, run `node apps/web/tests/motion/server.mjs "$tools" 4180` and open `http://127.0.0.1:4180/`. Query options: `?lang=en`, `?theme=dark`, `?webgl=1`, `?splash`.

## Acceptance evidence

All runs used Linux (Ubuntu 24.04 container), Node 24.22.3, pnpm 9.11.0 and Chrome for Testing 158.0.8127.88, headless with SwiftShader (software GL). Phones, touch, landscape, reduced motion and CPU slowdown were emulated. **No physical Android or iOS device was used**, and Safari and Firefox were not run.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | Lockfile adds only `three@0.170.0` and `@types/three@0.169.0` to `packages/ui` |
| `pnpm verify` | 0 | Specs, harness, lint, types, tests and builds |
| `pnpm --filter web test:training` | 0 | 54/54 |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0 | 804 loader cases |
| Motion unit suite | 0 | 10/10, including every 10 ms exit point over two loops (≤ 258 ms, ≤ 7 moves) |
| Motion browser suite | 0 | 14/14 (list below) |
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
| Timer running, three solves × 3 s at 4× CPU, three repeats (frames over 20 ms / frames) | 150/393, 177/368, 158/387 | 180/363, 154/394, 177/365 |
| Running animations while solving | 0 | 0 |

The running Timer drops the same share of frames on both builds at 4× CPU in software rendering, with no long tasks, so the change is within run-to-run noise. Timer precision itself is covered by the unchanged TIMER-01–07 and UI-01–04 suites. Idle screens request no frames: the shared loop stops as soon as no cube is busy.

### Clips and stills

Real-time clips (360 px GIF and cropped WebM) are in the evidence bundle delivered with the report, recorded by `record.mjs` from the fixtures, the training harness Timer and the production `/login`. Each exists in light and dark: `loader-sune`, `inline-success-error`, `sync`, `page-pagination`, `splash`, `upload`, `pb-fixture`, `social`, `navigation`, `moments`, `timer-pb` and `login-cube`. Reduced-motion stills: `reduced-login`, `reduced-cubes`, `reduced-inline`, `reduced-pb`. Layout stills from the browser suite cover the fixture at 390 and 1440 px and the Timer PB at 320 px, landscape and 200 % text. They are not committed, to keep the repository small; the commands above regenerate them.

## Decisions and limits

- Production cubes use the CSS 3D renderer. It needs no WebGL context, costs nothing to load and matched the gallery at 20–110 px. WebGL is kept for large opt-in surfaces.
- The first attempt in a session with no earlier best never celebrates; there is nothing to beat.
- The splash exit compresses the settle to the 250 ms exit budget instead of the gallery's 360 ms.
- Profile open, theme transition and lesson completion are optional and not built (see the matrix).
- Physical devices, Safari, Firefox and real GPUs were not measured. SwiftShader inflates WebGL cost: in headless runs without a paused clock, the economy frame budget switches the fixture to flat cubes, which is the intended behaviour on slow devices.

## Rollback

Revert the branch's commits through the coordinator's integration PR. No storage, schema, queue, service-worker or contract changes are involved: IndexedDB, pending records, drafts and grants are untouched, and `syncTraining` only gained an optional progress callback. The offline shell is content-addressed (`/training-assets/shell-<hash>/`), so the reverted build publishes the previous shell and `training-worker.js` swaps caches on activation as in any release. Devices that stay offline keep the shell they have until they reconnect, and their queued attempts sync normally with either build.
