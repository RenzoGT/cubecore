# CubeCore visual identity

Explore the [interactive mobile proposal](studio/README.md) for updated feed, training, lesson and account screens in both themes. The approved mark and original boards remain below.

**Selected direction · Three faces.** Preserve the original yellow, orange and blue identity. The dark treatment below is a proposal for review. Open C stays in the source as an earlier alternative.

Open [CubeCore.fig](CubeCore.fig) in OpenPencil. On Page 1, select frame **02** for light mode or **04** for dark mode and zoom to selection. Frame 01 compares the marks and frame 03 preserves Open C. The wordmarks, cube faces, icons, text and screen layouts are editable. The PNGs below are static exports. Sample names, times and video thumbnails illustrate layout. No footage or personal data is included.

![Two CubeCore marks with wordmarks, app icons, one-color uses and small-size samples](identity.png)

## Mark construction

| Direction | Construction | Asset and application |
| --- | --- | --- |
| Three faces | The original SVG used black outlines around a yellow, orange and blue isometric 3×3 above the wordmark. This redraw replaces the outlines with even gaps, rounds sticker corners and moves the name to the right. | Use the [3×3 mark](three-faces.svg) at 50 px and above and the [2×2 reduction](three-faces-small.svg) below 50 px. The small mark is a brand symbol, never an event indicator. |
| Open C | A hexagonal letter C frames a single diamond in the same perspective as a cube sticker. The opening points toward the name. | Put the [two-color mark](open-c.svg) on a dark background. Use a single dark ink on a pale surface. Preserve the space between the diamond and the outer stroke. |

Reserve at least one quarter of the icon width around a standalone mark. For the lockup, set CubeCore in Inter Bold with tracking near −0.033 em, optically center it beside the mark and keep a gap near 0.15 times the icon width. Use the icon alone in the smallest slots. Check 16, 24, 32, 48 and 96 px exports on actual screens before committing to an app icon. Keep the founder's supplied SVG unchanged.

## Color roles

| Role | Three faces · light | Three faces · dark |
| --- | --- | --- |
| Surface / raised surface | `#FFFFFF` / `#F3F5F6` | `#0B121C` / `#1C2C3B` |
| Primary / secondary text | `#102436` / `#5B6B77` | `#F6F9FB` / `#A3B3C2` |
| Divider | `#E4E9ED` | `#2C3B49` |
| Primary button / label | `#102436` / `#FFFFFF` | `#FFBE17` / `#0B121C` |
| Selected text / tint | `#00699D` / `#E6F3FA` | `#82D1FD` / `#163953` |
| Mark | `#FFBE17` · `#FA5B1C` · `#00699D` | Same three colors |

Yellow marks the active tab line, primary actions and personal best in dark mode. Light blue distinguishes links and selected navigation. Keep instructional sticker colors independent of theme and preserve orientation between steps. The sampled dark primary text, secondary text and button labels have calculated contrast ratios of 17.77, 8.76 and 11.30 to one against their respective backgrounds. These are color checks only.

## Mobile studies

![Three faces, light interface with Following feed, offline training and Learn](mobile-three-faces.png)

![Three faces, dark interface with the same Following feed, offline training and Learn](mobile-three-faces-dark.png)

The [interactive 3D prototype](cube-3d/index.html) demonstrates the rounded cube with actual move playback. The board still uses a static beginner illustration. [Open C archive](mobile-open-c.png).

Both boards use 414 × 815 logical pixels per viewport. Horizontal padding is 22 px in the study. Adapt it to 16–24 px and account for device insets. Use 24 px outline icons within targets of at least 44 × 44 px. Keep labels under the five navigation destinations. The timer remains central and reachable with one tap.

- **Following.** Center Following and For you as one content-sized group. At 414 px the group spans x = 127–287, centered at 207 px with a 25 px label gap. Move the underline with the active label. Recalculate the group using localized text widths. Display Solve only for eligible video posts. Timer identifies the recorded source. Neither label grants official status. The illustrated thumbnail stands in for the author's actual video poster.
- **Timer.** Use Inter at 600 weight and tabular numerals. Fit results down from 134 px when minutes, penalties or larger text need room. Keep the time visually stable while running. After stopping, show the local save state independently from sync. Share opens a draft. Publishing waits for connectivity and a valid video for a Solve badge.
- **Learn.** The illustration shows step one of the right trigger, R U R′ U′. Highlight the current move and announce the step number. Support previous, play or pause, next, rewind and adjustable speed. Practice opens a session for this case. Validate the artwork against the puzzle engine before shipping.

## Motion and acceptance checks

Use a 120 ms opacity or scale response for reactions and a 180 ms transition for selection indicators. Keep the timer input and display independent of animation. Turn the instructional layer with explicit play controls. With reduced motion, update discretely and retain step labels. The boards illustrate still states only.

Test the icon without the wordmark, ask members to identify the timer and the official status of the video post, and have them move from Learn to practice. Check 320 px widths, Portuguese labels, enlarged text, keyboard focus, contrast and offline recovery in the implementation. Both Three faces exports were visually reviewed. Reopening the saved file in OpenPencil CLI 0.18.0 confirmed the tab coordinates in both frames.
