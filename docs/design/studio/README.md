# CubeCore · Approved mobile screens

**Approved frontend reference · 18 December 2026.** Follow the [implementation standard](frontend.md) and [WEB2-UI packet](../../harness/prompts/web2-ui.md). This PT-BR prototype builds on [Three faces](../identity.md), the [component study](../system/README.md), [WEB1](../../../apps/web/review/WEB1/README.md) and the [reviewed WEB2 snapshot](https://github.com/RenzoGT/cubecore/tree/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8/apps/web/review/WEB2). The prototype illustrates the visual target. Track implementation separately on the [delivery board](../../harness/README.md).

![Three interactive product views in dark mode](product-dark.png)

## Open and compare

Open [index.html](index.html) locally in a current browser from a full checkout. No server, dependencies or sign-in required. GitHub displays the source. Keep the relative folder structure so the local Inter font, mark and [3D player](../cube-3d/README.md) resolve. Each phone is independent. Choose a group, switch Claro/Escuro or click ↗ for one view at device width. The circular arrow resets the group.

Open [CubeCore-Mobile.fig](CubeCore-Mobile.fig) in OpenPencil for 16 screens in each theme. Light boards are above dark boards. Select a screen, expand its section frames and edit the text layers. Art, control backgrounds and icons are raster fills on movable sections. The HTML and CSS control responsive geometry. The original [component masters](../system/CubeCore-System.fig) remain the source for individual controls.

| Group | Screens | Light | Dark |
| --- | --- | --- | --- |
| Produto | Feed, timer and Sune | [View](product.png) | [View](product-dark.png) |
| Comunidade | Search, private profile and requests | [View](community.png) | [View](community-dark.png) |
| Perfil | Own profile, privacy and post draft | [View](profile.png) | [View](profile-dark.png) |
| Acesso | Login, registration and verification. Continue registration for username selection | [View](access.png) | [View](access-dark.png) |
| Recuperação | Reset request, neutral inbox message and new password | [View](recovery.png) | [View](recovery-dark.png) |

## Try these paths

1. Switch the centered feed tabs, like a post and bookmark it. Compare the video Solve badge with the Timer source label. The cover is an original illustration using the project cube. A real post would use its own video poster.
2. In Timer, press the digits twice to time an attempt. Share to a draft and preview it with and without a sample video. Only the video version gets the Solve badge. Timing is illustrative. The initial best, chart and history are a fixed sample.
3. Drag the Sune cube, advance one step, try playback at half speed and start practice. Practice opens the inverse Sune setup. The lesson uses the existing seven-move player and requires WebGL. Reduced motion replaces playback with discrete steps.
4. Search for a member, request access and cancel. In Requests approve or decline, then try removing a follower. Open privacy, change an audience, save, then edit again. The unsaved state replaces the confirmation.
5. Walk through registration, username choice and a sample code, then try recovery. Account fields are read-only examples. No identity provider, credentials, storage, video upload, real email, user data or network requests are involved. Returning to a screen resets its sample state.

## Design decisions and sources

The [UI UX Pro Max search engine](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/babcba7506f82f64221d38b2899698dcd046bced/src/ui-ux-pro-max) was run against the social, sports and learning brief. Focused searches covered product, style, type, charts, icons, touch, forms and reduced motion. To reproduce the main query from that revision's `src/ui-ux-pro-max` directory run the following.

```sh
python scripts/search.py "social media community sports fitness training learning mobile" --design-system -p CubeCore --variance 4 --motion 4 --density 5 -f markdown
python scripts/search.py "training performance trend over time" --domain chart
python scripts/search.py "mobile bottom navigation touch targets" --domain ux
python scripts/search.py "error validation forms otp" --domain ux
python scripts/search.py "reduced motion micro interaction feedback" --domain ux
```

The [mobile design process](https://github.com/ceorkm/mobile-app-ui-design/blob/0ad61f025fc647417d4b8fb0ca786cb493c5156a/SKILL.md) and [education and fitness guidance](https://github.com/ceorkm/mobile-app-ui-design/blob/0ad61f025fc647417d4b8fb0ca786cb493c5156a/references/industry-conventions.md) informed the review of reach, hierarchy, user state and completion feedback.

| Existing tension | Approved treatment | What to evaluate |
| --- | --- | --- |
| The original feed used a flat cube placeholder. The post type and measurement source compete for attention. | Apply the energetic geometric style to media. Keep large neutral surfaces, the existing blue, orange and yellow palette, short captions, illustrated people and centered tabs. | Can a member distinguish a recorded time, a video and an official result? |
| A stopped timer needs to reward progress and lead to the next action. | Use Inter tabular numerals, a quiet personal-best marker, a labeled line chart and summary, then a reachable share button. Limit animation to feedback. | Is the time legible at a glance? Does sharing feel optional? |
| The old lesson board used a simplified illustration. | Keep the actual rounded cube, move order, step count, play controls and instruction in one phone viewport at 390 × 844. | Can someone find a move and continue into practice without losing context? |
| WEB2's preview mixed account controls, developer tools and content. | Keep the prototype controls outside the phones. Separate access requests, profile and training audiences. Use 44 px touch targets and a visible unsaved state. | Can a member predict who can read the last saved training history? |
| The app spans new and returning members. | Give returning members direct navigation, show suggestions before a search, and keep account tasks sequential. Save the brightest accent for the main dark action. | Test focus recovery, inline errors, retained safe fields, password manager support and code paste in the real client. |

The recommendation engine also suggested a rose palette and a marketing showcase. The existing identity and signed-in product flows take precedence. This study does not change product scope or release gates.

## Evidence and limits

Chrome on Windows loaded all 16 views at 320, 390 and 430 CSS px in both themes. All 96 loads fit the viewport horizontally and resolved their images. At 320 px the move strip scrolls horizontally to retain touch targets. Exercised tab switching, reactions, comments, timer-to-draft, preview badge, 3D step and practice, search, requests, privacy re-edit and signup. Also opened the board as a local file in Chrome and checked theme propagation and four board widths. OpenPencil CLI 0.18.0 reopened and rendered the saved document.

The examples use fictional members and reset between pages. They do not implement backend authorization, offline persistence, WCA status or a competition timer. Before release test the actual bilingual components with assistive technology, enlarged type, device keyboards and physical phones. Preserve the [verified WEB2 behavior](../../harness/reviews/web2.md).
