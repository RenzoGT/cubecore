# LEARN-3D · 3D cube and first lesson

Task: LEARN-3D, first isolated slice of LEARN-01 to LEARN-06 (`specs/learning/README.md`).
Branch `feat/sune-player`, base `13ae4f7dbd5b3f1107df2aeb222c8816a28593da`. Planning was read at `60cb5b3f7251d2d25ab2238734317df226b0bc1b` and not merged.
Head: the commit that adds this file. Run `git log -1 feat/sune-player` and compare it with the head in the handoff.

Status: delivered for independent review. Nothing is mounted in a product route, merged or deployed.

## What it is

- A Learn screen for the Sune (OLL 27) with a 3×3 cube drawn by our own WebGL 2 renderer: rounded pieces and stickers, visible gaps, the six instructional colors and soft reflections.
- Controls: play, pause, replay, previous, next, start, a scrubber, one button per move and three speeds. `U2` is a single step everywhere.
- The view turns by drag, by button or by keyboard. It never changes the cube state.
- The same steps as drawings, from the same state and camera math, when WebGL or the renderer is unavailable.
- A practice brief that hands a typed intent to the host, and a return that asks for access again.

The turn logic is the existing `@repo/ui/motion/cube-model`. The unit tests check it against the reviewed 54-facelet fixture and, independently, against `cubing.js`. `cubing.js` is not shipped with the lesson because it would add about 68 KB gzip for logic that is already in the repository. `three` is a dependency of `@repo/ui` only, and using it here would have needed a manifest change and about 123 KB gzip.

## Preview

Use Node 24 and pnpm 9.11.0 from the repository root:

```sh
pnpm install --frozen-lockfile
node apps/web/tests/learning/server.mjs
```

Open <http://127.0.0.1:4173>. The server binds to loopback only. Pass another port as the first argument if 4173 is busy. Use a phone-sized viewport (390×844) in the browser's device mode.

URL options, which can be combined:

| Option                | Effect                                             |
| --------------------- | -------------------------------------------------- |
| `at=post`             | Starts on the simulated post                       |
| `locale=en`           | English. Portuguese is the default                 |
| `theme=light`, `dark` | Fixes the theme. The system setting is the default |
| `step=5`              | Opens after that many moves                        |
| `webgl=off`           | Uses the drawings                                  |
| `clean`               | Hides the demo panel                               |

The panel **Controles da demonstração** (Demo controls) at the end of each page changes language and theme and simulates offline, a withdrawn lesson, a revoked post, no 3D and a lost 3D context.

## Screens and click flows

| Screen                   | How to get there                                                                                                                          | Expected result                                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lesson from a post       | Open `/?at=post`, choose **Abrir a aula Sune**                                                                                            | The Sune opens on its start pattern, with yellow up, orange in front and blue on the right                                                                  |
| Playback                 | Choose **Reproduzir**, then **Pausar** in the middle of a turn. Choose **Próximo movimento** and **Movimento anterior**. Change the speed | The layer freezes where it was. Next and previous always finish on a whole step. Seven steps end with **Caso resolvido** and the button becomes **Repetir** |
| `U2`                     | Choose **U2** in the strip                                                                                                                | One step, 6 of 7, with the text "Gire 180°. Conta como um movimento só."                                                                                    |
| Orbit                    | Drag the cube with touch or mouse. Choose **Girar a vista 90°**, then **Restaurar a vista**                                               | Only the view moves. The step and the colors stay                                                                                                           |
| Keyboard                 | Tab to the cube. Use the arrows, Space, Home, End and Shift with the arrows                                                               | Moves, playback, start, end and orbit, with visible focus                                                                                                   |
| Practice brief           | Choose **Praticar este caso**. Optionally choose **Ver a solução**                                                                        | Start pattern, setup moves and hidden solution. Revealing it marks the drill as assisted                                                                    |
| Drill intent             | Choose **Começar treino**                                                                                                                 | A simulated Timer shows the received intent. **Registrar uma repetição simulada** raises only the demo's drill count. 3×3 solves and bests stay at 0        |
| Regular 3×3              | On the brief, choose **Treinar 3×3 normal**                                                                                               | The intent carries only the event. No setup, lesson or post goes with it                                                                                    |
| Return, post revoked     | From the simulated Timer, turn on **Publicação revogada**, choose **Voltar para a aula**                                                  | The lesson reopens on the same step. The link to the post is replaced by a notice                                                                           |
| Return, lesson withdrawn | Record a repetition, turn on **Aula retirada**, choose **Voltar para a aula**                                                             | **Aula indisponível**. No lesson content stays on screen. The line about drills kept on this device remains                                                 |
| Return, offline          | Turn on **Sem conexão**, choose **Voltar para a aula**. Turn it off and choose **Tentar de novo**                                         | **Você está sem conexão**, then the lesson on the same visit                                                                                                |
| No 3D                    | Open `/?webgl=off`, or turn on **Desligar o cubo 3D**                                                                                     | A drawing with an arrow for the next move. Every control and practice still work. **Ver todos os passos em desenhos** lists all eight states                |
| Lost 3D context          | Choose **Simular perda de contexto 3D**                                                                                                   | The drawing of the same step and **Tentar o 3D de novo**                                                                                                    |
| Reduced motion           | Turn on reduced motion in the system, or emulate `prefers-reduced-motion` in DevTools                                                     | Moves jump between steps without animation. Play becomes **Avançar um movimento**                                                                           |

