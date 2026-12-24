# WEB-LOGIN-R3 · Independent retest of PR #54

**Approved for merge at `139675c` in the reviewed scope of PR #54.** The R2 locale ordering defect is fixed in both tested trees, and the previous theme, first-paint and session regressions passed. The compatibility observation for PR #62 is separate from this verdict.

## Scope and revisions

| Role | Revision |
| --- | --- |
| Prior review | `26069afc13e6de699d26c688ca059cd8413c179c` |
| Before, tested detached | `14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164` |
| Fetched PR and author head, tested detached | `139675cf99ad5fd4ec4d4e783132dbf24be38a85` |
| Fetched main and report base | `e7d0f128c81821e735d6e89002507c0cc2cd8503` |
| Disposable main combination and tree | `9a331dfde8fba0bb45f22b24a5f25c2879228845` / `eb217ae1369433ebd066d65a4b20f49ce3cb1961` |
| Planning handoff, read only | `d6baa3d7320d774c16155f0042c4d137ef398695` |
| Separate PR #62 snapshot | `85bc48bda26add4b3cabb080ea483647f5cdcd91` |
| Separate PR #62 compatibility combination and tree | `55b725b03885d92ddd4af8495a71d71656679c58` / `6567b7c8c318acf68ee48cb82167a4b11d268362` |

Read the working agreement, delivery board, contracts, review procedure, pinned handoff, prior report and author runbook. The two-commit R3 delta changes four paths, with early reservation in the login and device preference modules, browser regressions and the runbook. Applied the seven PR commits in detached copies of main and the #62 snapshot. The planning branch supplied scope only. S26/S27 and A01/A14 guide language, appearance, login and recovery. T01/T10/T14 and N05/N06 guide Timer focus and offline access. Checked the relevant UI-02/03/04, AUTH-08 and TIMER-01/07 boundaries. [PR #54](https://github.com/RenzoGT/cubecore/pull/54) · [R2 report](https://github.com/RenzoGT/cubecore/blob/26069afc13e6de699d26c688ca059cd8413c179c/docs/harness/reviews/web-login-r2-retest.md) · [R3 runbook](https://github.com/RenzoGT/cubecore/blob/139675cf99ad5fd4ec4d4e783132dbf24be38a85/apps/web/review/WEB-LOGIN/README.md) · [Handoff](https://github.com/RenzoGT/cubecore/blob/d6baa3d7320d774c16155f0042c4d137ef398695/docs/harness/round-handoff.md) · [Atlas](../../design/atlas/inventory.md)

## P3 from R2 · Locale version allocation

**Fixed in both reviewed R3 trees.** The independent proxy held the real flag HTTP 200 response after Next generated its cookie headers. A Playwright request interception sampled the shared device record from the other tab before proceeding with the login POST. Used fresh contexts for normal and delayed hydration. Sampled the first styled body with `requestAnimationFrame`, recorded both the document language and background, and parsed the initial HTML separately.

1. Open Portuguese `/login` and English Timer Settings in two Chrome tabs that share storage. Use equal clock readings with offsets of 900 and 100, or set the Settings tab's clock back two minutes. Press the flag to choose English and hold its response.
2. Choose Português in Settings. Allow its actual HTTP 200 or return a synthetic HTTP 503. Read the allocated versions, stored and pending cookies, and offline record. Release the earlier flag response.
3. Open a fresh `/login` and then `/training`. Sample each initial HTML document and first styled frame, with and without a one-second hold on Next scripts. Check whether the first Timer mount retries and clears the later pending cookie.

| Clock and later Settings status | R2, normal and delayed | R3 head, normal and delayed | R3 main combination, normal and delayed |
| --- | --- | --- | --- |
| Equal clock, HTTP 200 | English wins | Portuguese wins | Portuguese wins |
| Equal clock, HTTP 503 | English wins | Portuguese pending wins and retries | Portuguese pending wins and retries |
| Clock setback, HTTP 200 | English wins | Portuguese wins | Portuguese wins |
| Clock setback, HTTP 503 | English wins | Portuguese pending wins and retries | Portuguese pending wins and retries |

The before probe reproduced the reversal in all eight cases. The old flag action allocated the larger version. English took over the offline copy and both next HTML documents, even after the smaller pending Portuguese version was retried. R3 wrote the flag's exact eventual cookie version as `reserved` before forwarding its POST, with no confirmed locale version or pending flag cookie. In all sixteen R3 runs, Settings received the flag version plus one. Releasing the older response preserved Portuguese in the offline record and the winning versioned cookie. After 503 the newer pending cookie survived the login navigation and the Timer retry promoted it and cleared pending. Every recorded R3 frame showed `pt-BR` on white. [Flag allocation at login-language.tsx:20](https://github.com/RenzoGT/cubecore/blob/139675cf99ad5fd4ec4d4e783132dbf24be38a85/apps/web/components/login-language.tsx#L20) · [Reservation at device-preferences.ts:86](https://github.com/RenzoGT/cubecore/blob/139675cf99ad5fd4ec4d4e783132dbf24be38a85/apps/web/lib/device-preferences.ts#L86)

