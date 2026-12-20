# Interactions

Each priority experience has a gallery card with the recommended version (★) and at least one alternative. Values come from [tokens](tokens.md). All of them respect the [timer rules](accessibility.md#timer-precision).

## Touch feedback

| Element | Press | Release | Notes |
| --- | --- | --- | --- |
| Buttons, rows, chips | Scale 0.97 or background tint in 90 ms (`press`) | `snappy` spring back | Feedback starts on pointer down, the action on pointer up |
| Icon buttons (nav, actions) | Icon scale 0.88 in 90 ms | `snappy` | The 44 px target never scales |
| Timer surface | None | None | The stop is captured on pointer down; nothing animates between press and stop |

Hover exists only on devices with a fine pointer. Keyboard activation has no press animation; focus rings appear instantly.

## Gestures

Every gesture tracks the finger 1:1, can be grabbed mid-animation and hands its velocity to the `release` spring.

| Gesture | Threshold | Over the limit | Under the limit |
| --- | --- | --- | --- |
| Pull to refresh | 72 px pulled (0.5 resistance) | Commits and runs the loader | Springs back |
| Drag to close full-screen video | 120 px or 0.8 px/ms | Video shrinks back into its card | Springs back |
| Sheets (composer, reactions list) | 30% of height or 0.8 px/ms | Closes | Springs back |
| Swipe between Following and For you | 35% of the width or 500 px/s; the page follows 1:1 and the indicator moves with it (founder decision) | Slides to the other tab with `release` and the finger's velocity | Springs back; rubber band at the edges |

The tab swipe locks direction after 8 px, so vertical scrolling is untouched. A drag that starts on a video scrubber or a carousel belongs to that element, never to the tabs.

## Social

| Experience | Recommended | Alternative | Tier |
| --- | --- | --- | --- |
| [Double-tap like](index.html?only=like) | A large heart is born where the finger tapped, grows with `bouncy`, holds 280 ms, rises 30 px and fades in 240 ms. The action button pops 1 → 1.25 → 1 and the counter rolls. A second double tap does not unlike | Heart at the center of the media | Essential |
| [Reactions](index.html?only=reactions) | Hold the like button 350 ms: the tray opens from the button with a 30 ms stagger. Dragging enlarges the item under the finger (1.35, `snappy`) and shows its name. Releasing on an item lands it in the button; releasing outside cancels | — | Essential |
| [Animated counters](index.html?only=counters) | Only the changed digits roll, upward for increases. Width follows the number. pt-BR format: 999 → 1.000, 12.400 → 12,4 mil | Fade swap; instant | Essential |
| [Bookmark](index.html?only=bookmark) | The icon fills from bottom to top in 180 ms and hops with `bouncy`. Toast "Salvo. Só você vê." with a link to Salvos. Removing does not show a toast | Fill only | Essential |
| [Post appearing in the feed](index.html?only=newpost) | After the server confirms, the preview leaves, space opens at the top with `gentle`, the post enters tinted and fades to the surface over 1.2 s. The toast confirms the audience | Toast only, post appears on next refresh | Essential |

Counters never animate solve times, averages or any result value: a time is data, not decoration.

## Navigation

| Experience | Recommended | Alternative | Tier |
| --- | --- | --- | --- |
| [Following / For you](index.html?only=tabs) | **Decided:** the whole page slides as if dragged, with `gentle` on tap and `release` after a drag. The yellow indicator follows the drag and settles with `snappy`. Each tab keeps its own scroll | Full-page slide | Essential |
| [Bottom navigation](index.html?only=bottomnav) | **Decided:** destinations slide like side-by-side pages in bar order, with `gentle`. The icon dips on press and the mark slides to the new tab. **The Timer still appears in 0 ms** | — | Essential |
| [Open a profile](index.html?only=profile) | The tapped avatar becomes the profile avatar (shared element, `gentle`). The rest enters in two groups with a 40 ms stagger. Back reverses the path | Standard push | Optional |
| [Full-screen video](index.html?only=fullscreen) | The video grows from its card (rect and radius with `gentle`), the background darkens in 200 ms, controls enter 120 ms later. Drag down to close | Sheet from the bottom | Essential |
| [Timer → composer](index.html?only=timer2composer) | "Compartilhar tempo" opens the composer as a sheet. The time card travels from the center to the composer header, connecting the two screens. The value never changes or counts | Plain sheet | Essential |
| [Theme switch](index.html?only=theme) | Cross-fade of 200 ms over a snapshot of the previous theme (View Transitions API where available) | Circle reveal from the button (400 ms); instant | Optional |

Under reduced motion all of the above become 150 ms fades or instant swaps; shared elements and slides are removed.

## Celebration

| Experience | Recommended | Alternatives | Tier |
| --- | --- | --- | --- |
| [Personal best](index.html?only=pb) | **Founder decision: gold glow.** After the attempt is saved: a gold glow behind the time, the "Recorde pessoal" chip pops with `bouncy`, the previous best appears below with the difference. Total ≤ 900 ms | Sticker burst in the cube colors; the cube solves itself above the time | Essential |
| [Lesson completion](index.html?only=lesson) | The lesson cube makes the last move of the algorithm, the progress ring closes in 520 ms, the check pops. Actions are clickable from the first frame | Quiet: check and text | Optional |

Rules for celebrations:

- Start only after the result is committed locally. Never between stop and save.
- Never block the next attempt. Inspection or a new press cancels the celebration immediately.
- One per event. Session summaries, streaks and image export are after WEB4.
- Sticker colors are the cube colors in every theme.

## Shared transitions on the web

The recommended implementation for shared elements (avatar, video, timer card) is the View Transitions API, available for same-document transitions in all major engines, with a fallback that simply skips the transition. A FLIP implementation with WAAPI is the alternative where finer control is needed (drag to close). See [performance](performance.md#implementation-options).
