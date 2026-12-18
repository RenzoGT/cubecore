# Interactive cube and Learn integration

**Proposed architecture · 18 December 2026** · [Product requirements](../product/prd.md) · [Practice timer](timer.md) · [Feasibility evidence](../research/feasibility.md)

The first lesson teaches a single 3×3 case. A member can identify the start pattern, play the solution, examine any move, return to the same orientation, then practice on a physical cube. The timer receives the exact setup and records a drill separately from full solves.

## What to reuse

| Option | Evidence | Decision |
| --- | --- | --- |
| [cubing.js](https://js.cubing.net/cubing/) | Shared notation, transformations, event scrambles and an interactive web component. [Upstream licensing](https://github.com/cubing/cubing.js#license) offers MPL for library use and notes additional vendored licenses | Keep Alg, KPuzzle and scrambles. Retain TwistyPlayer as the reference for the initial feasibility study |
| [cube.js](https://github.com/ldez/cubejs) | MIT. 3×3 state, randomization and solving, with separate solver initialization | Useful independent reference for selected 3×3 cases. Does not cover the complete player and multi-event experience |
| [puzzle-gen](https://github.com/tdecker91/puzzle-gen) | Apache-2.0. Generates puzzle images for several puzzle types | Fallback candidate for static lesson diagrams if a required built-in visualization is missing. Validate orientation and notation before adopting a second library |
| [Three.js rounded geometry](https://threejs.org/docs/pages/RoundedBoxGeometry.html) with a CubeCore renderer | Independent control of bevels, sticker corners, plastic, lighting and rotation. Adds responsibility for WebGL lifecycle, gesture handling, performance and visual verification | Preferred 3×3 prototype. Keep other events behind a capability check. Reuse the same case definitions and engine tests |

Use `cubing@0.66.1` as the evaluated baseline. [Package metadata](https://registry.npmjs.org/cubing/0.66.1) declares Node ≥22.3.0 and MPL-2.0 or GPL-3.0-or-later. Choose the MPL distribution path for this proposal. Pin the package and review upgrades on purpose. Include third-party notices and the exact matching covered source location in shipped credits. Publish modifications to covered files if distributed and retain the separate vendored notices. [Mozilla's FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) addresses bundled and minified distributions. Record licenses for lesson text, diagrams and videos independently. Write original explanations and use material with documented permission.

## One lesson from authoring to practice

**Sune, 3×3** · The learner recognizes the top pattern with oriented edges and one correctly oriented top corner, keeps the demonstrated grip and rehearses the seven moves. [Case reference](https://www.speedsolving.com/wiki/index.php/Sune) · [KPuzzle example](https://js.cubing.net/cubing/kpuzzle/).

```json
{
  "id": "333-oll-sune",
  "revision": 1,
  "event": "333",
  "puzzle": "3x3x3",
  "setup": "R U2 R' U' R U' R'",
  "solution": "R U R' U R U2 R'",
  "goal": "exact-solved",
  "orientation": { "up": "U", "front": "F" },
  "steps": [[1, 3], [4, 7]]
}
```

This deliberately chosen start state is the inverse of the solution. The example ends fully solved. A general OLL lesson should check orientation of the last layer and preservation of the first two layers, allowing valid permutations. For those cases, store a reviewed setup independently of the displayed algorithm and specify the intended goal. Inverting every algorithm would conceal errors in the intended case or its alternative solutions.

1. The Go Learn module serves published, versioned case data via a proposed `lesson(id, locale)` GraphQL query. Include recognition notes, grip, move boundaries, authorship, rights, review status, variants and localized instructions. Keep public contributions distinct from reviewed lessons. Use stable case IDs across languages.
2. Return text and a reviewed static diagram immediately. The Next.js client loads the player when the case enters view or on a deliberate interaction. Show **Play**, **Pause**, **Previous**, **Next**, **Replay**, **Speed**, **Reset view** and **Practice**. Keep a visible move strip, progress and keyboard equivalents.
3. **Practice** carries case ID, revision, variant, event, exact setup and orientation into a dedicated session. Show setup and initial pattern before starting. Hide the solution until the cuber asks for a hint. Keep the same setup for retry. Mark assisted drills. A timer cannot verify what moves a physical cuber actually made without additional input.
4. Record drill duration and optional self-reported success separately from regular event history. For recognition training, measure the interval from a deliberate reveal to a user acknowledgement separately from execution. Keep favorite, learned and mastery signals independent. Do not infer mastery from a play count.
5. Save a downloaded lesson's versioned data, diagrams and player dependencies together. A later revision cannot change the setup of an old attempt. A saved revision can remain available in airplane mode under the [training identity policy](timer.md#offline-packaging-and-identity).

## Rounded 3×3 direction

The founder wants a softer physical cube. The [TwistyPlayer settings](https://js.cubing.net/cubing/api/interfaces/twisty.TwistyPlayerConfig.html) expose camera, hints, sticker scale, masks and sprites. The public settings reviewed do not expose a cubie bevel radius. Start with a purpose-built visual layer instead of patching a library's private scene graph. Keep the previous [TwistyPlayer evidence](../research/evidence/sune-start.png) for side-by-side comparison.

**[Open the standalone Three faces study](../design/cube-3d/index.html)** · [Light](../design/cube-3d/light.png) · [Dark](../design/cube-3d/dark.png). This study is independent of the Next application. See the [prototype notes](../design/cube-3d/README.md) for its supported moves and limitations.

1. Use a stable grip and a readable three-quarter view. Give each of the 26 exposed pieces a soft edge and each of the 54 facelets its own corner radius. Preserve enough dark plastic between pieces to distinguish a layer on a phone. Keep rear-face hints off by default. Never change sticker meanings with the theme.
2. Tune [material roughness](https://threejs.org/docs/pages/MeshStandardMaterial.html) and broad lighting to make the bevel visible without clipping white or shifting yellow toward orange. Use the Three faces palette for controls and surfaces. Keep the physical puzzle colors independent of UI tokens.
3. Build each integer boundary from an immutable setup and legal move prefix. Between two boundaries pivot the nine pieces in the selected outer layer about the cube center. An R or U turn is clockwise when looking straight at that face. Reverse the rotation for a prime. Count U2 as one 180° move. Finish on the exact grid. Rebuild from the canonical state after seeking or cancelling a turn.
4. Orbit changes the viewing transform only. A drag must preserve the current step. Resetting the view preserves the lesson position. A theme change preserves both. Respect reduced motion by jumping to the selected boundary and explaining it in text.
5. Reuse meshes and materials and cap pixel ratio on small devices. Render on demand while idle. Release listeners, frame callbacks, geometries, materials, textures and renderer resources on disposal. See the [Three.js resource guide](https://threejs.org/manual/en/cleanup.html).

### State contract

The [Sune fixture](fixtures/sune-facelets.json) records the setup and seven boundaries as six face strings in URFDLB order. A letter means the color of the corresponding solved center. For example, U is always the top-center color for the authored grip. This allows a renderer to use a different visual palette while keeping the same puzzle.

The fixture was computed from the pinned KPuzzle pattern and its labeled cube net, then checked against an independent exact rotation of integer coordinates and outward normals. All 432 facelet positions agreed across eight states. This validates the fixture. A renderer must still be checked against those states, including the reverse path and U2. Never assume that a correct final frame proves the intermediate turns are correct.

## Player adapter

Use a Next.js Client Component with a DOM ref. Load the browser package inside a client effect or a [client-only dynamic component](https://nextjs.org/docs/app/guides/lazy-loading). Server-render the static diagram and notation. Keep all WebGL and custom element initialization on the client. The proposed production adapter receives a reviewed case, a theme and a move index. It exposes play, pause, seek, view reset, speed and disposal. Keep backend selection outside the lesson model.

### Reference implementation from the first experiment

This [TwistyPlayer constructor](https://js.cubing.net/cubing/twisty/) is a comparison path for supported events and regression checks. The rounded 3×3 uses a separate view.

```ts
// Illustrative mount for one reviewed case. The host owns only the player.
async function mountCase(host: HTMLElement, signal: AbortSignal) {
  const { TwistyPlayer } = await import("cubing/twisty")
  if (signal.aborted) return
  const player = new TwistyPlayer({
    puzzle: "3x3x3",
    experimentalSetupAlg: "R U2 R' U' R U' R'",
    alg: "R U R' U R U2 R'",
    background: "none",
    controlPanel: "none",
    tempoScale: 1
  })
  host.replaceChildren(player)
  player.jumpToStart()
  signal.addEventListener("abort", () => {
    player.pause()
    player.remove()
  }, { once: true })
  return player
}
```

Use one abort controller per mount, cancel it on unmount or case switch, and catch initialization failures. A late resolution must never overwrite a different case. Confirm teardown under React development double mounting. The [configuration reference](https://js.cubing.net/cubing/api/interfaces/twisty.TwistyPlayerConfig.html) marks setup options experimental. Verify the [player methods](https://js.cubing.net/cubing/api/classes/twisty.TwistyPlayer.html) against the pinned release on every upgrade. Online API docs may describe a newer development build.

| Control | Contract |
| --- | --- |
| Continuous playback | Use play, pause, jump to start and tempo scale through the adapter. Start paused. Replay restores the initial state and orientation |
| Step forward or backward | Pause. Maintain an explicit move index. Apply the setup plus the first k parsed moves, then render that boundary. A double turn counts as one notation token. Avoid assuming equal duration for every animation |
| Switch playback modes | Use a tested boundary mapping or a setup prefix plus remaining solution suffix. If the current boundary cannot be read reliably during continuous playback, offer explicit move selection and restart from the selected boundary |
| Rotate and reset | Allow camera orbit independently from puzzle moves. Restore a documented grip. A camera drag must never alter the authored algorithm |
| Reduced motion and screen readers | Static boundary diagrams, visible notation, localized move descriptions and focusable controls. Announce the selected move and step count on user action |
| WebGL failure or resource pressure | Fall back to the reviewed 2D start and step diagrams with text controls. Preserve practice entry. Avoid creating WebGL contexts for feed cards |

## Validate the state, then the pixels

A known input and expected target are independently reviewable. Use the [puzzle model](https://js.cubing.net/cubing/api/classes/kpuzzle.KPuzzle.html) and its [pattern operations](https://js.cubing.net/cubing/api/classes/kpuzzle.KPattern.html) in a content check outside the rendering loop.

```ts
const { cube3x3x3 } = await import("cubing/puzzles")
const kp = await cube3x3x3.kpuzzle()
const solved = kp.defaultPattern()
const start = solved.applyAlg("R U2 R' U' R U' R'")
const end = start.applyAlg("R U R' U R U2 R'")
if (start.isIdentical(solved) || !end.isIdentical(solved)) {
  throw new Error("Invalid Sune demonstration")
}
```

Verify the intermediate states at moves 1, 3 and 6 against separately reviewed reference diagrams. Require all seven steps forward and back to reproduce their boundaries after rotation, speed changes and repeated replay. Verify textual controls, layout and contrast on real devices. A mathematical identity alone cannot establish correct camera orientation or visual accessibility.

For the first curated lesson allow a flat, bounded sequence of reviewed 3×3 moves. Validate the grammar, puzzle and move count before parsing. For future user-authored content cap bytes, nesting, repetition and expanded moves before any expansion. The [Alg API](https://js.cubing.net/cubing/api/classes/alg.Alg.html) warns about unbounded expansion. Run expensive parsing outside the main thread, reject unsafe input and render comments as plain text. Never accept arbitrary puzzle geometry, HTML or external asset URLs through lesson fields.

## Packaging and browser release gates

The [maintainer's compatibility notes](https://github.com/cubing/cubing.js/issues/323) identify ESM, top-level await, worker resolution, WebAssembly and a historical Next.js development hang. In the isolated Next.js 16.3.0 Turbopack trial, the default build passed and the player rendered, but the scramble worker failed at runtime. A separate same-origin ESM build fixed generation and survived a desktop Chrome restart offline. See the [feasibility log](../research/feasibility.md) for evidence, versions and the build recipe. Test the actual monorepo, mobile graphics and installed PWA separately.

- Use local, version-pinned npm imports. Separate the scramble, diagram and Learn entry points so the feed does not start a solver or initialize WebGL. Measure requests, transfer size and time to first scramble and first interactive frame on a mid-range phone. Keep one live 3D player per active lesson.
- Inspect both development and production output. Verify entry URLs, nested imports, fonts, worker chunks and any WASM locally over HTTP or HTTPS. Serve correct MIME types. Confirm that the service worker has cached the actual generated URLs, including worker-initiated requests, before reporting offline readiness.
- Start with same-origin scripts and workers. Inspect actual content security policy violations. If needed, scope [WebAssembly compilation permission](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src) to the minimum required context. Avoid blanket unsafe evaluation or remote runtime dependencies.
- Start with the separately built, same-origin versioned ESM bundle preserving the worker and WASM layout. Use the same adapter and acceptance tests in development and production. If rendering fails, keep the reviewed diagrams. If generation fails, expose manual setup transparently.
- Test clean install, warm navigation, all tabs closed then airplane-mode relaunch, interrupted cache update, missing chunk, context loss, reduced motion and 20 repeated lesson changes. Check memory, duplicate controls and leaked listeners. Run on Chromium desktop, Android Chrome and installed iOS Safari. Record browser and device versions with outcomes.
- The native app should consume the same lesson and scoring fixtures. Compare a bundled offline web view with a native renderer only after measuring load time, accessibility and gesture handling. A browser custom element is not automatically a native component.
