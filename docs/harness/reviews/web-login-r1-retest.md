# WEB-LOGIN-R1 · Independent retest of PR #54

**Verdict — changes requested.** The original one-tab first-paint defect and the Windows fallback test are fixed in the retest. A separate P2 remains in the new cookie write path. An older save from one tab can discard a newer pending choice or overwrite a newer successful save from another tab. The next online page paints the wrong preference directly from HTML.

## Scope and revisions

| Role | Revision |
| --- | --- |
| Initial review record | `0db4cece93115c43c7f4555da70fa7c39d143d4f` |
| Before, detached production build | `fd40b293a4fe63a0018557bd8b98776ca36f1cd7` |
| Fetched PR and author head, detached | `7b714434755db606699468abe1a063b8791fe888` |
| Fixed main and report base | `e7d0f128c81821e735d6e89002507c0cc2cd8503` |
| Disposable combination | `0536fd1b43d5d350c8cf7466509cec2474369559` |
| Combination tree | `9ec6d4e41158a742e73ac1953bd10d31bd4d7588` |
| Pinned planning input | `a56cd7f66d034033bfc040abb93192a9ba4d32f0` |
| Optional WEB4-INT snapshot, source comparison only | `26c678929a6d1f7d0b7360341de2637af380353e` |

The fetched PR head matched the requested head. The retest delta has two commits and seven paths. `05d672b` changes preference cookies, validated reads and browser tests. `7b71443` adds the author evidence and wraps a line. `training-app.tsx` and the Next configuration have no R1 delta. Pinned planning is an ancestor of the fetched planning tip, `638a329`. Used the pinned handoff, board, Atlas and previously recorded review context for the decision. The three PR commits applied cleanly to the fixed main in a detached checkout. The snapshot SHA was fetched without following the integration branch. [PR #54](https://github.com/RenzoGT/cubecore/pull/54) · [Initial report](https://github.com/RenzoGT/cubecore/blob/0db4cece93115c43c7f4555da70fa7c39d143d4f/docs/harness/reviews/web-login-review.md) · [R1 runbook](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/review/WEB-LOGIN/README.md) · [Pinned handoff](https://github.com/RenzoGT/cubecore/blob/a56cd7f66d034033bfc040abb93192a9ba4d32f0/docs/harness/round-handoff.md)

Atlas S26–S27 covers device language and the saved theme before first paint. A01 and A14 cover login and recovery. T01, T10 and T14 cover ready, inspection and running, with N05–N06 relevant to AUTH-08 and TIMER-01/07 offline access and account isolation. Applied UI-02 through UI-04 and the established review gates. [Atlas inventory](../../design/atlas/inventory.md) · [Studio standard](../../design/studio/frontend.md) · [Authentication](../../../specs/authentication/README.md) · [Timer](../../../specs/timer/README.md)

## P2 · An older Settings save can erase a newer choice across tabs

The action writes the submitted value into `cc-theme` and expires `cc-pending-theme` on any valid save. The client can restore a pending value from its own `latest` React ref only. That ref has no information about the other tab. Both routes share the same device-wide cookies. The same-tab ordering coverage in the R1 suite passes and leaves the cross-tab case untested. [Unconditional cookie write and deletion at preferences-action.ts:22](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/app/preferences-action.ts#L22) · [Tab-local latest choice at device-preferences.ts:64](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/lib/device-preferences.ts#L64) · [Same-tab test at login-preferences.test.mjs:833](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/tests/login-preferences.test.mjs#L833)

1. On a light system with persisted Light, open two signed-in `/training` tabs in the same Chrome context. Choose Dark in the first tab. Hold its preference POST before forwarding it to Next.
2. Choose System in the second tab. In one run, return HTTP 503 to that tab's preference POST. Confirm `cc-pending-theme=system` remains valid and its body is white. In a separate run, let the second tab receive HTTP 200 and confirm `cc-theme=system` with pending cleared.
3. Release the older Dark POST. Its HTTP 200 sets `cc-theme=dark` and expires `cc-pending-theme`. The cookie jar ends with stored Dark and no pending theme in both runs. The second tab still displays white.
4. Open `/training` in a fresh tab immediately. The raw HTML has `data-theme="dark"` and `color-scheme=dark`. The first sampled body is navy and stays navy. Repeat with a 1 s delay on Next scripts. This reproduces for both second-tab statuses and on both R1 trees. The expected current choice is System with a white body.

The before build also let the older HTTP 200 overwrite the newer HTTP 200. Its HTTP 503 case kept the newer System value in localStorage, however, and recovered it on hydration of the next navigation. R1 regresses that recovery by deleting the newer pending cookie. The next page stays Dark.

### Correction for `feat/login-preferences`

> Preserve the newest device choice across tabs. An older action must preserve a newer pending value and a newer successful save. Cover delayed older writes with newer HTTP 503 and HTTP 200 responses and assert the cookies and the very next first paint.

## Original P2 · First online navigation before and after

Enabled offline training with the checked-in synthetic BE2 peer, closed the online tab, opened the actual service-worker shell offline, chose a theme, then restored connectivity and visited `/training`. Sampled `getComputedStyle(document.body).backgroundColor` from a Playwright init script on every animation frame, including the loading body. Parsed the first navigation response separately for `data-theme`, `lang` and the color-scheme meta tag. Delayed runs held only `/_next/static/**/*.js` for 1 s. Inspected 390 × 844 captures of the loading UI before hydration. All eight runs on the old head showed the wrong color first. All eight on each R1 tree showed the chosen color first and held it through hydration. Measurements below are ms after navigation, with normal and delayed runs separated by a slash.

| Offline transition | Before, normal / 1 s delay | R1 exact, normal / 1 s delay | R1 combined, normal / 1 s delay |
| --- | --- | --- | --- |
| System/Light → Dark | White 31 → navy 85 / white 38 → navy 1,082 | Navy 119 / navy 30 | Navy 68 / navy 80 |
| Dark → Light | Navy 32 → white 84 / navy 35 → white 1,106 | White 212 / white 98 | White 120 / white 91 |
| Dark → System on a light device | Navy 31 → white 89 / navy 33 → white 1,093 | White 78 / white 62 | White 107 / white 60 |
| Light → System on a dark device | White 32 → navy 120 / white 35 → navy 1,080 | Navy 60 / navy 64 | Navy 109 / navy 55 |

Both R1 HTML responses used the explicit theme in the root and meta tags or an absent theme attribute with `light dark` for System. The initial body visibly showed “Checking access…” in the selected color in the English cases. The action stored the chosen value, including `system`, and removed its pending cookie. These are first-navigation results. The prior head also eventually saved the preference.

## Other observed behavior

| Check | Result on both R1 trees |
| --- | --- |
| First `/login` navigation and write failure | Chose legitimate Dark and Portuguese from the offline shell. The first online login HTML said `lang="pt-BR"` and `data-theme="dark"`, with navy before the delayed scripts. The saved theme was still Light. A synthetic HTTP 503 on the following Timer preference POST kept both pending values, both rendered preferences and the old saved theme. A successful retry stored Dark and Portuguese, removed both pending cookies and left the two saved cookies HttpOnly, SameSite=Lax, Path=/ on loopback. |
| Invalid values | With JavaScript disabled, `sepia` and `fr-FR` in pending cookies were skipped. Valid saved Light/English won on both routes. Invalid saved values also fell back to System and pt-BR. After hydration, the invalid pending values caused zero preference POSTs. A valid Dark edit stored Dark and cleared the matching pending theme. The unrelated invalid locale remained ignored. |
| CSP and response scope | Loopback production responses carried no Content-Security-Policy header on `/training` or `/login` and `/training` remained `private, no-store`. The legitimate pending preference was present in the HTML and correctly colored with JavaScript disabled. The R1 delta adds no inline theme script or CSP override. Deployment headers and external CSP compatibility remain unverified. |
| A/B, focus and time | With synthetic member A, saved one solve and selected Dark offline, then switched the fixture to B before going online. B's first HTML and body were Dark, its history was empty, and the device pending choice cleared. The probe observed a real inspection and running phase with Settings hidden in both. The login suite covered modal Space, Escape focus return, closure on inspection, keyboard and touch flag focus and form recovery. BE2 additionally covered five offline solves and the two-account fence. |
| P3 · Windows and absent support | Reproduced the old assertion failure under Chrome 159 on Windows. R1 independently reported `{"light":false,"dark":true}` under Playwright `no-preference`, and followed Dark. The no-media-query test rewrote the production CSS query names to an unsupported feature, asserted the query did not match and observed white. The R1 suite passed both cases. |

## WEB4-INT follow-up

The pinned snapshot adds Home in the ready Timer toolbar and attaches Share only to online attempts. Its social layout reads `readPreferences()` and currently forwards locale to `SocialApp`. Keep the ready toolbar Settings entry, focus hiding during inspection/solve and offline Timer boundary when combining those changes. Social screens need the shared `SettingsPanel` and `usePreferences(initial, save)` with both preferences and `updatePreferences` as the store action. Server reads alone make a pending theme visible on first paint. The mounted hook supplies editing and reconciliation. Verify the cross-tab fix before wiring this same path into the social shell. This was a static comparison of the immutable snapshot. It was outside the PR #54 test tree. [Snapshot Toolbar](https://github.com/RenzoGT/cubecore/blob/26c678929a6d1f7d0b7360341de2637af380353e/apps/web/features/training/training-app.tsx#L266) · [Snapshot social layout](https://github.com/RenzoGT/cubecore/blob/26c678929a6d1f7d0b7360341de2637af380353e/apps/web/app/%28social%29/layout.tsx#L11) · [R1 settings wiring](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/features/training/training-app.tsx#L269)

## Commands and results

Windows, Node 24.13.0, pnpm 9.11.0, Playwright 1.58.2 and installed Chrome 159.0.8154.113. Production Next builds ran on loopback, using separate browser contexts, synthetic identity and synthetic failures. The report worktree was created from fixed main. The exact and combination worktrees were detached. Used `git fetch --no-tags`, `git status --short --branch`, `git show` at the two documentation SHAs, `git diff fd40b29 7b71443`, and `git cherry-pick 13ae4f7..7b71443` in the disposable combination. The old probe reused the production build of the exact before tree from the original review.

| Command | Before | R1 exact | R1 combination |
| --- | --- | --- | --- |
| `pnpm install --offline --frozen-lockfile` and `pnpm verify` | Earlier build reused | Both exit 0 | Both exit 0 |
| `node ../web-login-r1-probe.mjs before/after <local-captures>` | 8 first-frame flashes reproduced | 8 first-frame passes; independent HTTP 503, invalid-value and A/B probes passed | Same |
| `node ../web-login-r1-probe.mjs before-race/after-edges <local-captures>` | HTTP 503 preserved pending; two HTTP 200 writes reordered | Exit 1, both cross-tab cases lost the new choice; hydrated invalid-value check passed | Same |
| `node apps/web/tests/login-preferences.test.mjs <tools>` | Targeted old fallback, exit 1 | 17 passed | 17 passed |
| `node apps/web/tests/web1.test.mjs <tools>` | — | 6 passed | 5 passed, 1 timeout initially; 6 passed in serial rerun |
| `node apps/web/tests/web2.test.mjs <tools>` | — | 12 passed | 12 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | — | 8 passed, 1 optional capture skipped | 8 passed, 1 optional capture skipped |
| `node apps/web/tests/motion/browser.test.mjs <tools>` | — | 22 passed, 1 timeout; failing test passed alone | 22 passed, 1 timeout; failing test passed alone |
| `node apps/web/tests/training/browser.test.mjs <tools>` | — | 7 passed | 7 passed |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>` | — | 2 passed | 2 passed |
| `pnpm --filter web test:training` and `node apps/web/tests/motion/unit.test.mjs` | — | 59 and 10 passed | 59 and 10 passed |

The concurrent Motion runs both timed out at the stepped-clock loader visibility check. Repeated each failing case in series with `node --test-name-pattern '^loader thresholds:' apps/web/tests/motion/browser.test.mjs <tools>`, with one pass per tree. Save-Data and low battery passed in the initial runs. The initial combined WEB1 run timed out waiting for the gallery video clock to advance and the full serial rerun passed. [Motion timeout at browser.test.mjs:110](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/tests/motion/browser.test.mjs#L110) · [WEB1 timeout at web1.test.mjs:475](https://github.com/RenzoGT/cubecore/blob/7b714434755db606699468abe1a063b8791fe888/apps/web/tests/web1.test.mjs#L475)

The report branch ran `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` before commit. Browser probe code, logs and screenshots stayed in scratch space.

## Limitations and rollback

The retest covers installed Windows Chrome, media and network emulation, and a loopback build. Real providers, deployed policies, physical devices, Safari/Firefox, cookie retention on those browsers and the full social integration remain unverified. The optional WEB2-UI capture run and social test suites were skipped. The original checkout's local changes were preserved.

PR #54 is unmerged. If R1 is subsequently integrated and needs rollback, revert the R1 implementation and evidence commits through the normal review flow. Revert the full PR change to roll back the entire feature. There is no database migration. The prior implementation preserves saved `cc-theme` and `cc-locale`; choices left only in the new pending cookies must be selected again after rollback.
