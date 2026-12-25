# WEB4-INT-R9-ACCEPTANCE

Independent product review of #103 on Windows, December 25, 2026. Report branch `docs/herdr-11-r9-app`.

## Verdict by SHA

| Revision | Verdict |
| --- | --- |
| #103 and `fix/social-integration-r6` at `469dde8d73858bb8bc2dfc8362f43665b592f8a5`, tree `8a5480cae2f5608213999db760d8eeae4d935a19` | **Hold R9 acceptance.** Routine Timer, pending saves, same-account draft reconfirmation and sign-out feedback passed in the tested supported Chrome flows. First presentation during sign-out and refusal on an incompatible browser remain independently unverified. |
| #103 with brand main `4f7badc5f7899cabd579d061497d0e0866c7539a`, computed tree `dbd3d813a72a175e190c2e8cd35d4566108c645e` | **Same hold.** The routine flows passed again. The separate Drafts screen, two-account recovery and the 3×3 mark also passed here. |
| #62 at `960117101ef14cb5eb31e7b725c4ed99835e51c4` | Historical submission included in #103. The ancestry check also includes #94 at `75d77e55d486cf92923ed237ed5503e193447a98`. The observed R9 scenarios give no separate acceptance to #62. |
| G2, merge and release | G2 remains pending, including the connected lesson-to-practice journey and dated WCA provenance. Merge and release decisions stay with the coordinator. Local results cover synthetic accounts and providers. |

`git ls-remote` matched both published #103 refs and main before testing and at handoff. Their merge base is `f8316be6cbeb3c932c2150735a961a1407b70810`. A conflict-free `git merge-tree --write-tree` computed the combination in disposable objects. I used one serial snapshot and compared tracked files to each exact tree through a temporary Git index with the repository's Windows line-ending settings. The earlier t3v session ended without a verdict and its partial work was left untouched. [Planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md) · [Board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md) · [Round handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md)

## Findings and author follow-up

