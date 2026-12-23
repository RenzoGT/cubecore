# CubeCore frontend visual standard

The [R2.1 product atlas](../atlas/README.md) is the primary visual reference across the product. Keep Studio as a supporting reference. Cite the applicable [screen IDs](../atlas/inventory.md) in each frontend handoff and explain deviations. Follow current feature contracts for behavior and access.

Use the [motion system](../motion/README.md) to bring the static frames to life. For changed interactions, compare normal and reduced motion in a production build. Show a short recording or reproducible walkthrough, including interruption or rapid taps. Check for jumps, blocked input and delayed feedback. Preserve immediate inspection and timing, avoid decorative work during measurement and report any untested device conditions.

**Approved by Renzo on 18 December 2026.** Use this reference for new work and updates to existing screens. The [reference gallery](README.md) and [interactive prototype](index.html) were introduced in [4f39f28](https://github.com/RenzoGT/cubecore/commit/4f39f28ca89d338ba4022c85b6a96e9a650d7335). [WEB2-UI](../../harness/prompts/web2-ui.md) is the first implementation pass.

## Product UI rules

Renzo approved these requirements on 19 December 2026. They take precedence over older screen captures for the interactions below. The approved Timer frame describes the ready and review states. Implementation is tracked in the [web integration packet](../../harness/web.md#web3-int--connect-identity-and-training). Keep these rules in later handoffs and regression checks.

### UI-01 · Timer decimal point

Use a period in displayed training times in both Brazilian Portuguese and English. Examples include `8.42`, `1:02.34` and a raw reading of `8.429`. Cover the running clock, stopped result, PB, averages, attempt history and timer-derived post previews. Keep the existing precision and scoring rules. Preserve millisecond storage, localized labels, unrelated numeric formats and existing manual input support. Check equal readings in both locales, including +2 and DNF.

### UI-02 · Focus while timing

Enter full-screen focus as soon as inspection starts. Keep it active through arming and the solve, including an early hold release that returns to inspection. With inspection disabled, enter focus when the solve starts. Show only the CubeCore logo at the top center within the safe area and the tabular timer centered on both axes of the usable viewport. Hide the toolbar, navigation, session, scramble, hints, charts, controls, history and status messages visually and from keyboard navigation. Keep the active timer pad and Space handling mounted. Preserve touch capture and accessible stop instructions. No layout animation may delay the timestamp or swallow the stop press.

Show the scramble in Ready. During inspection, keep the scramble bound to the attempt but hidden. Display the inspection clock in the same position as the solve clock and preserve enabled audio and accessible cues. Switch directly to elapsed solve time without flashing the normal layout. On cancellation, stop, interruption or failure restore the appropriate review or recovery screen and relevant focus. Never show a successful save before commit. Verify the center against the viewport independently of logo height, including landscape and safe areas. Test repeated key events and touch release for exactly one recorded attempt.

### UI-03 · Animated login cube

Animate the login artwork as a three-dimensional cube. The suggested starting treatment combines slow rotation about the vertical Y axis with recognizable, valid move sequences at about three face turns per second. Count turns separately from the whole-cube rotation. The motion style and speed are tuning targets. Keep the navigation mark static and keep this decoration independent of training and lesson state.

Render a stable poster immediately, reserve its layout space, and load animation without blocking form input. Keep it decorative for assistive technology. Provide pause and resume for looping motion, pause offscreen or in a hidden tab, and use the static poster for reduced motion, unsupported rendering or failure. Verify the form remains usable with the renderer disabled.

### UI-04 · Controls matched to the choice

Replace the default-looking dropdowns across product screens and previews. Choose controls by meaning and number of options. A switch is for a true binary setting. Keep semantic native inputs where appropriate, with intentional styling and accessible labels.

- Theme retains System, Light and Dark. Prefer a labeled three-way segmented choice with a visible selected state. Language can use a compact Português / English choice or a labeled menu.
- Short mutually exclusive options such as penalties or playback speed suit a radio group or segmented choice. Session lists and longer collections suit an accessible picker or sheet that shows the current value. Avoid forcing a binary control onto a multi-value preference.
- Audit the current preference component, training session and incident controls, training harness, WEB2 preferences and scenario controls, and Sune speed. Check all new screens too. Preserve preference persistence, device-default behavior, keyboard operation, Escape and focus return for popovers, visible focus, touch targets and non-color selection cues.

For all four rules, require evidence in PT-BR and English, light and dark, at 320, 390 and 430 px and desktop. Verify 200% text, touch, keyboard and reduced motion. Include a short recording for timing transitions and login motion, plus static fallback captures. Report emulated and physical devices separately.

## Which source governs each decision?

1. [Feature specifications](../../../specs/README.md) govern behavior, authorization, evidence labels and data. Keep the [WEB2 review fixes](../../harness/reviews/web2.md) and [viewer contract](../../harness/contracts.md#web2-viewer-fixtures).
2. Use the 16 screens in [CubeCore-Mobile.fig](CubeCore-Mobile.fig) and both themes of the gallery for hierarchy, density, illustration, alignment and interaction. Inspect individual phones at 390 × 844. The outer gallery controls, frames, numbers and phone shadows belong to the review tool. Earlier mobile boards and WEB1/WEB2 captures are historical references.
3. Use [Three faces](../identity.md) for the mark. Keep [component semantics](../system/README.md) and [shared tokens](../system/tokens.json). Reconcile the differences below once in the UI package. The [screen stylesheet](screen.css) provides measurements. Keep preview-only logic, rasterized controls and synthetic data out of production.
4. The founder approved the visual direction in light and dark. Keep system appearance as the initial preference. Desktop uses the same hierarchy and components. Its exact arrangement is an implementation proposal to verify in review.

## Screen inventory

The keys below match `screen.html?view=<key>&theme=light` or `dark` in the local gallery. Exercise the routes through the relevant preview controls. A phone may scroll vertically at narrow widths or enlarged text sizes.

| Reference | First read and main action | Required states |
| --- | --- | --- |
| [Feed](product.png) · `feed` | Brand, create and inbox activity. Center Following and For you as one group. Author → media → time and source → caption → reactions. | Text and video share one post component. Solve requires eligible video. Timer identifies a source. Only sourced WCA results carry official attribution. Show active tab, saved and liked states without relying on color alone. |
| [Timer](product-dark.png) · `timer` | Ready and review show session, scramble, time, PB and recent statistics. Inspection and running follow [UI-02](#ui-02--focus-while-timing). | Use a decimal point in both languages. Separate stopped, saved and synced states. Share only when publication is implemented and explicitly confirmed. |
| [Learn](product.png) · `learn` | Sune title, rounded cube, seven moves, transport, instruction and practice action. | Reuse the [player reference](../cube-3d/README.md). Offer single-step controls, a static fallback and reduced motion. Keep the active step visible even when the move row scrolls. |
| [Community](community.png) · `members`, `private`, `requests` | Search with initial suggestions, safe private summary, request or cancel, then approve, decline or remove. | Distinguish no results, pending, following and removed. Identify people by handle as well as name. No private counts or content while access is pending. |
| [Profile](profile-dark.png) · `profile`, `privacy` | Cover and avatar, accessible settings, requests, permitted statistics and posts. Separate profile and training audiences. | Use native grouped choices. Editing either group clears success and indicates unsaved changes. Confirm only the persisted choice. Distinguish hidden statistics from no attempts. |
| [Share](profile.png) · `draft` | Owner, time, caption, optional video, audience and preview. | Preserve edits on failure. Show what will be shared. Keep private session notes out. Show the video requirement beside the attachment control. |
| [Access](access.png) · `login`, `signup`, `handle`, `code` | Compact artwork, one task per step, persistent labels and one primary action. Username follows signup. | Preserve safe fields and localize errors. Use one accessible six-digit input with paste and autofill, even if styled as cells. Keep a locked challenge locked after failed resend. Focus the empty enabled field after a new code arrives. |
| [Recovery](recovery-dark.png) · `forgot`, `mail`, `reset` | Clear instructions, neutral inbox confirmation and new password. | Match known and unknown address responses. Cover expired links, mismatch and fresh login. Keep the original account switching, sign-out and retry paths reachable. |

## Shared implementation values

Use semantic roles in component styles. The prototype's `--paper` maps to UI `--surface`. Its `--surface` maps to UI `--raised`. Copying by CSS variable name would invert the layering.

| Role | Light | Dark |
| --- | --- | --- |
| Page / ink | `#FFFFFF` / `#102436` | `#0B121C` / `#F6F9FB` |
| Raised / secondary / divider | `#F1F5F7` / `#536574` / `#E0E7EB` | `#172634` / `#A3B3C2` / `#273847` |
| Primary / on primary | `#102436` / `#FFFFFF` | `#FFBE17` / `#0B121C` |
| Link / selected tint | `#00699D` / `#E5F3FB` | `#82D1FD` / `#163953` |
| Best time ink / background | `#805000` / `#FFF2CD` | `#FFD570` / `#372C18` |
| Lesson stage | `#EDF4F8` | `#152537` |

- Keep Inter local, with tabular digits for times and metrics. At 390 px use the reference's 15 px body, 13 px secondary, 16 px form input, 30–34 px titles and about 117 px time as starting sizes. Use scalable text. Fit long times and penalties without clipping.
- Use a 4 px grid with 8 px increments. Aim for 20 px phone gutters, fluid between 16 and 24 px. Use 14–15 px control and 20 px media radii. Keep the primary action about 52 px high. Each interactive target needs at least 44 × 44 CSS px, including icon-only actions.
- The five labeled destinations are Home, Explore, Timer, Learn and Profile. Keep Timer central. Reserve the dock height plus the safe area in the scroll container. Never hide the last row, focused field or confirmation behind the dock or keyboard. Keep appearance, language and account controls discoverable.
- On desktop, adapt navigation to the available space. Center reading content around a 600 px maximum and keep auth forms around 400 px. Wider lesson views may place the cube beside instructions. Avoid scaling a fixed phone canvas. Preserve keyboard order and content priority.
- Use the brand colors for the mark, selected states, personal best and media. Keep instructional cube colors independent of the theme. Reuse the original [artwork and illustrated avatars](art.js) as local assets where useful. Provide safe avatar fallbacks. A member's own media supplies the poster for a real video.
- Aim for 120 ms reaction feedback, 180 ms selection changes and 200 ms dialog transitions. Use transform and opacity. Disable decorative movement on reduced motion. Never animate the timer value or delay a timestamp. Pair status icons with localized text and meaningful announcements.
- Retain visible control boundaries, distinct focus rings, 4.5:1 normal text contrast and 3:1 large text and meaningful UI contrast. Use the existing accessible stroke, error, success and disabled roles when needed. Check both themes after token changes.

## Principles applied

[UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/babcba7506f82f64221d38b2899698dcd046bced/src/ui-ux-pro-max) informed the chart, contrast checks, form recovery, keyboard support and motion. Use one labeled time series with an accessible text equivalent. Retain safe input on errors and focus actionable feedback. The [recorded searches](README.md#design-decisions-and-sources) explain which recommendations fit the product.

[Mobile App UI Design](https://github.com/ceorkm/mobile-app-ui-design/blob/0ad61f025fc647417d4b8fb0ca786cb493c5156a/SKILL.md) informed reachable actions, spacing by relationship, useful empty screens, and celebration at meaningful moments. Its [fitness and education guidance](https://github.com/ceorkm/mobile-app-ui-design/blob/0ad61f025fc647417d4b8fb0ca786cb493c5156a/references/industry-conventions.md) translates to a quiet personal-best marker, a readable progress indicator, and a short path from lesson to practice. Keep the established palette and the member's content in focus. Neither external repository is a runtime dependency.
