# Motion prototypes

Design prototypes for the [motion proposal](../README.md). Not production code, and nothing here is a workspace package or dependency.

## Open

Open [../index.html](../index.html) directly in a browser. `gallery.js` is a prebuilt bundle, so the page works from the file system.

URL parameters, useful for reviews and recordings:

| Parameter | Effect |
| --- | --- |
| `theme=dark` | Dark theme |
| `reduced=1` | Reduced motion |
| `speed=0.25` · `0.5` · `2` | Playback speed |
| `low=1` | Economy cube (flat SVG) |
| `only=<id>` | One card only, e.g. `only=pb` |
| `alt=<key>` · `compare=1` | Pick an alternative, or show all side by side |
| `c_<control>=<value>` | Preset a card control, e.g. `only=upload&c_net=fail` |
| `seq`, `tempo`, `camera`, `framing`, `light` | Preset the cube lab |
| `autoplay=0` | Do not start cards when they scroll into view |
| `capture=1` | Hide page chrome for captures |
| `virtual` | Drive time by hand with `window.__motionStep(ms)` for frame-exact recordings |

## Files

| File | Role |
| --- | --- |
| [src/cube-core.mjs](src/cube-core.mjs) | Exact 3×3 state model: 26 cubies, integer positions, sticker normals; moves, inverses, scrambles and the loader sequences |
| [check-sequences.mjs](check-sequences.mjs) | `node check-sequences.mjs` proves every loop returns to solved, never passes through solved early, and that every early exit takes at most half a loop (804 cases) |
| [src/tokens.mjs](src/tokens.mjs) | The single source of motion tokens |
| [src/engine.mjs](src/engine.mjs) | One shared frame loop, tweens, interruptible springs, speed and reduced settings |
| [src/cube-view.mjs](src/cube-view.mjs) | 3D cube on one shared WebGL renderer, reusing the [player reference](../../cube-3d/README.md) shader and rounded geometry |
| [src/cube-flat.mjs](src/cube-flat.mjs) | Flat isometric SVG cube with the same API, for small sizes and economy |
| [src/ui.mjs](src/ui.mjs) · [src/kit.mjs](src/kit.mjs) | Phone mock, social screens and card helpers |
| `src/demos-*.mjs` | One file per gallery section |
| [src/gallery.mjs](src/gallery.mjs) | Page controls, cards, comparison and autoplay |
| [gallery.css](gallery.css) | Gallery and mock styles, light and dark |
| `tokens.css` · `tokens.json` | Generated from `src/tokens.mjs` |

## Rebuild

`gallery.js`, `tokens.css` and `tokens.json` are generated. After changing `src/`:

```sh
mkdir -p /tmp/motion-build && cd /tmp/motion-build && npm i three@0.170.0 esbuild@0.25.12
node docs/design/motion/prototypes/build.mjs /tmp/motion-build/node_modules
node docs/design/motion/prototypes/check-sequences.mjs
```

The bundle includes Three.js r170 under the MIT license; see [THREE-LICENSE.txt](THREE-LICENSE.txt).

The build strips trailing whitespace from the bundle, so `git diff --check` stays clean. Three.js shader sources are template strings, and GLSL ignores those spaces.

## Responsive check

The gallery has to fit at 320, 390, 430 and 1440 CSS px, in both themes and with reduced motion. At each size, `document.documentElement.scrollWidth` must not exceed `clientWidth`. Below 980 px the page drops the side index and the lab stacks. Below 460 px the phones are 300 px wide, or narrower when the card is. Segmented controls wrap instead of scrolling, so every option stays reachable with Tab.
