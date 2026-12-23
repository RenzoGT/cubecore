# WEB-LOGIN-R2 · Independent retest of PR #54

**Verdict — changes requested for the remaining locale ordering case.** The original P2 is fixed for theme saves delayed before the request reaches Next and after Next has generated its response. All eight ordinary Chrome cases pass in each R2 tree. The independent clock test still lets an earlier sign-in locale overwrite a newer Settings choice. The social panel compatibility gap belongs to WEB4-INT.

## Revisions and scope

| Role | Revision |
| --- | --- |
| R1 review | `649b710b36fa91fbaf18cd0959a90de252f55f91` |
| Before, tested detached | `7b714434755db606699468abe1a063b8791fe888` |
| Fetched PR and author head, tested detached | `14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164` |
| Fetched main and report base | `e7d0f128c81821e735d6e89002507c0cc2cd8503` |
| Disposable R2 combination | `4359e35c1497ba789e643d7ed02d53835242d103` |
| R2 combination tree | `36f5660969e25b034c6901e6145e252d7295c99f` |
| Pinned planning handoff | `4340518d8b5dfb7771d5f7a7133dca11f695327d` |
| Separate PR #62 snapshot | `133fc9e5e56a710d264c7c78db4ebc041fa15235` |
| Separate static compatibility combination and tree | `ab37e14edd78768af0120748fd41b449e3f5bcac` / `3113e8647940659e0f0d1831b104a36305d50a9e` |

