# WEB2-UI review · Accepted

[PR #4](https://github.com/RenzoGT/cubecore/pull/4) · [Original scope](../prompts/web2-ui.md) · [Visual standard](../../design/studio/frontend.md) · [Original correction prompt](#handoff)

## Retest

Accepted [14ee865](https://github.com/RenzoGT/cubecore/commit/14ee865de1fdc86df46ea47e838e770648dec753) in [PR #4](https://github.com/RenzoGT/cubecore/pull/4). Verified the [merge](https://github.com/RenzoGT/cubecore/commit/97e037c7032ff6d6062a6e30f92b301a3dab13fb) against the expected tree and checked the [main workflow](https://github.com/RenzoGT/cubecore/actions/runs/50409158755). See the [correction evidence](../../../apps/web/review/WEB2-UI/corrections.md).

| Original finding | Observed on the corrected branch |
| --- | --- |
| Feed visibility | Both tabs omit the private post and its media requests while pending and after removal. Approval enables playback. Public discovery respects the separate training audience. |
| Timer draft | Three attempts at 8.42, 8.17 and 8.42 s kept separate drafts. Reopening the first restored its caption, clip and time. |
| Cube keyboard | With focus inside the frame, arrow keys, Home and End kept facelets and progress aligned. Space also passed in both motion modes. No browser exceptions occurred. |
| Navigation | A scrolled feed opened Learn and Timer at the top. Back and Forward restored the previous offsets at 320 and 390 px. |

The coordinator used a clean export on Windows with Node 24.13.0, pnpm 9.11.0 and Chrome 159.0.8154.108. Frozen installation, `pnpm verify`, WEB1 (5/5), WEB2 (11/11), WEB2-UI (9/9) and three additional browser checks passed. The UI suite captured the 16 views in both themes. Phone sizes and touch were emulated. Physical devices and live services remain unverified. Production access stays closed. This acceptance covers the client and its isolated previews.

## Original review

Reviewed `feat/web-visual-refresh` at [a24d67a](https://github.com/RenzoGT/cubecore/commit/a24d67ae2473a5ca4614c73ef89a376c56cc735c) against `c81a9f5b82aec970590d912e5d7962c872882abe`. The first review requested the four corrections below. All reproductions used synthetic accounts on the loopback preview. The production sign-in gate passed. These results establish no live data exposure.

## Reproduction and acceptance

### 1. Pending followers can play the private member’s sample video

In English, open `/profile/lu` as Mio. The [private profile](web2-ui/pending.png) says the request is pending. Open Home → Following in the same session. [Lu’s post](web2-ui/visible.png) shows a caption, a time of 8.42 s and a video. Play sample video loaded `/art/solve.webm` with playable frames. The [fixed author and clip](https://github.com/RenzoGT/cubecore/blob/a24d67ae2473a5ca4614c73ef89a376c56cc735c/apps/web/tests/web2/product-preview.tsx#L59-L65) reach the [feed without viewer eligibility](https://github.com/RenzoGT/cubecore/blob/a24d67ae2473a5ca4614c73ef89a376c56cc735c/apps/web/tests/web2/product-preview.tsx#L542-L548). This is a separate sample from the protected post detail.

Use the same relationship and audience rules for the feed and the profile. Keep the gallery populated with eligible content. Test pending → approved → removed in both tabs. Verify that an unauthorized member cannot see the post, poster or controls or start a media request for it. Exercise the [PROFILE-04 and PROFILE-05](../../../specs/profiles/README.md) fixture cases again. Live media authorization remains a backend gate.

### 2. Starting another attempt silently changes an edited draft

As Ada, open Timer → Share time at 8.42 s. Enter “My 8.42 recording” and add the sample video. Return to Timer via the dock, start and stop a sample attempt, then choose Share time → Preview post. The [preview](web2-ui/mixed-draft.png) pairs the old caption and video with 8.17 s and a Solve badge. [Draft props](https://github.com/RenzoGT/cubecore/blob/a24d67ae2473a5ca4614c73ef89a376c56cc735c/apps/web/tests/web2/product-preview.tsx#L549-L570) combine the latest timer value with previous edits.

Bind the draft to the selected attempt. Preserve the first draft on cancellation. A different attempt must start clean or require an explicit replacement decision. Cover two successive attempts, returning to the original and confirming the intended post. Keep publication simulated.

### 3. Keyboard input inside the cube bypasses the lesson

Open Learn with 3D enabled. Click the cube canvas, then press ArrowRight. The [embedded player](https://github.com/RenzoGT/cubecore/blob/a24d67ae2473a5ca4614c73ef89a376c56cc735c/apps/web/tests/web2/cube/stage.html#L7-L11) reads a missing speed control and throws a TypeError. End advances the renderer to progress 7 while the parent still highlights R at step 1 with its slider at zero. See the [solved cube and stale lesson](web2-ui/cube-end.png).

Route keyboard actions through the same lesson state as the outer controls. Test ArrowRight, End, Home and Space with focus inside the frame. Assert no page errors and compare facelets, progress, active move and instructions. Retain reduced motion and the static fallback.

### 4. Navigation carries the previous scroll offset into the next screen

At 390 × 844, scroll to the bottom of the feed. Open Learn from the dock. The [new view](web2-ui/scroll-check.png) opens with its toolbar 213 CSS pixels above the viewport and part of the cube missing. [Focusing the title](https://github.com/RenzoGT/cubecore/blob/a24d67ae2473a5ca4614c73ef89a376c56cc735c/apps/web/tests/web2/product-preview.tsx#L428-L430) prevents scrolling without setting a destination position.

Reset forward navigation to the top, focus the destination and handle browser history restoration separately. Test sign-in to a deep link and Feed → Learn → Timer at 320 and 390 px. Inspect the heading position before any capture helper resets scrolling.

## Verification

- Reviewed a clean export of the submitted SHA on Windows with Chrome 159.0.8154.108. Frozen install, `pnpm verify` and [GitHub CI](https://github.com/RenzoGT/cubecore/actions/runs/50404387940) passed.
- Ran the browser suites separately. WEB1 passed 5/5, WEB2 passed 11/11 and WEB2-UI passed 5/5, including capture of all 16 views in both themes. Additional interaction checks reproduced the four issues above.
- Compared feed, timer and Learn with the light and dark Studio boards. The tab group is centered and the rounded Sune renderer is present. The 30 px header uses the 2×2 reduction under the [existing identity rule](../../design/identity.md). The primary mark remains 3×3.
- [Submitted instructions and evidence](https://github.com/RenzoGT/cubecore/blob/a24d67ae2473a5ca4614c73ef89a376c56cc735c/apps/web/review/WEB2-UI/README.md) describe the preview setup. Browser emulation does not establish physical phone behavior. Live identity, uploads, provider calls and persistence remain outside this packet.
- Rollback before merge consists of leaving the branch in draft. No application change or deployment is part of this review.

## Handoff

Archived after the [successful retest](#retest). The prompt below records the original assignment.

```text
You own the CubeCore frontend. Correct WEB2-UI on the existing branch and keep the approved visual direction. Respond in Brazilian Portuguese. Write code, commits and repository documentation in English. Keep product copy bilingual.

Repository: https://github.com/RenzoGT/cubecore
Branch: feat/web-visual-refresh
Draft PR: https://github.com/RenzoGT/cubecore/pull/4
Reviewed head: a24d67ae2473a5ca4614c73ef89a376c56cc735c
Review and screenshots: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/reviews/web2-ui.md

Use a dedicated checkout. Fetch origin and inspect status. Resume origin/feat/web-visual-refresh with its existing history. Verify that it contains the reviewed head and preserve newer work. Read the review from origin/main with git show origin/main:docs/harness/reviews/web2-ui.md. Read AGENTS.md, the original WEB2-UI packet, the visual standard and the WEB2 review. The latest correction instructions take precedence over the original branch setup.

Fix all four cases in the review. Enforce feed eligibility for pending and removed followers. Keep timer drafts bound to the selected attempt. Synchronize cube keyboard input and lesson controls. Reset forward-navigation scroll and focus without breaking history. Add browser regressions for each reproduction, including assertions before screenshot helpers reposition the viewport.

Work in apps/web and packages/ui. Keep fixtures isolated, the production gate closed and the existing brand rule intact. Leave the API, shared planning, lockfile and unrelated changes untouched. Do not expand into live services or WEB3.

Run pnpm verify and the WEB1, WEB2 and WEB2-UI browser suites. Update apps/web/review/WEB2-UI/ with reproduction results and captures in both themes. Report the starting and final SHAs, changed paths, commands, results, untested devices and rollback. Push focused commits to the same branch to update PR #4. Do not force-push, create a second PR, merge or deploy.
```