1. **P1 acceptance gap — first presentation during sign-out.** The earlier R8 retest observed A's private frame on activation before tab closure. R9 adds a worker-drawn cover and checks local access before uncovering a returning tab. Both current runs reached locked UI on the peer after offline sign-out. Installed Chrome under the supported browser driver reported the peer as `visible` even after the foreground tab changed, so there were zero qualifying hidden-to-visible samples on either tree. This leaves the first frame during sign-out, the open-tab warning while a peer is unable to confirm, and the pending-server variant open for independent T3b/T3c acceptance. The owner should arrange an independent presentation check on the exact combination with a permitted observer, a sensitivity control and the normal-return control. Keep the existing first-frame requirement. AUTH-07, AUTH-08, TIMER-07, SOCIAL-01. [R8 retest](https://github.com/RenzoGT/cubecore/blob/d0b2656/docs/harness/reviews/herdr-11-retest-r8.md) · [R9 implementation and author evidence](https://github.com/RenzoGT/cubecore/blob/469dde8d73858bb8bc2dfc8362f43665b592f8a5/apps/web/review/WEB4-INT/README.md#r9--private-content-is-covered-before-its-tab-can-stop)
2. **P2 usability finding and acceptance gap — incompatible browser refusal.** Source review shows the cover must be prepared before a private view opens. Its failure falls back to generic verification feedback. The author fixture removed the canvas feature and recorded zero draft insertions, view claims and Timer pads, then found the stored draft in its positive control. The installed Chrome supports the cover. Independent refusal remains unverified on a naturally incompatible browser. The author should verify the approved support boundary in a real browser, including work recovery, and give users actionable compatibility feedback for this refusal. AUTH-07, TIMER-07, SOCIAL-01. [Cover](https://github.com/RenzoGT/cubecore/blob/469dde8d73858bb8bc2dfc8362f43665b592f8a5/apps/web/features/web2/cover.ts) · [Recorded matrix](https://github.com/RenzoGT/cubecore/blob/469dde8d73858bb8bc2dfc8362f43665b592f8a5/apps/web/review/WEB4-INT/data/r9-matrix.json)

## Independently observed UI

Built both revisions with `be3-training-2`. Used installed Chrome 159.0.8154.113, Node 24.13.0, pnpm 9.11.0, Go 1.27.5 and PostgreSQL 17.12. The app, Go API and fixture control listened on loopback ports 45110–45112, with a fresh fixture database per tree on port 55511. The repository fixture supplied only the synthetic identity proof and mailbox. Session issuance, logout and account changes went through the product forms. Offline checks used the browser driver's offline setting.

| Scenario | Published head | Combined tree |
| --- | --- | --- |
| TIMER-01/02 and TIMER-07 · ordinary Timer and pending saves | Keyboard solve saved online, Share offered, offline solve saved after enrollment, and sync reduced pending operations from 3 to 0. | Same observed results, including a 3-to-0 queue. |
| SOCIAL-01 · stored draft awaits fresh online confirmation | Offline Share reported a local draft. Reload showed the hidden notice and no editor. Reconnection opened the stored draft, and a second loss and reconnect restored the saved caption. | Same Timer observations. On `/drafts`, the existing list hid the caption with the account-confirmation notice on loss and restored it on reconnect. |
| AUTH-07/08 · logout feedback and recovery | Offline logout showed “Training locked” and the pending connection notice. The peer reached locked UI. Reconnecting and signing back in restored the original caption. Online standalone logout reached `/login`. | Same. Following reconnect, a second synthetic account signed up through the normal form and saw an empty Drafts list. Its online logout reached `/login`. Signing in as A restored A's draft. |
| 3×3 brand · desktop Chrome, 390 px entry in both themes and offline Timer | Entry used the legacy small mark and favicon. This is the pre-brand branch. | Entry used the canonical SVG in both themes, favicon matched the canonical art, and the offline Timer used the canonical icon. A desktop Drafts capture also shows the new mark. |
| Tab return and performance | A settled peer showed locked UI after sign-out. The driver gave no real background-activation sample. | Same. The online save label was detected 7 ms after the keyboard stop helper returned in one run. This samples UI response in that run. Frame pacing, resource cost and compositor reveal latency remain unmeasured. |

The production entry without the test provider showed a disabled sign-in control on both trees. Independent observations cover steady UI states and ordinary input. Held viewer replies, mixed-version adoption, stopped or stalled peers, real browser discard or BFCache restoration, OS sleep, small tab previews, mobile devices, Safari, Firefox and live providers remain outside this run.

## Recorded author matrix

I inspected the raw R9 data. The final `m4r9*` batch contains **65/65** passing scenarios. Earlier full batches were **62/65** and **63/65**. Across the final-build activation repetitions the count is **62/65**, with three failures while preparing the Timer in the stalled, paused and pending variants. The author also retained a failed elapsed-time assertion in a separate stopped-presentation run. The author reports no sampled A marker in the final R9 activation runs that reached the subject. The R8 control recorded the marker. The final ordinary-return samples reported cover durations of 0 ms on Drafts, Timer history and Timer drafts, and 15 ms on attachment. The reported longest interval between samples across the final full run was 30 ms.

The author retains limits for a process stopping before the cover paints, a visible window whose whole process stops, and a stop during a remaining gate read. I did not execute the author capture, pause, suspension, session manipulation or incompatible-feature fixtures. The raw file describes published-head evidence. The independent combined-tree results are listed above. [R9 report](https://github.com/RenzoGT/cubecore/blob/469dde8d73858bb8bc2dfc8362f43665b592f8a5/apps/web/review/WEB4-INT/README.md#r9--private-content-is-covered-before-its-tab-can-stop) · [Raw matrix](https://github.com/RenzoGT/cubecore/blob/469dde8d73858bb8bc2dfc8362f43665b592f8a5/apps/web/review/WEB4-INT/data/r9-matrix.json)

## Checks and retained evidence

| Check | Result |
| --- | --- |
| `pnpm --filter web build` and `pnpm --filter web lint` | Exit 0 on head and combination. Both builds completed the Next TypeScript step. |
| `node --test apps/web/tests/social/integration/unit.test.mjs` | 14/14 on both trees. |
| `pnpm --filter web test:training` | 59/59 on both trees. |
| `pnpm check:specs` and `pnpm test:harness` | Exit 0 on the assigned base, combination and final report worktree. The final root check covered 124 files and 43 acceptance IDs, and all 8 harness tests passed. |
| `git diff --cached --check` | Exit 0 on the staged report. |

The first head build and unit run failed with a snapshot located under `node_modules`. After relocating the snapshot and restoring the frozen offline install, both passed. An initial tree audit used the wrong line-ending setting and passed on rerun with the repository setting. Early browser assertions for the save label and B's empty-state punctuation timed out and were corrected before the retained runs. The document-visibility timeout persisted on both trees. The motion performance runner uses unrestricted ephemeral ports and direct browser instrumentation, so I left that check unrun. Full `pnpm verify`, the full Go suite and the full 65-case browser matrix were outside this scoped run.

Local logs, Chrome screenshots and JSON, the combined-tree audit and the stopped synthetic database are retained under `node_modules/.herdr-11-r9-app-review/`. The primary browser files are `head-final/browser.json` and `combined-final/browser.json`. PostgreSQL completed a clean fast shutdown after its checkpoint outlasted the initial command wait. The review used the reserved ports only and kept sampled free space above 3 GB on C.

## Rollback

Keep sign-in disabled while the P1 acceptance gap is open. If the coordinator later needs to back out R9, revert `469dde8d73858bb8bc2dfc8362f43665b592f8a5` through the normal integration process and retain the 3×3 main changes. R9 adds no storage or API migration. Preserve drafts, attachments, queued solves, offline grants and pending sign-outs. Reverting R9 restores the R8 first-presentation risk. Keep older cached clients and independent session issuers disabled until the rollout boundary is qualified.
