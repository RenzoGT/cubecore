# Performance and implementation

Motion should cost nothing on the first screen, nothing on the Timer's hot path and little everywhere else. Measured values below come from the gallery prototypes (minified, gzip level 9). Device frame times still need measurement on the target phones.

## Rendering cost

| Piece | Size | Runtime cost | When it loads |
| --- | --- | --- | --- |
| Tokens (CSS custom properties) | 3 KB · ≈ 1 KB gz | None | With the app CSS |
| Spring and tween engine | 2 KB min · 1 KB gz | One rAF loop shared by all animations; idle when nothing moves | With the app |
| Flat SVG cube | 6 KB min · 3 KB gz | 27 polygons, one move every 380 ms, no interpolation | With the app; it is the first loader |
| 3D cube (Three.js r170 + renderer) | 477 KB min · 122 KB gz | One WebGL context; 80 draw calls | Lazy, after first paint, only when a 3D size is needed |
| Gallery bundle (all demos) | 550 KB min · 146 KB gz | Prototype only | — |

`three@0.170.0` is already in the lockfile through `cubing`, which the web app ships for training. Using it for the cube does not add a new package, but importing it directly does add it to the initial bundle unless it is lazy loaded.

### Geometry

The player reference rounds each cubie with high segment counts. That detail is invisible under 64 px.

| Rounded box segments | Triangles (26 bodies + 54 stickers) | Use |
| --- | --- | --- |
| 4 / 5 (current player) | 103,680 | Lessons and the player at full size |
| 3 | 47,040 | Splash and upload card (64–160 px) |
| 2 | 24,000 | Loaders from 16 to 48 px, including the inline mini cube |
| 1 | 8,640 | Not recommended: corners look cut |

### Rules

1. **One WebGL context for all cubes.** The prototype renders every visible cube into one offscreen canvas with viewport and scissor, then copies each view to its own canvas. Browsers limit contexts (about 16), and each costs memory.
2. **Render only when something changes.** A still cube renders once. Loops render at the display rate only while a layer turns or the camera moves.
3. **Pause offscreen and in hidden tabs.** IntersectionObserver plus `visibilitychange`.
4. **Static poster first.** The splash and login draw a static PNG/SVG of the solved cube on first paint. The 3D cube replaces it only after it is ready, without layout shift.
5. **Nothing on the Timer path.** The Timer route does not import Three.js, and no loader starts while inspecting or running.
6. **Composite-only properties.** UI motion animates `transform`, `opacity` and `clip-path`. Height changes (new post space, counters width) use FLIP or a `grid-template-rows` transition limited to one element.
7. **Budget.** Under 4 ms of script per frame during any animation on a mid-range Android phone. Over budget, the cube drops to economy.

The copy from the shared WebGL canvas into each 2D canvas uses `drawImage`, which can stall the GPU when many views are visible. In the app there is usually one cube on screen, so a single canvas that is placed directly is enough; the shared approach matters only for the gallery and for lists with several cubes.

## Implementation options

| Need | Option A (recommended) | Option B | Option C |
| --- | --- | --- | --- |
| Enter, exit, press, fades | CSS transitions with the token variables | WAAPI | Motion (framer-motion) library |
| Springs | CSS `linear()` curves generated from the tokens (Baseline since Dec 2023) | The 2 KB engine from the prototype | Motion library springs |
| Interruptible gestures (drag to close, pull to refresh, reactions) | The 2 KB engine: velocity hand-off, 1 ms integration | Motion library | — |
| Shared elements (avatar, video, timer card) | View Transitions API, same-document (Baseline since Oct 2025); without it, no transition | FLIP with WAAPI | Motion `layoutId` |
| Theme switch | View Transitions cross-fade | Snapshot overlay with opacity | — |
| 3D cube | Three.js r170, lazy, shared context, segment levels above | `cubing` TwistyPlayer (already a dependency, heavier and less controllable for loops) | Pre-rendered sprite sheet (≈ 40 frames per loop, 60–120 KB per size; no variety) |
| Small cube | Flat SVG, generated from the same state model | Pre-rendered SVG frames | — |

Recommendation: CSS plus tokens for most of the UI, the small engine for gestures and springs that must keep velocity, View Transitions for shared elements, and Three.js only for the large cube. No new production dependency is required for this path. Adding the Motion library would be a new dependency and is listed only for comparison.

## Initial load

- First paint: tokens, flat cube and static poster only (≈ 5 KB gz with the engine).
- After first paint, on idle: the 3D cube module (122 KB gz), only on routes that show a large cube (splash, login, lessons, upload).
- The Timer, feed and profile never wait for the 3D module. If it is not ready when a loader appears, the flat cube is used.
