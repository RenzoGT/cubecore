# Loading with the cube

The animated 3×3 is CubeCore's loading indicator. It uses the rounded cube from the [3D player reference](../cube-3d/README.md) with the brand palette, and it only ever makes real layer turns. Every loop returns to solved, so the last frame the person sees is always a solved cube.

Try it in the gallery: [Laboratório do cubo](index.html?only=cube-lab) compares sequences, tempo, camera, framing and light.

## Rules

1. **Show after 400 ms.** Work that finishes sooner shows nothing. There is no minimum display time.
2. **Skeleton first when the layout is known.** Feed, profile and lists show their skeleton at 0 ms. The cube joins only after 1 s, small, in the empty space; it never replaces a skeleton.
3. **Leave within 250 ms.** When the work ends mid-loop, the remaining moves of the loop (at most half a loop, since every loop is a palindrome or a short cycle) are compressed into 250 ms and the cube lands solved. Content then replaces it with a 180 ms fade.
4. **Progress drives moves, never the clock.** When real progress exists (upload, sync), each move is earned by progress. If progress stalls, the cube stalls.
5. **No looping cube under reduced motion.** It is replaced by a solved poster and the text label.
6. **Decorative to assistive technology.** The cube is `aria-hidden`. The container carries `role="status"` and a text such as "Carregando feed" or "Enviando vídeo, 40%".

## Sequences

All sequences are checked by [check-sequences.mjs](prototypes/check-sequences.mjs): 705 cases, all return to solved and none passes through solved early (a cube that looks solved mid-loop reads as "done").

| Sequence | Moves | Loop | Character | Use |
| --- | --- | --- | --- | --- |
| **Embaralha e desfaz** ★ | 4 random face turns, hold, exact inverse | ≈ 2.9 s | Always different, visibly a scramble and a solve | Default loader, splash, page |
| Sune × 6 | `R U R' U R U2 R'` | ≈ 12 s | Recognizable to cubers; long | Login decoration, lessons |
| R U R' U' × 6 | `R U R' U'` | ≈ 7 s | Rhythmic, "sexy move" | Reconnecting, calm loops |
| Xadrez | `M2 E2 S2`, hold, again | ≈ 2.4 s | Striking pattern; slice moves | Optional celebration, empty states |
| R2 U2 × 6 | `R2 U2` | ≈ 5 s | Only half turns; heavy and steady | Not recommended: too mechanical |

The palindrome is recommended because it reads in every frame: the cube clearly gets mixed, pauses, and clearly gets solved. Random faces (R U F L D, never the same axis twice in a row) keep it from looking like a GIF on repeat. Up to four moves keeps the half loop under 1.5 s, so the 250 ms exit compresses at most four turns.

## Tempo, camera, framing and light

| Choice | Options | Recommendation |
| --- | --- | --- |
| Tempo | Calm 2.5/s · Default 3.5/s · Fast 5/s | Default. Calm for reconnecting. Fast reads as stress |
| Camera | Fixed (the brand view) · Slow orbit (24 s) · Sway (±8°) | Fixed for loaders: the three visible faces match the logo. Orbit only on splash and login, where the cube is large and nothing else moves |
| Framing | Tight · Default · Loose | Default. Tight crops the turning corners; loose wastes space under 48 px |
| Light | Studio · Soft | Studio; soft is for dark mode on large surfaces where gloss competes with content |

## Sizes and renderer

| Size | Context | Renderer |
| --- | --- | --- |
| 16–24 px | Buttons, rows, inline "Publicando" | Flat SVG cube, one move every 380 ms, no interpolation |
| 28–48 px | Pagination, page loading, pull to refresh, sync banner | 3D when available, flat SVG on economy |
| 64–160 px | Splash, upload card, success and error dialogs | 3D |

See [performance](performance.md) for the cost of each renderer and when economy mode applies.

## Situations

| Situation | Recommended | Alternative in the gallery | Tier |
| --- | --- | --- | --- |
| [Splash](index.html?only=splash) | Cube scrambles; when the app is ready the loop finishes and the cube shrinks into the header mark | Cube above the wordmark | Essential |
| [Page loading](index.html?only=page) | Skeleton at 0 ms, 40 px cube after 1 s | Skeleton only; cube only | Essential |
| [Inline](index.html?only=inline) | 20 px flat cube in the button, label changes | Ring spinner (reference) | Essential |
| [Pull to refresh](index.html?only=ptr) | The cube turns its top layer in proportion to the pull; past 72 px the turn completes; release runs a short loop until the response | — | Essential |
| [Feed pagination](index.html?only=pagination) | Skeleton card with a 28 px cube, 1.5 screens before the end | Skeleton only | Essential |
| [Video upload and processing](index.html?only=upload) | An 8-move scramble is undone one move per 12.5% of bytes. Processing runs the palindrome loop. Ready = solved, hop and check | Progress bar only | Essential |
| [Success](index.html?only=success) | The last move closes the cube, a short hop, the check with a bouncy spring | Check only | Essential |
| [Error](index.html?only=error) | The loop finishes its current move, the next layer jams at 18° and springs back. The message says what happened | Stop and dim | Essential |
| [Reconnecting and sync](index.html?only=sync) | Offline: still cube, icon and text. Reconnecting: calm loop. Sync: an 8-move scramble per batch is undone one move per item confirmed by the server | — | Essential |

The jam is the only "physical failure" in the system: a layer that tries to turn and cannot. It reads as a stuck cube, not as shaking, and keeps red off the cube.

## Not recommended

- A cube that scrambles without returning to solved, or that teleports between states.
- Color cycling, glow or pulsing on the cube itself.
- A cube on every small refresh: under 400 ms, nothing; in a list with skeletons, the skeleton is enough.
- Fake progress: the cube or bar advancing without real bytes or confirmed items.