For the clock setback with 503 and delayed scripts, first styled samples on login and Timer were English at 461 and 2,005 ms before, Portuguese at 314 and 1,509 ms on the R3 head, and Portuguese at 303 and 1,560 ms on the main combination. The delayed login screenshots also showed the English and Portuguese recovery links respectively.

## Regression verdicts

| Finding or condition | Result on both R3 trees |
| --- | --- |
| Flag write fails with HTTP 503 | A typed synthetic address stayed in the recovery form. Portuguese and the retry message remained visible, with no saved or pending cookie change. Only the reservation advanced. A subsequent successful press used a newer reservation and changed the locale to English while retaining the typed address. |
| P2 theme ordering from R1 | Remains fixed. In all eight independently probed cases per tree, System won over the late Dark request or response with either Settings status and either hydration delay. Six overlapping theme saves produced six distinct versions. The first page chose the greatest version, and the next save reduced the stored set to one. The suite also passed tied and set-back clocks for concurrent Settings theme choices. |
| Original first-paint P2 and Windows fallback P3 | Remain fixed. The suite passed the offline theme transitions with normal and delayed hydration and the Chrome system-theme cases. Independently, unknown media-query support produced white on a reported dark device. Unknown values and invalid versions fell back to valid saved Light and English with zero observed preference POSTs. |
| A/B isolation, retry and modal focus | Passed. A saved one solve and saw it on the cold offline shell, while B saw zero on the same device. Dark and Portuguese still applied as device preferences in the first online login HTML. A 503 retained both pending values, and reconnecting retried them and cleared pending. Space in the modal left the Timer ready, Escape restored focus, and Settings was hidden in inspection and running. |

## Separate #62 panel compatibility

Applied PR #54 to detached `85bc48b`. The resulting tree matches the planning handoff. Frozen install and `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2 pnpm --filter web build` passed. In the narrow Chrome check at 320 px, Home and Settings were present together in Timer with no horizontal page overflow. The toolbar was hidden during inspection. Dark saved, and a refused Portuguese action remained pending. The server redirected unauthenticated `/feed` to `/login` with HTTP 307 in the browser fixture, which supplies no server session. Source inspection still finds that the social layout forwards only locale and the social shell has no `SettingsPanel` or `usePreferences` mount. Shared social Settings and authenticated social runtime remain integration work. [Social layout](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/app/%28social%29/layout.tsx#L11)

## Commands and observed results

Windows, Node 24.13.0, pnpm 9.11.0, Playwright 1.58.2, and installed Chrome 159.0.8154.113. Used `git fetch --no-tags`, `git status --short --branch`, `git show` for pinned documents, `git diff 14a2ec3 139675c`, and `git cherry-pick 13ae4f7..139675c` in each disposable combination. The before probe reused the R2 exact production build. Forced Turbo execution for the two complete `pnpm verify` runs. Browser evidence used a local server and synthetic identities.

| Command | Before | R3 head | R3 main combination |
| --- | --- | --- | --- |
| `pnpm install --offline --frozen-lockfile` and `pnpm verify` | Prior production build reused | Both exit 0 | Both exit 0 |
| `node ../web-login-r3-probe.mjs before/after <captures>` | 8 reversals reproduced | 8 cases and refusal/retry passed | 8 cases and refusal/retry passed |
| `node ../web-login-r2-probe.mjs after/edges <captures>` | — | Both exit 0. Eight theme cases and the edge probes passed | Same |
| `node apps/web/tests/login-preferences.test.mjs <tools>` | — | 33 passed | 33 passed |
| `node apps/web/tests/web1.test.mjs <tools>` and `node apps/web/tests/web2.test.mjs <tools>` | — | 6 and 12 passed | 6 and 12 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | — | 8 passed, 1 optional capture skipped | Same |
| `node --test-name-pattern <group> apps/web/tests/motion/browser.test.mjs <tools>` | — | 23 passed across both groups | Same |
| `node apps/web/tests/training/browser.test.mjs <tools>` and `node apps/web/tests/training/be2-browser.test.mjs <tools>` | — | 7 and 2 passed | 7 and 2 passed |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | — | 5 passed | 5 passed |
| `pnpm --filter web test:training` and `node apps/web/tests/motion/unit.test.mjs` | — | 59 and 10 passed | 59 and 10 passed |

Motion ran the stepped interruption case and the complementary 22 named cases separately. The report worktree ran `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` before committing the report. Probes, logs and screenshots remained local. The original checkout kept its preexisting changes.

## Limits and rollback

Clock values, latency, media preferences and identities were controlled. Physical devices, Firefox, Safari, screen readers, blocked site storage, long-lived cookie quotas, deployed CSP and real providers remained unverified. The runbook's sign-in-tab close window between browser cookie receipt and the local record update was outside these probes. Findings on the #62 snapshot cover only the build, source and focused compatibility check described above.

PR #54 remains unmerged. If rollback becomes necessary after integration, revert the R3 evidence commit and `93495ae` in the normal review flow. R2 ignores the extra `reserved` field, with the reported locale ordering defect restored. Revert the integrated feature to roll back WEB-LOGIN entirely. The earlier reader ignores versioned cookies. Devices whose legacy choices were replaced may need to reselect a preference. No database migration is involved.
