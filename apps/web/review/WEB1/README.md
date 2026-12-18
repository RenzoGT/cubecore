# WEB1 · Executor report

| Field | Value |
| --- | --- |
| Task / executor / status | WEB1 · Web · Ready for coordinator review |
| Base | [`6cc68c8e7260588b6bca9441c974363c513b293b` on `planning/sprint-0-harness`](https://github.com/RenzoGT/cubecore/commit/6cc68c8e7260588b6bca9441c974363c513b293b) |
| Branch / head | [`feat/web-foundations`](https://github.com/RenzoGT/cubecore/tree/feat/web-foundations) · The branch link resolves to the published head |
| Implementation | [`d5bbfd8` Three faces sign-in and UI](https://github.com/RenzoGT/cubecore/commit/d5bbfd873f6559b7bc2facca7f12b94f14bb1f80), [`0b693a5` enlarged-text dialog refinement](https://github.com/RenzoGT/cubecore/commit/0b693a57e6cdaeed4707415f4566ab5ae4df2fe9) |
| Contract | [BE1 handoff](backend-contract.md) · Proposed requirements at WEB1, pending authoritative SDL and HTTP examples |

## Changed paths and decisions

| Path | Change |
| --- | --- |
| [`apps/web/app`](../../app) | Replaced the starter. Added localized metadata, root and sign-in entry, preference action, and a server redirect to `/login` for direct app paths. |
| [`apps/web/components`](../../components), [`apps/web/lib`](../../lib) | Brand lockup, disabled sign-in form with explicit availability status, language selector and device/light/dark preference. Locale defaults to PT-BR. Preferences use cookies and render the page language and appearance on the server. |
| [`apps/web/public`](../../public) | Local copies of the existing Three faces marks and the licensed variable Inter font. Removed unused starter assets, including the previous favicon and Geist fonts from the app. |
| [`packages/ui`](../../../../packages/ui) | Semantic colors, spacing, type, sizes, focus and motion tokens from the design handoff. Button, labeled text field, icon, badge, desktop/mobile shell, roving-focus feed tabs, post with video controls and provenance, native modal confirmation, notice and upload progress. |
| [`apps/web/tests`](../../tests), [web README](../../README.md), and this folder | Browser checks, a labeled gallery on a separate loopback origin, reproducible instructions, contract and sanitized captures. |

The desktop entry uses the large Three faces mark alongside the form. The mobile
entry prioritizes the controls and uses the small lockup in the header. Feed
tabs use the width of the translated labels and the design's 25 px gap. The
modal initially focuses its heading so enlarged text keeps the audience and
context in view. Motion follows the platform setting. Chrome renders both
viewport profiles. The iPhone profile simulates viewport, user agent and touch.

Changes are confined to `apps/web` and `packages/ui`. The frozen dependency
installation uses the existing shared pnpm lockfile. The checkout came from
the published Git base and does not contain the coordinator's local Prisma
work. No validation was performed against that local work.

## Acceptance and observed results

| Acceptance ID or scope | Environment | Action and expected outcome | Observed | Result |
| --- | --- | --- | --- | --- |
| WEB1 / PROFILE-06 | Production Next.js build | Open feed, profile, post and preview URLs without a valid session. Expect a sign-in redirect and no resource data. | HTTP 307 to `/login`, including with a forged cookie. No post or member content in the response or rendered entry. | Pass for anonymous gate |
| PROFILE-06 | Live identity and protected resource | Restore a safe shared destination and recheck membership and access after real sign-in. | Pending BE1/WEB2. The current redirect discards the destination. | Untested |
| WEB1 | Production build, Chrome | Inspect sign-in labels, disabled state, sequential Tab focus and preference persistence. | Labeled e-mail and password fields were disabled. Skip link and the preference controls were reachable with visible focus. Language and theme persisted on reload. | Pass |
| WEB1 | Chrome desktop and iPhone 13 emulation | Check PT-BR and EN in light and dark. Expect centered tabs, readable colors and no horizontal overflow. | All language/theme/device combinations passed geometry and axe-core WCAG 2.0/2.1 A/AA checks. | Pass |
| WEB1 | Chrome 320 × 720, both themes | Enlarge text to 200%, use long Portuguese copy and reduce motion. Expect a readable dialog, touch targets and operable controls. | No horizontal overflow. The focused dialog heading stayed within the modal. Touch opened the modal and mobile navigation. Tab indicator motion and spinner animation were suppressed. | Pass |
| WEB1 | Isolated gallery, Chrome | Use keyboard to change tabs and confirm/cancel. Exercise post actions, playback, the invalid field and uploads. | Arrow/Home/Tab switched tabs and moved focus. Escape closed the dialog and restored focus. Confirm success/failure, video playback, reactions, save, error announcement, retry and both upload progress modes passed. | Pass |

## Commands and exit codes

- `pnpm install --frozen-lockfile` · 0, Node 24.15.0 and pnpm 9.11.0.
- `pnpm verify` · 0, 42 files and 43 acceptance IDs checked, 4 harness tests, lint, type checks, 1 Nest unit test, 1 Nest HTTP test and both builds.
- `node apps/web/tests/web1.test.mjs /tmp/cubecore-web1-tools apps/web/review/WEB1` · 0, 5 browser test groups in Google Chrome 159.0.8154.112.
- `git diff --check` · 0.

The restricted shell denied local HTTP binding. The passing run used local
execution with sockets enabled for the Nest HTTP test and browser test servers.

## Screenshots

| Surface | Desktop, Chrome 1440 × 900 | iPhone 13 profile, Chrome emulation 390 × 664 |
| --- | --- | --- |
| Sign-in, light · PT-BR | [Desktop light](entry-desktop-light.png) | [Mobile light](entry-iphone-13-light.png) |
| Sign-in, dark · EN | [Desktop dark](entry-desktop-dark.png) | [Mobile dark](entry-iphone-13-dark.png) |
| Isolated gallery, light · PT-BR | [Desktop light](gallery-desktop-light.png) | [Mobile light](gallery-iphone-13-light.png) |
| Isolated gallery, dark · EN | [Desktop dark](gallery-desktop-dark.png) | [Mobile dark](gallery-iphone-13-dark.png) |

[Confirmation at 320 px and 200% text, light](dialog-320-text-200-light.png) ·
[Dark](dialog-320-text-200-dark.png)

## Known gaps and next gate

Live sign-in, session issuance, renewal, authorized destination restoration and the
server-side feed are pending. The gallery's post, playback, upload and
confirmation outcomes are synthetic. Physical iOS/Android devices, Safari/WebKit
and screen readers still need manual coverage. The dark palette and new
desktop composition are ready for design review. WEB2 starts after coordinator
acceptance and the BE1 contract review.

## Rollback

Revert the evidence commit and then `0b693a5` and `d5bbfd8` in that order on
the relevant branch. Use a revert commit to preserve published history, and
rerun `pnpm verify` after the revert. The slice has no server schema, storage
migration or infrastructure changes.
