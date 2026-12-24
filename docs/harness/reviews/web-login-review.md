# WEB-LOGIN · Independent review of PR #54

**Verdict — changes requested.** The first online Timer navigation paints the older theme after an offline change. This reproduces on the submitted head and on Atlas R2.1. The dedicated login suite also has a repeatable Windows Chrome failure in its system-theme emulation.

## Scope and revisions

| Role | Revision |
| --- | --- |
| Original author base and diff boundary | `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` |
| Submitted and fetched PR head, tested detached | `fd40b293a4fe63a0018557bd8b98776ca36f1cd7` |
| Fixed code and report base | `e7d0f128c81821e735d6e89002507c0cc2cd8503` |
| Disposable combination, tested detached | `58659caf60bd3e28375b160d7b9d73f293b09739` |
| Planning reference read with git show | `d61eecf5ad689e92818ecc99629b2f7ad1910117` |

The fetched author branch and PR ref matched the requested head, so there was no head delta. GitHub showed no independent review, thread or discussion entry. The original-base diff is one commit and 33 paths. Its stable patch ID, `84c14a0a52d30f102e5bd1d745d434e708e4d7dd`, matches the clean cherry-pick on the fixed code base. That combination has tree `cf1a97f11f5308050954d111ca877092c82a1f4a`. The report branch starts directly from the fixed code base. [PR #54](https://github.com/RenzoGT/cubecore/pull/54) · [Author runbook](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/review/WEB-LOGIN/README.md)

Reviewed the pinned board, round handoff, Atlas founder decisions and WEB-LOGIN decisions, plus the repository contracts, review procedure, roadmap, web packet, PRD, ADRs and auth/timer specs. Used the Studio light and dark standard with the newer WEB-LOGIN decisions for the flag, Settings-only theme choice and cube at rest. Compared Chrome views with Atlas sheets A-1, S-6 and T-3. A01 covers the login header, retained form and short animation. A06, A07 and A14 cover password and recovery states. S26–S27 cover device language and appearance. T01, T10, T14 and T16 cover ready, inspection, running and result states. N05–N06 are offline references for AUTH-08 and TIMER-01. Provider behavior and pending Atlas decisions, including the extra S28 motion control, were outside scope. [WEB-LOGIN decisions](https://github.com/RenzoGT/cubecore/blob/d61eecf5ad689e92818ecc99629b2f7ad1910117/docs/harness/parallel.md#product-decisions) · [Atlas inventory](../../design/atlas/inventory.md) · [Studio standard](../../design/studio/frontend.md) · [Auth spec](../../../specs/authentication/README.md) · [Timer spec](../../../specs/timer/README.md)

## Findings

### P2 · The Timer paints the older theme on the first online navigation

S27 calls for the saved device preference before first paint. The pending offline choice is read in the client's mount effect. Until then, the server document and loading UI use the older cookie or System. Restoring connectivity with the offline page open left the choice pending and the cookie unchanged after 1.5 s. The first online navigation updates the cookie after hydration, and the following navigation starts with the selected theme. [Client replay at device-preferences.ts:87](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/lib/device-preferences.ts#L87) · [Server first paint at layout.tsx:12](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/app/layout.tsx#L12) · [S27](../../design/atlas/inventory.md#s27)

1. In Chrome with a Light OS preference and no theme cookie, enable offline training for the synthetic member. Go offline and reopen `/training` through its service worker. In Settings choose Dark. The page turns dark and the `pending.theme` field in `cubecore-offline-preferences` is `dark`.
2. Restore connectivity and reload `/training`. Sample `getComputedStyle(document.body).backgroundColor` on each animation frame using a script registered before navigation. Defer only `/_next/static/**/*.js` by one second to make the transition easy to see. The online HTML uses System and shows a white “Checking access…” screen before the dark Timer. The service worker forwarded the online navigation. The next reload starts dark.
3. Repeat without delaying scripts, this time switching from persisted Dark to Light in the offline shell. The first online HTML still carries Dark. The sample captures navy followed by white. Pending clears once the preference cookie is saved.

| First online transition | Exact head, ms since navigation | Combination, ms since navigation |
| --- | --- | --- |
| System/Light → Dark, 1 s script delay | White at 32, navy at 1,108 | White at 49, navy at 1,180 |
| Dark → Light, no injected delay | Navy at 40, white at 65 | Navy at 53, white at 99 |

Apply the pending device theme before the first visible online paint and reconcile it with the cookie when connectivity returns. Add a regression that asserts the first visible color and the final cookie. The existing test waits for the cookie and checks a second reload, so it passes through the flash. [Existing test at login-preferences.test.mjs:620](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/tests/login-preferences.test.mjs#L620)

### P3 · The system fallback test assumes Chrome treats “no preference” as Light

On Windows Chrome 159, the Playwright `colorScheme: "no-preference"` case reported `matchMedia("(prefers-color-scheme: dark)").matches === true`. The light and no-preference queries both returned false. The app correctly drew navy for the reported preference. The assertion expected white, failed on both trees and stopped the rest of that test. The independent walkthrough simulated a missing media feature by making `prefers-color-scheme` queries unsupported in the served CSS while the browser reported Dark. The body resolved to white. Verify the active media query and exercise the unsupported-query fallback independently of the host. [Failing assertion at login-preferences.test.mjs:117](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/tests/login-preferences.test.mjs#L117)

## Observed walkthrough

Ran the production Next build on loopback in Chrome 159.0.8154.113 on Windows at 390 × 844, with separate browser contexts and synthetic form and identity data. Inspected screenshots of the moving cube and poster, focused failure state, Settings, inspection, solve, and both sides of the flash. Automated browser coverage also exercised 320, 720 and 1,440 px, doubled text, both locales and themes, touch, keyboard and axe.

| Reference | Action and result on both trees |
| --- | --- |
| A01, A06, A07, A14 · UI-04, AUTH-02/05 | The login offered one flag and no theme control. The flag was keyboard reachable and kept focus. Synthetic sign-in email and password survived a language toggle in WEB2. On the production recovery form, invalid email kept focus and showed native validation. After a synthetic recovery HTTP 503, toggling translated the error and kept the email. A separate HTTP 503 on the language action kept the form and language intact, exposed a retry message, and succeeded on retry. |
| A01 · UI-03 | With ordinary motion in Chrome, the cube moved and then remained stable with no artwork button, about 4.65 s from the observed first movement to rest. The stepped test counted 14 turns at about 3.20 TPS and a solved, stable end at 4.48 s. Reduced motion used the poster and left the form usable. Hidden-tab suspension and resume, a mid-animation preference change and a blocked renderer download also passed. |
| S26–S27 · UI-04 | The unsupported-query case yielded white. The Settings suite verified keyboard selection, the explicit choice overriding System across reloads and on login, switching back to System, live scheme change and locale persistence. The offline choice was visible in the cold offline shell and ultimately reached the cookie. The first online paint failed as described in P2. |
| T01, T10, T14, T16 · UI-02, TIMER-02 | Enter opened Settings, Space on its heading left the Timer ready, and Escape restored launcher focus. Settings was hidden and the dialog was closed when inspecting and solving. With a saved attempt visible, changing language preserved the scramble and history. Instrumenting `indexedDB.open` showed one open of the training database across initial mount and both locale changes on each tree. The dedicated suite also verified that a modal opened while Space was held closed when inspection took over. |
| N05–N06 · AUTH-08, TIMER-01/07 | Saved a synthetic solve as A, relaunched offline through the service worker, returned online and switched the fixture to B. A retained one visible attempt and B showed zero. Read-only inspection of `cubecore-training-v1` found two `accounts` keys with two queued entries for A and one for B's new session. Theme remained device-wide. |

## Suite expectations and WEB4-INT handoff

- WEB1 replaces the language and theme tab stops with the flag and first content control. Cookie-seeded cases exercise login appearance and signed-in coverage changes it from Settings. The former pause/resume checks became a real-time rest and a stepped single-run check. [WEB1 test](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/tests/web1.test.mjs#L536)
- WEB2's reset test uses a dark system appearance for that visual state and checks for absence of a theme field. The added preview scenario toggles a filled sign-in and selects appearance after sign-in. WEB2-UI had no test-file diff and still exercises the affected preview. [WEB2 test](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/tests/web2.test.mjs#L722)
- Motion replaces the economy-mode flat animation and pause/resume expectations with a static poster and a usable form under synthetic Save-Data and low, unplugged battery. Ordinary mode still exercises the 3D rig. [Motion test](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/tests/motion/browser.test.mjs#L959)
- In WEB4-INT, preserve the authenticated Settings entry in the ready Timer toolbar and expose the same device preferences in the authenticated social shell. If the trigger moves into a shared header, keep the `[data-training-toolbar]` and Timer focus contract so inspection and solve hide the entry and close an open dialog. Preserve keyboard focus return and isolation of the Timer's Space shortcut while the dialog is open. [Timer toolbar at training-app.tsx:269](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/features/training/training-app.tsx#L269) · [Focus CSS at training.css:404](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/features/training/training.css#L404) · [Settings dialog at settings-panel.tsx:29](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/components/settings-panel.tsx#L29)
- Keep the online preference action and the offline training entry's local fallback. Keep preference edits outside training access and database restarts, and preserve account fencing when moving Timer into the authenticated route group. Repeat S26–S27 and T10/T14 in the integrated shell, including the first online paint, open-panel timing transitions and two-account history. [Online entry at page.tsx:6](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/app/training/page.tsx#L6) · [Timer state at training-app.tsx:51](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/features/training/training-app.tsx#L51) · [Offline entry at offline-training-entry.tsx:9](https://github.com/RenzoGT/cubecore/blob/fd40b293a4fe63a0018557bd8b98776ca36f1cd7/apps/web/scripts/offline-training-entry.tsx#L9)

## Commands and results

Node 24.13.0, pnpm 9.11.0, Playwright 1.58.2, esbuild 0.25.12 and axe-core 4.11.1. Browser commands ran from each checkout root with the existing isolated tool directory. The first offline installs with the workspace store missed a cached package. The frozen retries succeeded with the existing user store. Initial sandboxed verify runs reached the web build and failed when esbuild could not read a Windows ancestor directory. Both full retries succeeded with host filesystem access and forced Turbo execution.

Used `git fetch --no-tags` for main, the author and planning branches, and the PR head. Used `git status --short --branch` before and after, `git diff 13ae4f7 fd40b29` for the author comparison, and `git cherry-pick fd40b29` in the detached worktree at `e7d0f12` for the combination. The fetch, diff and cherry-pick completed in the isolated clone. The original checkout still held its pre-existing Nest/Prisma edits and lockfile change.

| Command | Exact head | Combination |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` (combination also used `--offline`) | Exit 0 | Exit 0 |
| `pnpm verify` | Exit 0 | Exit 0 |
| `node apps/web/tests/login-preferences.test.mjs <tools>` | 11 passed, 1 failed (P3) | 11 passed, 1 failed (P3) |
| `node apps/web/tests/web1.test.mjs <tools>` | 6 passed | 6 passed |
| `node apps/web/tests/web2.test.mjs <tools>` | 12 passed | 12 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | 8 passed, 1 optional capture skipped | 8 passed, 1 optional capture skipped |
| `node apps/web/tests/motion/browser.test.mjs <tools>` | 23 passed | 23 passed |
| `node apps/web/tests/training/browser.test.mjs <tools>` | 7 passed | 7 passed |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>` | 2 passed | 2 passed |
| `pnpm --filter web test:training` | 59 passed | 59 passed |
| `node apps/web/tests/motion/unit.test.mjs` | 10 passed | 10 passed |
| `node ../web-login-walkthrough.mjs <local-capture-dir>` | Exit 0, reproduced P2 and diagnosed P3 | Exit 0, reproduced P2 and diagnosed P3 |

The BE2 browser suite covered synthetic login, resend, signup, neutral recovery, a cold offline launch with five solves, renewal and the account fence. The training and Motion suites also passed delayed acknowledgement and multi-tab isolation, Save-Data and low battery, and suppression of in-timer decoration. The walkthrough runner, logs and captures are local scratch evidence. The reproduction above uses the production routes and the checked-in BE2 fixture.

Report branch checks before commit were `pnpm check:specs` (120 files, 43 acceptance IDs), `pnpm test:harness` (4 passed), and `git diff --cached --check` (exit 0).

## Skips, limitations and rollback

Physical devices, Safari, Firefox, a screen reader, actual battery behavior, real providers, real Go/PostgreSQL services and deployed behavior were outside scope. The optional WEB2-UI capture comparison and feed and post-draft browser suites were skipped. Paint times are samples from this workstation. Review and test trees used no other PR under review.

PR #54 is unmerged. The combination is disposable and the report is the only change on its branch. If an accepted revision is subsequently integrated and needs rollback, revert that integration commit through the normal review flow. The existing preference cookies and account database schema require no migration. The older offline shell ignores the extra pending field.
