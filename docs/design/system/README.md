# Three faces · Design system

Use the [approved frontend standard](../studio/frontend.md) for screen layout and updated role values. This Sprint 0 file preserves the component masters and initial tokens. The [WEB2-UI packet](../../harness/prompts/web2-ui.md) reconciles the updated roles in the web client.

Open [CubeCore-System.fig](CubeCore-System.fig) in OpenPencil. On Page 1, move right of the four original boards or select frames **05**, **06** and **07** in Layers and zoom to selection. This is an independent extension of the [identity study](../identity.md). The original file remains available.

| Board | Contents |
| --- | --- |
| [05 · Foundations](foundations.png) | Inter type hierarchy, spacing, radii, brand colors and paired semantic colors |
| [06 · Components in light mode](components-light.png) | Controls, field states, badges, navigation, post, confirmation, status and upload progress |
| [07 · Components in dark mode](components-dark.png) | The same controls and content in the selected Three faces identity on a dark surface |

![Three faces typography, spacing, radii and paired semantic colors](foundations.png)

## Working with the source

Use **Light/** or **Dark/** masters to create instances. Each theme has 19 masters. The two publish dialogs contain linked instances of their respective primary and secondary buttons. Components are editable, fixed-size reference examples. The boards show the intended states, while application behavior still needs implementation.

The **Three faces** variable collection has Light and Dark modes. The color roles on new controls use native variable bindings. Existing illustrations, feed content and navigation cloned from the identity boards retain their original per-theme paints. Choose the matching component family when changing these examples. Numeric variables are references for implementation. The file does not bind every dimension to a variable.

### Mapping to code

[tokens.json](tokens.json) is the portable handoff. Color arrays follow the order of `modes`, with Light at index 0 and Dark at index 1. The 19 colors, 8 spaces, 4 radii, 7 sizes and 4 motion timings correspond to 42 native variables. Typography is included in JSON and shown on the foundations board.

| JSON key | OpenPencil | Example consumer |
| --- | --- | --- |
| `color.onPrimary[mode]` | `Color/onPrimary` | Text and icons on the main action |
| `color.tint[mode]` + `color.link[mode]` | `Color/tint` + `Color/link` | Timer source badges and offline information |
| `space` values | `space/4` through `space/64` | Spacing in logical pixels |
| `radius.control` | `radius/control` | 14 px input and button corners |
| `size.targetMin` | `size/targetMin` | 44 px minimum interactive target |
| `motion.selection` | `motion/selection` | 180 ms tab transition, zero in reduced motion |
| `font.roles.display` | Frame 05 timer specimen | 134 px Inter SemiBold, tabular figures, scaled down for long times |

Use the device's text scaling for content. Define relative font sizes from the reference values. Tracking uses em units, time uses milliseconds, and other dimensions use logical pixels. Keep the timer's measurement path independent of animation. The lesson cube uses instructional sticker colors independent of the interface palette.

## Component contract

![Light mode components and feedback](components-light.png)

![Dark mode components and feedback](components-dark.png)

| Family in each theme | Variants | Behavior |
| --- | --- | --- |
| Button | Primary, Secondary, Disabled, Destructive | Keep a single prominent action in a dialog. Disable repeat submissions while pending. Confirm destructive changes and make cancellation easy. |
| Field | Rest, Focus, Error | Keep a visible label. Use a 2 px focus outline and an explicit error message linked to the input. Preserve entered values after validation. |
| Badge | Solve, Timer, Manual, WCA result | Solve requires a video, event and result. Timer and Manual identify the input method. An official label requires a matched WCA result. Distinguish badge over video from a standalone chip. |
| Navigation | Feed tabs, Bottom bar | Center Following and For you together with a 25 px label gap and move the underline with selection. Keep Home, Explore, Timer, Learn and Profile labeled. |
| Post | Video solve | The poster, profile and counts are illustrative. Respect viewer authorization for every attachment. Preserve caption and controls when translated. |
| Dialog | Publish solve | Show the actual audience and the result to publish. The example uses followers. Trap focus, support Escape and restore focus on close. Never expose unshared session data. |
| Notice | Offline, Success, Error | Confirm a local save only after storage succeeds. Announce sync after server acknowledgement. Preserve a failed upload draft, offer retry and provide text as well as an icon. |
| Progress | Upload | Show determinate progress only when total size is known. Keep publication pending until media is ready. Report a separate processing state when the transfer finishes. |

## Checks

The source was reopened with OpenPencil CLI 0.18.0. The document reported seven boards, 38 components, four instances and 42 variables in two modes. All three new PNGs were inspected visually. Contrast ratios below use sRGB relative luminance calculated from the hexadecimal token values.

| Pair | Light | Dark |
| --- | ---: | ---: |
| ink / surface | 15.82 | 17.77 |
| secondary / surface | 5.51 | 8.76 |
| link / tint | 5.29 | 7.16 |
| onPrimary / primary | 15.82 | 11.30 |
| onDisabled / disabled | 5.23 | 5.95 |
| success / successSurface | 6.36 | 7.88 |
| danger / dangerSurface | 5.96 | 6.94 |
| stroke / surface | 3.95 | 6.32 |

Before release, test keyboard focus, screen reader announcements, reduced motion, 320 px layouts, Portuguese copy, 200% text enlargement and insets on real devices. At narrow widths let dialogs fit the viewport, stack actions if needed and center the tab group using measured localized labels. The static boards cannot verify these behaviors.