### Real and simulated

- **Real:** the lesson screen, player, renderer, drawings, state checks and intents, exactly as WEB5 would import them.
- **Simulated, in memory only:** the post, its author, access answers, revocation, the Timer page and the drill count. A reload clears them.
- The Sune notation and its eight states come from `docs/architecture/fixtures/sune-facelets.json`. The lesson texts in both languages are fixtures and have not had an editorial review.
- The demo makes no request outside the loopback server and writes nothing to browser storage. A test checks both.

## Acceptance

| ID       | Status in this slice                                                                                     | Left for integration                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| LEARN-01 | Both languages share one case, locale and grip text are shown, and a language change keeps the step      | Opening from a real tagged post                                                         |
| LEARN-02 | All 54 facelets match at the eight boundaries, forward and back, in state and in rendered pixels         | None                                                                                    |
| LEARN-03 | Orbit, reset, theme and speed keep the step and the colors                                               | Physical devices                                                                        |
| LEARN-04 | Without WebGL, with a lost context or with reduced motion, notation, drawings and practice remain        | Screen reader pass                                                                      |
| LEARN-05 | The drill and regular intents are separate types and the regular one carries nothing from the lesson     | Drill storage, its separation from PBs and the new scramble belong to Training and WEB5 |
| LEARN-06 | Access is asked again on every return. Offline, withdrawn and revoked are covered with simulated answers | The real authorization, local history and catalog                                       |

## API for WEB5

Import from `apps/web/features/learning/index.ts`, and import `features/learning/learning.css` once in the route that shows the lesson. The styles use the existing `@repo/ui` tokens and are scoped to `.learn-*`.

```tsx
<LessonScreen
  lessonId="333-oll-sune"
  revision={1}
  locale="pt-BR"
  originPostId={postId}
  source={source}
  initialStep={step}
  localDrills={count}
  onBack={goBack}
  onOpenPost={openPost}
  onPractice={(intent, { step }) => startPractice(intent, step)}
/>
```

