# WEB2-UI correction retest

Starting and reviewed head `a24d67ae2473a5ca4614c73ef89a376c56cc735c` on `feat/web-visual-refresh`. The review was read from `origin/main` at `8f2a790f5609912bbe3bd862df7526d246afd901`. The branch retains the existing PR and Three faces identity. [PR #4](https://github.com/RenzoGT/cubecore/pull/4) · [Coordinator review and original reproductions](https://github.com/RenzoGT/cubecore/blob/8f2a790f5609912bbe3bd862df7526d246afd901/docs/harness/reviews/web2-ui.md)

## Reproduction and result

The same four regressions failed on a clean export of the reviewed head with Chrome 159.0.8154.112 on Linux. The corrected preview passed the scenarios below. Each screenshot uses a 390 × 844 CSS pixel viewport. Panels in a single file are ordered left to right.

| Review case                               | Reviewed head                                                                                                                                                                      | Corrected preview                                                                                                                                                                                                                                                                                                                                                                                                        | Light and dark evidence                                                                                                                      |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Feed eligibility · PROFILE-04, PROFILE-05 | Mio's request was pending and Lu's private solve still appeared in Following.                                                                                                      | Pending and removed viewers see the public lesson in both tabs. Neither tab renders Lu's post, poster or playback control or requests the sample media for that post. Between approval and removal, both tabs render the solve and play the local clip. Changing Lu's profile to public allows discovery in For you while keeping owner-only statistics hidden. Making it private again removes the post from both tabs. | Pending, approved, removed · [Light](corrections/feed-light.webp) · [Dark](corrections/feed-dark.webp)                                       |
| Attempt-bound draft                       | The second result showed 8.17 s with the first attempt's “My 8.42 recording” caption and attached video.                                                                           | The 8.17 s draft starts empty and previewing without video omits Solve. Cancelling confirmation preserves the 8.42 s draft. Browser history and **Earlier drafts** reopen the selected draft with its own result, caption and video. Confirmation displays the intended 8.42 s draft. A later attempt with the same numeric time starts clean.                                                                           | Clean second draft and original confirmation · [Light](corrections/draft-light.webp) · [Dark](corrections/draft-dark.webp)                   |
| Sune keyboard                             | ArrowRight in the frame threw because the embedded player read a missing speed input. End put the embedded renderer at 7 while the lesson slider stayed at 0 and R stayed active.  | The frame sends keys to the lesson, which owns the step and playback. With focus on the canvas, ArrowRight, End, Home and Space keep all 54 facelets, slider, active move and instructions aligned with no page errors. Space advances one step with reduced motion. The existing 2D fallback and practice return also pass.                                                                                             | End pose · [Light](corrections/cube-light.png) · [Dark](corrections/cube-dark.png)                                                           |
| Scroll and focus                          | Signing in to Learn from a deep link retained a 213 px scroll offset in the reviewed export. The coordinator also reproduced the offset when opening Learn from the scrolled feed. | The deep link and Feed → Learn → Timer start at scroll position zero with focus on the destination heading at 320 and 390 px. Browser Back and Forward restore each entry's previous position. The runner checks the heading, focus and toolbar position before any screenshot helper can move the viewport.                                                                                                             | Learn immediately after opening from the scrolled feed · [Light](corrections/navigation-light.png) · [Dark](corrections/navigation-dark.png) |

The feed takes its eligible post from the same fixture projection used by the protected post detail. The sample WebM and poster remain generic loopback assets also used by the draft. The test asserts that a denied feed never requests them for Lu's post. Live media authorization and signed URL expiry remain backend integration checks. Timer attempts, draft edits and publication confirmation are simulated within the preview session.

## Commands and results

Node 24.15.0, pnpm 9.11.0, Playwright 1.58.2 and axe-core 4.11.1 on Linux. Use the tool directory from the [preview setup](README.md#open-the-preview). All commands below passed on the correction, with the stated results.

```sh
pnpm install --frozen-lockfile
pnpm verify
node apps/web/tests/web1.test.mjs "$WEB1_TOOLS"
node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
WEB2_BROWSER=firefox node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
WEB2_BROWSER=webkit node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
node apps/web/tests/web2-ui.test.mjs "$WEB1_TOOLS" /tmp/cubecore-web2-ui-captures
git diff --check
```

| Suite                                                      | Result                                                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Frozen install and `pnpm verify`                           | Exit 0. Specs, harness, lint, types, API tests and builds passed.                                           |
| WEB1 · Chrome 159.0.8154.112                               | 5/5. The build denies anonymous and forged-session access, including the parameterized preview draft route. |
| WEB2 · Chrome 159.0.8154.112, Firefox 146.0.1, WebKit 26.0 | 11/11 in each browser. The reviewed privacy and resend regressions passed again.                            |
| WEB2-UI · Chrome 159.0.8154.112                            | 9/9. Includes the four correction regressions and capture of the 16 approved reference pairs.               |

Changed implementation paths are under `apps/web/tests/web2/` and `apps/web/features/web2/profile-screen.tsx`. Browser coverage is in `apps/web/tests/web1.test.mjs` and `apps/web/tests/web2-ui.test.mjs`. The review ran Chromium WebGL with SwiftShader. Mobile coverage used viewport and touch emulation. Physical iOS and Android devices, software keyboards, assistive technology and hardware GPU behavior remain untested. The four correction scenarios ran in Chrome. Firefox and WebKit ran the shared WEB2 suite.

## Rollback

Before merge, leave PR #4 in draft. To roll back the correction branch, revert its correction commits newest first and push the resulting commits to the same branch. To roll back an integrated release, use the [integration rollback procedure](README.md#rollback). The preview changes require no data migration.
