# CubeCore Learn · Rounded 3×3 viewer

Open [index.html](index.html) directly in a WebGL 2 browser. The preview needs no server, account or package installation. Keep the directory under [design](../identity.md) so the header can find the existing Three Faces SVG. The compiled player is local and makes no network requests.

**Sune** starts in its setup state with yellow up, orange front and blue right. Drag to inspect the cube or double-click to restore the original angle. Select a notation chip to see the state immediately before that move. The arrows change moves, Play runs the sequence, and the slider can stop partway through a turn. The speed control offers 0.25× to 2×. The Moon/Sun button changes the interface theme while preserving the sticker colors.

With focus on the cube, Space toggles playback, Left/Right step through the case, Home rewinds and End shows the solved state. The player jumps between steps for users who request reduced motion. For visual review, append `?theme=dark&step=7` to the file URL or try `?step=1.52` for a partial upper-layer turn.

## Reference captures

| Light · initial state | Dark · solved |
| --- | --- |
| ![Sune setup on a light background](light.png) | ![Completed Sune on a dark background](dark.png) |

[Mobile screenshot · upper layer in motion](mobile.png)

## Geometry and behavior

The [readable source](player.src.js) builds 26 pieces and 54 raised, rounded caps with Three.js r170. The compressed sticker geometry retains its in-plane corner radius. A small custom shader shades the beveled plastic, adds studio reflections and variation across the caps, and keeps the display palette independent of theme. The contact shadow is a soft CSS ellipse. The camera uses long-focus perspective. Rendering is event-driven and pixel ratio is capped at two.

The model computes eight discrete poses by applying inverse movements to the solved state. Each partial turn starts at an exact pose, selects the current nine cubies of the active layer, and applies a fractional quaternion rotation to their positions and orientations. User orbit changes the viewing transform only. The stepper uses explicit poses to avoid drift after scrubbing and reversing.

## Verification and limits

The [Sune facelet fixture](../../architecture/fixtures/sune-facelets.json) ties this visualization to the independent cubing.js KPuzzle check. In local headless Chrome with SwiftShader, all 54 sticker locations matched for the starting setup and each of seven boundaries (432 comparisons). The test read the actual oriented sticker meshes using `?inspect` and `window.getCubeFacelets()`. This diagnostic is available only in inspect mode and returns null during a partial move. Playback reached the solved state, stepping back from solved restored the expected right face, and dragging preserved the logical upper face. Screenshots were reviewed at 1344 × 828 and an emulated 390 × 844 viewport.

This Portuguese study implements the seven moves of Sune. It has no general-purpose notation parser, camera-based recognition, free manipulation of individual layers or link to a real training session. WebGL 2 is required. Real-device Safari and Android behavior, low-power performance, accessible 2D fallback and context-loss recovery still need tests. The [Learn architecture](../../architecture/cube-3d.md) describes the wider integration. Keep cubing.js as a source of puzzle states and independent fixtures if this renderer advances.

## Rebuilding

The ready-to-open [bundle](player.js) includes Three.js 0.170.0 and RoundedBoxGeometry under the [MIT license](THREE-LICENSE.txt). It has no cubing.js runtime dependency. The workspace package manifests and lockfiles are unchanged.

To rebuild, copy `player.src.js` to a temporary project with `three@0.170.0` and `esbuild@0.25.12`. Run the following command there and copy the generated `player.js` back alongside this README. Preserve the license in distributions.

```sh
npx --no-install esbuild player.src.js --bundle --minify --legal-comments=inline --outfile=player.js --banner:js="/*! Includes Three.js r170 (MIT). See THREE-LICENSE.txt. */"
```
