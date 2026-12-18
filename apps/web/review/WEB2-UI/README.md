# WEB2-UI review

Base `c81a9f5b82aec970590d912e5d7962c872882abe` · Branch `feat/web-visual-refresh` · Preview contract `be1-viewer-1`. The responsive and interaction regressions are recorded alongside the screenshot evidence.

The actual Next.js entry at `/` and `/login` uses the refreshed Three faces layout, local Inter, device appearance by default and explicit Light and Dark modes. The email, password and submit controls are disabled. Language and appearance are the only preferences written by the production entry. WEB1 is still a component gallery on its own loopback origin. The existing WEB2 preview is the interactive product review surface. Its session, recovery, relationships, feed, times, video attachment and Sune setup are simulated in memory. The rounded renderer reads the approved Sune poses in that preview. [Frontend standard](../../../../docs/design/studio/frontend.md) · [WEB2 retest](../../../../docs/harness/reviews/web2.md)

For the current branch results and corrective captures, see the [PR #4 retest](corrections.md). The paired boards below preserve the initial visual submission.

## Open the preview

Use Node 24 and pnpm 9.11.0. Run from the repository root.

```sh
pnpm install --frozen-lockfile
WEB1_TOOLS="$(mktemp -d)"
npm install --prefix "$WEB1_TOOLS" --no-package-lock --no-audit --no-fund \
  esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/web2/server.mjs "$WEB1_TOOLS"
```

Open [the loopback preview](http://127.0.0.1:4172). Add `?lang=en&theme=dark` for English and explicit Dark or use the preference controls. Use **Preview controls** below the product to fill fixture credentials, read the code, retrieve a simulated reset link, advance the clock or select a failure. Appearance and language sit in the signed-out header and below the signed-in preview. The profile icon in the signed-in header opens account switching and sign-out. A hard reload starts a fresh fixture. Use **Switch account** to keep the tab's simulated relationships while changing viewers.

## View map

| Studio view                 | Preview route or flow                                                                                                                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Feed · `feed`               | `/feed` or **Home** after sign-in. Try both tabs, like, bookmark and comments.                                                                                                                                                                |
| Timer · `timer`             | `/timer` or **Timer**. Activate the large time to enter the running state, then stop to reveal a different sample time. **Share time** retains it in the draft.                                                                               |
| Sune · `learn`              | `/learn` or **Learn**. Select a move, step with the transport controls and choose **Practice this case**. `/practice/sune` shows the inverse setup and returns to the same lesson step. Open `/learn?cube=static` before sign-in to force 2D. |
| Explore · `members`         | `/members` or **Members**. Initial suggestions filter by name or handle. Try an unmatched query for the empty state.                                                                                                                          |
| Private profile · `private` | Sign in as Ada and open Lu under **Members**, or sign in from `/profile/lu`. Request to follow, then cancel or switch to Lu to review the request.                                                                                            |
| Requests · `requests`       | `/requests`, the inbox in Home or **Requests** on your own profile. As Lu, the fixture starts with one pending request. Approve or decline. Removing a follower asks for confirmation.                                                        |
| Own profile · `profile`     | `/profile/<your-handle>` or **My profile**. The capture uses Lu's profile after opening the same preview as Ada and requesting to follow.                                                                                                     |
| Privacy · `privacy`         | `/settings/privacy` or the settings icon on your profile. Edit either audience after a save and switch viewers to check the last persisted fixture values.                                                                                    |
| Post draft · `draft`        | From a stopped Timer choose **Share time** to open `/draft/<attempt-id>`. Use **Earlier drafts** to reopen an older attempt. Attaching a sample video enables the Solve badge in the preview.                      |
| Login · `login`             | `/` or `/login` on the local preview. The production comparison uses the actual Next.js `/login`.                                                                                                                                             |
| Registration · `signup`     | Login → **Create account**. Use a synthetic name, an unused `@cubecore.example` email and the displayed preview password.                                                                                                                     |
| Username · `handle`         | Registration → **Continue**. Try a taken handle, edit it, then choose **Create account**.                                                                                                                                                     |
| Verification · `code`       | Create a username for email verification. Signing in to an existing fixture account opens the related sign-in challenge. Both use one labeled six-digit field with paste and autofill semantics.                                              |
| Recovery request · `forgot` | Login → **Forgot your password?**                                                                                                                                                                                                             |
| Inbox confirmation · `mail` | Recovery → **Send reset link**. Known and unknown addresses receive the neutral response. The separate preview mailbox shows any sample link.                                                                                                 |
| New password · `reset`      | In **Preview controls**, open the simulated reset link for a fixture account. Save a new password, then sign in again.                                                                                                                        |

## Screenshots and visual comparison

The mobile panels use Chrome's iPhone 13 emulation at 390 × 844 CSS px. Each pair is the Studio reference followed by the implementation, left to right, with the original pixel dimensions. The preview pairs are PT-BR. The desktop examples use 1440 × 900 and English. The standalone Next.js comparisons use PT-BR at the same mobile size and 1440 × 1000 on desktop. The base is the local dev render at the recorded SHA, with the development indicator hidden. The refreshed render comes from `next start`.

| Group and order                             | Light                                            | Dark                                            | Observed differences                                                                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Feed, Timer, Sune                           | [Light](captures/product-light.webp)             | [Dark](captures/product-dark.webp)              | The tabs center as a pair. The feed reuses the authored geometry for its sample poster and uses a playable illustration. The historical chart and stopped result are distinct. Sune keeps the cube, move strip, transport and practice action in the reading order. |
| Search, private profile, requests           | [Light](captures/community-light.webp)           | [Dark](captures/community-dark.webp)            | Rows use fixture members and handles. Counts and posts are withheld on the private profile until the preview grants access. Request action icons have member-specific accessible names.                                                                             |
| Own profile, privacy, draft                 | [Light](captures/profile-light.webp)             | [Dark](captures/profile-dark.webp)              | Profile metrics and posts use the WEB2 fixture projection. Privacy retains explanatory text and visible native radios. The draft keeps a visible caption label and shows the viewer's saved profile audience.                                                       |
| Login, registration, username, verification | [Light](captures/access-light.webp)              | [Dark](captures/access-dark.webp)               | The form order follows the screens. The original field and action semantics remain, including the single labeled verification control and cooldown. Account preferences use compact native selectors.                                                               |
| Recovery request, inbox, new password       | [Light](captures/recovery-light.webp)            | [Dark](captures/recovery-dark.webp)             | The example reset link lives in the preview mailbox outside the product. The inbox screen remains neutral and provides a return to sign-in.                                                                                                                         |
| Next.js entry before and after · mobile     | [Light](captures/entry-mobile-light.webp)        | [Dark](captures/entry-mobile-dark.webp)         | The new entry uses the compact artwork, form and visible closed-sign-in notice.                                                                                                                                                                                     |
| Next.js entry before and after · desktop    | [Light](captures/entry-desktop-light.webp)       | [Dark](captures/entry-desktop-dark.webp)        | The older desktop split gives way to a centered form with a compact media banner.                                                                                                                                                                                   |
| English desktop examples                    | [Login, Feed, Sune](captures/desktop-light.webp) | [Login, Feed, Sune](captures/desktop-dark.webp) | The five destinations move to a sidebar and the reading column stays approximately 600 px wide.                                                                                                                                                                     |

[320 px 2D fallback in Dark](captures/fallback-320-dark-en.png). The fixed dark and light artwork is taken from the approved Studio illustration and avatars, with an original loop for the fixture attachment. WebGL 2 enables pointer orbit on the rounded stage. The seven move controls and fallback render the same boundary poses. Normal playback advances between whole poses and reduced motion uses single-step movement. [Rounded renderer and license](../../../../docs/design/cube-3d/README.md) · [UI UX Pro Max guidelines](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) · [Mobile App UI Design guidelines](https://github.com/ceorkm/mobile-app-ui-design)

## Verification

Run from the repository root after preparing the tools above. Pass a temporary output directory to capture the test images individually.

```sh
pnpm verify
node apps/web/tests/web1.test.mjs "$WEB1_TOOLS"
node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
node "$WEB1_TOOLS/node_modules/playwright/cli.js" install firefox webkit
WEB2_BROWSER=firefox node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
WEB2_BROWSER=webkit node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
node apps/web/tests/web2-ui.test.mjs "$WEB1_TOOLS" /tmp/cubecore-web2-ui-captures
git diff --check
```

| Check                                                      | Observed on Linux                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node 24.15.0, pnpm 9.11.0, frozen install                  | Exit 0 with the repository lockfile.                                                                                                                                                                                                                                            |
| `pnpm verify`                                              | Exit 0 for specs, harness, lint, type checks, Nest unit and end-to-end tests, and production builds.                                                                                                                                                                            |
| WEB1 · Chrome 159.0.8154.112                               | 5/5. Production redirects private and preview paths, including the product routes and sample asset paths, with or without a forged session cookie. Both themes and languages, device default, disabled credentials, focus and axe passed.                                       |
| WEB2 · Chrome 159.0.8154.112, Firefox 146.0.1, WebKit 26.0 | 11/11 in each engine. Account isolation, authorization of the same post across viewers, request approval and removal, and safe return paths passed.                                                                                                                             |
| AUTH-03 · WEB2                                             | Five wrong guesses followed by a service failure on resend at exactly 60 seconds kept confirmation disabled before expiry. A successful keyboard resend focused the empty enabled input and accepted the replacement code.                                                      |
| PROFILE-05 · WEB2                                          | Editing either audience cleared the saved confirmation. Ada saw the last saved values while Lu's change was unsaved. An explicit second save hid training statistics while keeping the profile readable.                                                                        |
| WEB2-UI · Chrome 159.0.8154.112                            | 5/5 with captures. Both locales and explicit themes at 320, 390 and 430 px, 44 px dock targets, touch and keyboard, 200% text at 320 px, reduced motion, functional WebGL, a sampled Dark stage pixel and the 2D fallback, navigation dock padding with simulated safe-area insets and axe WCAG A/AA rules passed. |

The browser suites used Playwright 1.58.2 and axe-core 4.11.1. WebKit ran on Linux with the host's compatible shared libraries. Chromium used SwiftShader to exercise WebGL without physical GPU evidence. The safe area check used Chromium's emulated insets. Physical iOS Safari, Android Chrome, viewport changes from software keyboards, assistive technology and GPU power/performance remain untested. The WEB2-UI-specific interactions ran in Chrome. The WEB2 authorization checks cover the fixture boundary. BE2 owns live identity, mail delivery and backend enforcement. WEB3–WEB5 and the integration reviews own real timing, persistence, publishing, live media, practice records and WCA data.

## Rollback

Before merge, the coordinator can close the draft or withhold approval of the task branch. After merge, revert the WEB2-UI integration through a reviewed PR. If the branch was merged with a merge commit, use `git revert -m 1 <web2-ui-merge-sha>` on a rollback branch. If it was squash-merged, revert the squash commit. Rerun `pnpm verify` and WEB1/WEB2 from the rollback revision. The change requires no data migration.