| Prop                                  | Contract                                                                                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source.load(request, signal)`        | Must authorize on every call. Answers `available`, `gone`, `offline` or `failed`. A rejection counts as `failed`. Keep the object stable between renders, because a new one loads again |
| `available.originPostId`              | The post the viewer may still open, or `null` when it is revoked. Return `null` rather than an error                                                                                    |
| `gone`                                | One answer for withdrawn, revoked and unknown lessons, so the screen cannot reveal which one happened                                                                                   |
| `onPractice(intent, { step })`        | `drill` carries lesson, revision, variant, setup, orientation, assisted and origin. `regular` carries only the event. Keep `step` and pass it back as `initialStep`                     |
| `localDrills`                         | Count of drills kept on this device. It is shown even when the lesson is gone                                                                                                           |
| `renderer`, `loadRenderer`, `onStage` | `renderer="diagram"` skips 3D. The other two exist for tests and diagnostics                                                                                                            |

Rules the host must keep:

- Treat `intent.originPostId` as a hint. Authorize it again before linking to it.
- A `regular` intent must ask the Timer for a new scramble.
- Import the lesson only in its own route. The renderer is a dynamic import inside the lesson and loads after the first drawing is on screen. A unit test fails if anything outside this feature and its tests imports it.
- `CubeDiagram` renders on the server without a browser. `prepareLesson` throws `LessonError` for a lesson that does not reach its goal, so it can also check content before publication.

The accepted content is limited on purpose: outer turns of a 3×3, up to 40 moves, plain text, and the goal `exact-solved`. Anything else is rejected before it is drawn.

## Cost and performance

From `measurements.json`, minified production build, without React:

| Part                                  | Raw       | Gzip     | When                    |
| ------------------------------------- | --------- | -------- | ----------------------- |
| Lesson, player and drawings           | 28.7 KB   | 11.5 KB  | Lesson route            |
| Chunk shared with the renderer        | 3.4 KB    | 1.8 KB   | Lesson route            |
| Styles                                | 8.0 KB    | 2.2 KB   | Lesson route            |
| WebGL renderer                        | 6.7 KB    | 3.0 KB   | After the first drawing |
| _Not used:_ `@repo/ui` Three renderer | 481.4 KB  | 122.7 KB |                         |
| _Not used:_ `cubing/twisty`           | 1002.9 KB | 238.5 KB |                         |
| _Not used:_ `cubing` alg and puzzles  | 365.2 KB  | 68.3 KB  |                         |

- The first drawing appears about 108 ms after navigation on loopback, and the 3D cube about 64 ms later.
- The scene is two instanced draw calls and about 59 thousand triangles. Nothing is drawn while the cube is still.
- Submitting a frame takes 0.2 ms of JavaScript. A complete frame took about 76 ms at 568×568 in this container, which has 4 CPUs and no GPU and draws in software. **That number says nothing about a phone.** Frame rate on a real GPU has not been measured.
- The pixel ratio is capped at 2 and drops to 1 if the median frame is slower than 34 ms.
- The heap grew by 227, 289 and 378 KB after 20, 40 and 60 visits. Growth slows down but does not stop inside that window. One canvas and one live context remain after 20 visits.

Measure again with `node apps/web/tests/learning/measure.mjs <tools>`.

## Captures

In `captures/`, each as `-light` and `-dark`. Phone captures are 390×844 at 2x.

| File                | Shows                                                 |
| ------------------- | ----------------------------------------------------- |
| `lesson-*.webm`     | About 12 s: playback, orbit, reset, steps back, brief |
| `lesson-*.png`      | The lesson on its start pattern                       |
| `turning-*.png`     | Paused in the middle of `U2`                          |
| `practice-*.png`    | Practice brief                                        |
| `revoked-*.png`     | Lesson unavailable                                    |
| `drawings-*.png`    | All steps as drawings, without 3D                     |
| `english-320-*.png` | English at 320 px                                     |
| `desktop-*.png`     | Wide layout                                           |

They were taken with Mesa's lavapipe software driver: `CHROMIUM_WEBGL_RENDERER=lavapipe node apps/web/tests/learning/capture.mjs <tools> <out> <ffmpeg>`. PNGs were reduced to 256 colors, so smooth gradients may show slight banding that the product does not have. Chromium's default SwiftShader driver leaves a few dark pinholes along sticker edges. They almost disappear with lavapipe, so they are treated as an effect of that driver. A real GPU still has to confirm it.

## Checks

`<tools>` is a directory outside the repository with `playwright` and `axe-core` installed. No manifest or lockfile changed.

| Command                                                 | Result                                      |
| ------------------------------------------------------- | ------------------------------------------- |
| `node --test apps/web/tests/learning/unit.test.mjs`     | 20 pass, 0 fail                             |
| `node apps/web/tests/learning/browser.test.mjs <tools>` | 27 pass, 0 fail (Chromium 159, SwiftShader) |
| `pnpm verify`                                           | Exit 0                                      |

The browser suite covers pixels against the fixture, interrupted turns, touch, mouse, keyboard, a cancelled touch, reduced motion, context loss and recovery, release after 20 visits, a renderer that arrives late, hidden tabs, access changes, layouts at 320, 390, 430 and desktop, 200% text and axe in both themes.

One browser test (touch and mouse orbit) failed once in an earlier run on a loaded machine, because it waited a fixed 600 ms. It now waits for the cube to be still, and passed three simultaneous runs before the final one.

Not run:

- `go test` and `go vet` in `services/api`: this branch has no Go change.
- The WEB1, WEB2, motion, feed and training browser suites: no file they use changed.
- Physical devices, a real GPU, Safari, Firefox and screen readers. The founder's device test is planned for 80 to 90% of the MVP.

## Limits and open questions

1. **Lesson ID.** The architecture and this slice use the slug `333-oll-sune`. The WEB4-DRAFT store requires a UUID. WEB5 and BE5 need one decision before binding.
2. **Offline return.** The lesson stays closed until access is confirmed, even if it was open a moment ago. Showing a saved revision offline needs a product rule first.
3. **Editorial review.** The texts in both languages need a cuber's review before publication.
4. Touch that starts on the cube turns it and does not scroll the page. The margins around the cube still scroll.
5. If the renderer chunk fails to download, some browsers cache the failure. **Tentar o 3D de novo** may then need a reload. The drawings keep working.
6. Not in this slice: catalog, bookmarks, full screen, bottom navigation, alternative algorithms, finger tricks, video, wide or slice turns, rotations and other puzzles.
7. No PWA installation or worker change.

## Rollback

Revert the single commit, or delete `apps/web/features/learning/`, `apps/web/tests/learning/` and `apps/web/review/LEARN-3D/`. No route, dependency, worker, database or stored data depends on them.