Compared the R2 head with R1. The two-commit, nine-path delta adds versioned device preferences, the concurrent save tests and the author runbook. The planning handoff supplied scope only. The five commits from the original author base applied cleanly on the fixed main in a detached worktree. Read the working agreement, board, contracts, review procedure and prior review. S26–S27 guide device language and appearance. A01 and A14 guide login and recovery. T01, T10 and T14 guide Timer focus. N05–N06 and AUTH-08/TIMER-01/07 cover the offline and account boundaries. [PR #54](https://github.com/RenzoGT/cubecore/pull/54) · [R1 review](https://github.com/RenzoGT/cubecore/blob/649b710b36fa91fbaf18cd0959a90de252f55f91/docs/harness/reviews/web-login-r1-retest.md) · [R2 runbook](https://github.com/RenzoGT/cubecore/blob/14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164/apps/web/review/WEB-LOGIN/README.md) · [Pinned handoff](https://github.com/RenzoGT/cubecore/blob/4340518d8b5dfb7771d5f7a7133dca11f695327d/docs/harness/round-handoff.md) · [Atlas](../../design/atlas/inventory.md)

## P2 from R1 · Fixed in the request and response matrix

Used an independent loopback proxy in front of the production build. It could hold the incoming POST before Next received it, or hold the real HTTP response after Next generated its cookie headers and before Chrome received them. Each status and hydration timing used a fresh context, so the first normal navigation could not settle the pending choice ahead of the delayed one.

1. Start with stored Light and a light device. Open two synthetic signed-in Timer tabs. Choose Dark in the first tab and hold its request or response.
2. Choose System in the second tab. With HTTP 503, confirm a legitimate pending System. With HTTP 200, confirm stored System with its corresponding pending cookie cleared.
3. Release the old Dark action. Inspect the raw response cookie names and the browser jar before opening a third tab. On its first `/training` navigation, parse the initial HTML and sample every animation frame from a Playwright init script. Repeat with Next scripts held for one second.

| Old Dark held at | New System response | R1 navy, normal / delayed | R2 exact white, normal / delayed | R2 combined white, normal / delayed |
| --- | --- | --- | --- | --- |
| Request | 503 | 85 / 88 ms | 47 / 54 ms | 50 / 121 ms |
| Request | 200 | 65 / 72 ms | 86 / 63 ms | 101 / 64 ms |
| Response | 503 | 78 / 47 ms | 43 / 88 ms | 47 / 137 ms |
| Response | 200 | 40 / 53 ms | 64 / 86 ms | 71 / 78 ms |

R1 emitted `data-theme="dark"`, a dark color-scheme hint and a navy body. It lost the pending or stored System. R2 emitted System HTML with no `data-theme`, a `light dark` hint and a white loading body. Inspected the first-frame captures before hydration. One body color held in every visit. After HTTP 503, the old reply preserved the newer pending cookie and the first online Timer mount stored it and cleared pending. After HTTP 200, the newest stored System still won even though the jar held the older, late Dark cookie. One additional valid save removed the old versions and its own pending cookie.

## P3 · An outstanding sign-in choice can outrank a later Settings choice when time ties or moves back

The login flag calls `nextVersions` at the click and records the version only after its server action resolves. Settings reserves its new value immediately in the offline record. With the login response held, a later Settings choice has no record of the earlier allocated version. The wall clock and millisecond random offset can then give the later choice a lower version. The server selects the higher cookie version even though that value came from the earlier click. [Login allocation and record at login-language.tsx:22](https://github.com/RenzoGT/cubecore/blob/14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164/apps/web/components/login-language.tsx#L22) · [Version generation at device-preferences.ts:76](https://github.com/RenzoGT/cubecore/blob/14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164/apps/web/lib/device-preferences.ts#L76)

1. Open Portuguese `/login` in one tab and English Timer Settings in another tab of the same browser context. Keep localStorage enabled. Use the same clock reading for both choices and deterministic offsets of 900 and 100, or set the second tab's clock back two minutes while the flag save is outstanding.
2. Use the flag to choose English and hold its real HTTP 200 response. Choose Português in Settings and allow its HTTP 200 to save. Confirm the stored locale is `pt-BR`.
3. Release the old English response. Both stored cookies remain, and the higher version is English. The third tab's first `/login` HTML has `lang="en"` and the English screen is visible before hydration. The offline preference record also changes back to English. Expected `pt-BR` in both places. Repeated both clock cases in both R2 trees. With the same scenario and real clock readings, the third tab and offline record both kept Portuguese. The separate suite clock-setback case passed. The real-world frequency of the remaining case was unmeasured.

### Correction for the author

> Reserve a shared, monotonic locale version when the login flag is pressed, before sending its save. Preserve the existing failure UX. Retest a held login response followed by a successful Settings choice at the same clock reading and after a clock setback. Assert the winning cookie, offline record and the next login HTML.

## Regressions and limits observed

| Check | Evidence on both R2 trees |
| --- | --- |
| Original single-tab flash and P3 fallback test | The preference suite passed all four offline theme transitions with normal and delayed hydration. Windows Chrome reported Dark under `no-preference`. The separate unsupported-media-query case produced white. The independent probe also rewrote the CSS media feature and verified white with Dark reported. |
| Offline, failed save, retry and language | The service-worker shell saved versioned Dark and Portuguese while offline. The first online login HTML used both before scripts ran. A synthetic 503 on Timer preserved both pending values and the prior stored Light. After an online event the mounted Timer saved both, cleared the pending cookies and produced HttpOnly, SameSite=Lax, Path=/ cookies. The loopback cookies had a one-year expiry and Secure was false. |
| Cookie precedence, cleanup and limits | Ordinary two-tab requests converged as above. A batch of six overlapping successful theme saves, released in reverse tab order, left six stored versions and the next page selected the largest version. A single further save reduced the count to one and cleared pending. Source inspection found cleanup below the saved version and no explicit total cookie cap. Valid legacy stored names were used as fallback. R1's unversioned pending names are outside the new reader's accepted format. No quota or retention stress test ran. |
| Invalid values | An unsupported theme, unsupported locale, zero version and an integer above the JavaScript safe range were ignored. Raw Timer HTML fell back to saved Light/English. The invalid pending values did not trigger a preference POST in the observed mount. |
| A/B, focus and timing | Synthetic A saved one solve and saw it in the cold offline shell. After switching to B, B saw zero attempts while retaining the device theme. Enter opened Settings, Space on the modal heading left the Timer ready, and Escape restored focus. Settings was hidden in inspection and running. BE2 separately exercised five offline solves, renewal, the account fence and synthetic auth. |
| Production response | The first body and color came from rendered HTML and CSS. Loopback responses exposed no Content-Security-Policy header. The R2 delta preserves the Next configuration. |

## Separate WEB4-INT compatibility check

Applied the five PR #54 commits to detached `133fc9e` solely for panel compatibility. Frozen offline install and `pnpm --filter web build` passed. The Timer file combined cleanly and retained the shared Settings entry, Home and Share. The social layout calls `readPreferences()` and forwards locale only. The social route group does not mount `SettingsPanel` or `usePreferences`. Source inspection shows the root can paint the winning preference, while editing and pending reconciliation are unavailable from the social shell. Pass both preferences to the shared hook, keep a locale change from resetting the social scope or remounting a draft, preserve the Timer focus contract, and update the social test helpers that still set only legacy cookie names. Social runtime was outside the compatibility check. [Social layout](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/app/%28social%29/layout.tsx#L11) · [Legacy test writers](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/tests/social/integration/live.mjs#L161)

## Commands and results

Windows, Node 24.13.0, pnpm 9.11.0, Playwright 1.58.2 and installed Chrome 159.0.8154.113. Used `git fetch --no-tags`, `git status --short --branch`, `git show` for pinned documents, `git diff 7b71443 14a2ec3` and `git cherry-pick 13ae4f7..14a2ec3` in the two detached combination worktrees. The before probe reused the exact production build from the R1 retest. Forced Turbo execution for both new production builds inside `pnpm verify`.

| Command | Before | R2 exact | R2 combined |
| --- | --- | --- | --- |
| `pnpm install --offline --frozen-lockfile`, `pnpm verify` | Earlier build reused | Both exit 0 | Both exit 0 |
| `node ../web-login-r2-probe.mjs before/after <captures>` | 8 wrong first frames reproduced | 8 expected first frames | 8 expected first frames |
| `node ../web-login-r2-probe.mjs edges/clock <captures>` | — | Exit 1 for two controlled locale cases, other checks passed | Same |
| `node ../web-login-r2-probe.mjs clock-control` | — | Exit 0, first login and offline record both kept Portuguese | Same |
| `node apps/web/tests/login-preferences.test.mjs <tools>` | — | 26 passed | 26 passed |
| `node apps/web/tests/web1.test.mjs <tools>` | — | 6 passed | 6 passed |
| `node apps/web/tests/web2.test.mjs <tools>` | — | 12 passed | 12 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | — | 8 passed, 1 optional capture skipped | 8 passed, 1 optional capture skipped |
| `node --test-name-pattern '^(?!every interruption point)' apps/web/tests/motion/browser.test.mjs <tools>` | — | 23 passed | 23 passed |
| `node apps/web/tests/training/browser.test.mjs <tools>` | — | 7 passed | 7 passed |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>` | — | 2 passed | 2 passed |
| `pnpm --filter web test:training`, `node apps/web/tests/motion/unit.test.mjs` | — | 59 and 10 passed | 59 and 10 passed |

The Motion command selected all 23 on this runner. The stepped interruption test also passed separately using `--test-name-pattern '^every interruption point'`. The report worktree ran `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` before commit. Probes, logs and screenshots remained local. Existing changes in the original checkout were preserved.

## Limitations and rollback

Browser media, latency and clock manipulations were synthetic. Physical devices, Firefox, Safari, screen readers, real providers, deployed CSP and long-lived or quota-constrained cookie jars remain unverified. Optional WEB2-UI captures and full social integration were out of scope. Paint times are workstation samples.

PR #54 remains unmerged. For a future R2 rollback, revert `9f365b4` and the R2 evidence commit through normal review, or revert the integrated PR change to roll back WEB-LOGIN. The older readers ignore versioned cookies, so a device that has already replaced its legacy values may fall back to defaults until the user chooses again. There is no database migration.
