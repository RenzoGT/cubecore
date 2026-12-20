# Loading with the cube

The animated 3×3 is CubeCore's loading indicator. It uses the rounded cube from the [3D player reference](../cube-3d/README.md) with the brand palette, and it only ever makes real layer turns. Every loop returns to solved, so the last frame the person sees is always a solved cube.

Try it in the gallery: [Laboratório do cubo](index.html?only=cube-lab) compares sequences, tempo, camera, framing and light.

## Rules

1. **Show after 400 ms.** Work that finishes sooner shows nothing. There is no minimum display time.
2. **The cube, not a skeleton (founder decision).** Page loading uses the splash treatment: header, tabs and nav stay, and the centred cube appears after 400 ms. Feed pagination shows only a small cube right below the last post. Skeletons stay available for places that keep their layout while refreshing, such as a single card.
3. **Leave within 250 ms.** When the work ends mid-loop, the cube takes the shorter way home: it undoes the turns this loop has made or finishes the rest, at most half a loop, compressed into 250 ms. It always lands solved. Content then replaces it with a 180 ms fade.
4. **Progress drives moves, never the clock.** When real progress exists (upload, sync), each move is earned by progress. If progress stalls, the cube stalls.
5. **No looping cube under reduced motion.** It is replaced by a solved poster and the text label.
6. **Decorative to assistive technology.** The cube is `aria-hidden`. The container carries `role="status"` and a text such as "Carregando feed" or "Enviando vídeo, 40%".

## Sequences

**Founder decision, 2026-12-20: the signature is always the Sune.** The loop plays the Sune, holds, and plays its exact inverse.

All sequences are checked by [check-sequences.mjs](prototypes/check-sequences.mjs): 804 cases. Every loop returns to solved, none passes through solved early (a cube that looks solved mid-loop reads as "done"), and from any point the shorter way home is at most half a loop.

| Sequence | Moves | Loop | Character | Use |
| --- | --- | --- | --- | --- |
| **Sune e inverso** ★ | `R U R' U R U2 R'`, hold, `R U2 R' U' R U' R'` | ≈ 4.8 s | The algorithm every cuber learns first; recognizable at a glance | Every cube loader, splash, login |
| Embaralha e desfaz | 4 random face turns, hold, exact inverse | ≈ 2.9 s | Always different; shorter | Alternative kept in the lab |
| Sune × 6 | `R U R' U R U2 R'` six times | ≈ 12 s | The Sune's order is 6; long | Not used: an early exit could need up to 21 moves |
| R U R' U' × 6 | `R U R' U'` | ≈ 7 s | Rhythmic, "sexy move" | Lab only |
| Xadrez | `M2 E2 S2`, hold, again | ≈ 2.4 s | Striking pattern; slice moves | Optional celebration, empty states |

The Sune and its inverse is a palindrome, so it reads in every frame: the top layer gets twisted, the cube pauses, and the same hands undo it. When the work ends early, the cube takes the shorter way home: it undoes what this loop has done so far, or finishes the rest. That is at most 7 turns, compressed into the 250 ms exit budget.

## Tempo, camera, framing and light

| Choice | Options | Recommendation |
| --- | --- | --- |
| Tempo | Calm 2.5/s · Default 3.5/s · Fast 5/s | Default. Calm for reconnecting. Fast reads as stress |
| Camera | Fixed (the brand view) · Slow orbit (24 s) · Sway (±8°) | Slow orbit on the splash and page loading (founder decision); it turns back to the brand view before the cube leaves or becomes the logo. Fixed for small loaders, where the three visible faces match the logo |
| Framing | Tight · Default · Loose | Default. Tight crops the turning corners; loose wastes space under 48 px |
| Light | Studio · Soft | Studio; soft is for dark mode on large surfaces where gloss competes with content |

## Sizes and renderer

| Size | Context | Renderer |
| --- | --- | --- |
| 16–24 px | Buttons, rows, inline "Publicando" | The rounded 3D cube with animated turns, tight framing (founder decision); flat SVG on economy |
| 28–48 px | Pagination, pull to refresh, sync banner | 3D when available, flat SVG on economy |
| 64–160 px | Splash, page loading, upload card, success and error dialogs | 3D |

See [performance](performance.md) for the cost of each renderer and when economy mode applies.

## Situations

| Situation | Recommended | Alternative in the gallery | Tier |
| --- | --- | --- | --- |
| [Splash](index.html?only=splash) | **Decided:** the name sits 40 px above the cube and the camera orbits slowly while the Sune plays. When the app is ready the cube goes home, turns back to the brand view and flies into the header mark; the name lifts away | Cube alone; fixed camera | Essential |
| [Page loading](index.html?only=page) | **Decided:** like the splash. No skeleton; after 400 ms a 96 px cube orbits in the centre of the content while header, tabs and nav stay in place | Skeleton with a cube after 1 s; skeleton only | Essential |
| [Inline](index.html?only=inline) | **Decided:** the rounded 3D mini cube with animated turns replaces the icon; the label says what is happening | Flat stepped cube; ring spinner (reference) | Essential |
| [Pull to refresh](index.html?only=ptr) | The cube turns its top layer in proportion to the pull; past 72 px the turn completes; release runs a short loop until the response | — | Essential |
| [Feed pagination](index.html?only=pagination) | **Decided:** only a 32 px cube in a 72 px band right below the last post, 1.5 screens before the end; no skeleton | Skeleton only | Essential |
| [Video upload and processing](index.html?only=upload) | An 8-move scramble is undone one move per 12.5% of bytes. Processing runs the Sune loop. Ready = solved, hop and check | Progress bar only | Essential |
| [Success](index.html?only=success) | The last move closes the cube, a short hop, the check with a bouncy spring | Check only | Essential |
| [Error](index.html?only=error) | The loop finishes its current move, the next layer jams at 18° and springs back. The message says what happened | Stop and dim | Essential |
| [Reconnecting and sync](index.html?only=sync) | Offline: still cube, icon and text. Reconnecting: calm loop. Sync: an 8-move scramble per batch is undone one move per item confirmed by the server | — | Essential |

The jam is the only "physical failure" in the system: a layer that tries to turn and cannot. It reads as a stuck cube, not as shaking, and keeps red off the cube.

## Not recommended

- A cube that scrambles without returning to solved, or that teleports between states.
- Color cycling, glow or pulsing on the cube itself.
- A cube on every small refresh: under 400 ms, nothing.
- Fake progress: the cube or bar advancing without real bytes or confirmed items.
