# Accessibility and precision

## Timer precision

These rules come from [timer.md](../../architecture/timer.md), UI-02 and the [frontend standard](../studio/frontend.md). Motion never relaxes them.

1. **Timestamp first.** The start, stop and inspection timestamps are taken from `event.timeStamp` or `performance.now()` in the input handler, before any state change, animation or render.
2. **Inspection enters focus immediately.** The full-screen focus layout replaces the screen in the frame of the input, with no fade, slide or delay. The bottom nav, header and social chrome disappear at once.
3. **The clock is not animated.** The running time renders from elapsed time on each animation frame. Digits never roll, fade, scale or count. The final value appears exactly as recorded.
4. **No layout animation can swallow the stop.** While inspecting or running, the whole surface is the stop target, nothing moves under the finger and no overlay can intercept the pointer.
5. **Celebration after commit.** The personal best and any feedback start only after the attempt is saved locally, never between stop and save. Any input during a celebration cancels it and is handled as a normal timer input.
6. **No motion on the hot path.** Starting a loader, spring or 3D render is never done in the stop handler. The Timer tab opens in 0 ms from the bottom nav.
7. **Leaving focus is immediate.** Results appear on the first frame; the toolbar and nav can fade in afterwards (180 ms) without blocking the next solve.

The [PB demo](index.html?only=pb) shows the order: instant focus, unanimated clock, stop, save, then celebration. Its clock is accelerated only to fit the recording.

## Reduced motion

`prefers-reduced-motion: reduce` enables it. By founder decision (2026-12-20) CubeCore has no setting of its own; people use the system preference. Reduced motion is not "no feedback": state changes stay visible, they just stop travelling.

| Motion | Full | Reduced |
| --- | --- | --- |
| Cube loaders | Loop of real moves | Solved poster plus a changing text label |
| Upload and sync | Progress solves the cube | Bar and percentage; cube still |
| Success and error | Hop, check, jam | Check or error icon fades in 150 ms |
| Splash | Cube scrambles, flies to the header | Static mark, direct swap |
| Slides, shared elements, full-screen growth | Springs | 150 ms cross-fade |
| Like, reactions, bookmark | Heart burst, pop | Button and count change in 150 ms, no large heart |
| Counters | Digit roll | Instant |
| Personal best | Glow, chip pop, difference | Chip and difference fade in 150 ms |
| Theme | Cross-fade or circle | Instant |
| Skeleton pulse | Opacity pulse | Static skeleton |

Toggle "Reduzido" in the gallery to see every card in this state.

## Vestibular safety

- No parallax, zoom-through or large full-screen rotations. The biggest moving area is the full-screen video, which grows from where the person tapped.
- Camera orbit on the cube is limited to the splash, page loading and login, at 24 s per turn, and never on reduced motion.
- Page slides (feed tabs and bottom navigation) move one page width at most and become a 150 ms cross-fade on reduced motion.
- No flashing: nothing alternates more than twice per second at high contrast. The skeleton pulse is 1.6 s.
- Looping motion longer than 5 s that runs next to other content gets a pause control (login cube, per UI-03) or stops by itself (loaders end with the work).

## Assistive technology

- Cubes, hearts, stickers and glows are `aria-hidden`.
- Loading containers use `role="status"` with text that changes with the state: "Carregando feed", "Enviando vídeo, 40%", "Sincronizando 3 de 5 tempos".
- Counters announce the final value once, not every digit.
- A personal best is announced as text: "Recorde pessoal: 8,42 segundos, 0,36 mais rápido".
- Focus moves with shared transitions: to the profile heading when a profile opens, to the close button in full-screen video, back to the origin when closed.
- Toasts with actions ("Ver salvos") stay at least 5 s when focused or hovered and are reachable by keyboard.

## Low power and economy

Economy rendering is used when any of these is true: the device reports `saveData`, the battery API reports low battery and not charging (where available), WebGL is missing or fails, or the median frame time of the first 30 cube frames exceeds 20 ms. It replaces every 3D cube with the flat SVG cube, removes the orbit and glow, and keeps every timing. Toggle "Econômico" in the gallery to see it.
