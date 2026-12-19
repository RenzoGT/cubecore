# WEB3-INT review and runbook

Base `f3e2fc77db153fe2f3d11a4ee0c85f8a6024d7d5` · `feat/training-integration`.
Web scope covers [AUTH-01–08](../../../../specs/authentication/README.md),
[TIMER-01–07](../../../../specs/timer/README.md) and the
[four UI rules](../../../../docs/design/studio/frontend.md#product-ui-rules).

## Contracts and service boundaries

- BE2 `be2-identity-1` uses same-origin HTTP with cookie credentials and the CSRF header. The browser serializes cookie rotation with Web Locks and reads the viewer again inside the lock. Production login stays closed while the credential provider is absent. The recovery entry uses the neutral BE2 response. The signed grant is local training evidence. The browser stores the private installation key as a non-exportable CryptoKey in IndexedDB.
- `training-v1` remains the local operation, receipt, conflict, cursor and snapshot contract. Fixture operations and signed vectors are read from the shared files. The production timer writes an account-scoped pending queue.
- BE3 proposal `be3-training-1` was inspected at `4d91a32557a02e19ca58cf5876b3fabf813a7e79` and rechecked at `4d028a5054062da0905fb8b22833b2d8e6beb590`. The latter includes the Go implementation and local integration server with the same SDL. The revision is pending coordinator review. After approval, generate operation types from that SHA's SDL, bind `SyncTraining`, `TrainingChanges` and `TrainingSnapshot` to `TrainingTransport`, validate the snapshot watermark across pages, then run G1 against the disposable Go/PostgreSQL integration. Keep the transport under the BE2 session lock when capturing cookie credentials and recheck the identity generation before applying each response.

## Run locally

Use Node 24, pnpm 9.11.0 and Google Chrome. Run from the dedicated checkout root. Next's default Go upstream is `http://127.0.0.1:3002`. Set `CUBECORE_GO_ORIGIN` at build/dev time for an isolated upstream on another port. Set the Go service's `CUBECORE_API_PUBLIC_ORIGIN` to the exact browser origin. Chromium grants secure contexts on localhost. Use HTTPS for manual Safari cookie checks. The browser suites choose free loopback ports and rely on a prior production build.

```sh
pnpm install --frozen-lockfile
pnpm verify
node --test docs/harness/training-v1/contract.test.mjs
pnpm --filter web test:training
tools=$(mktemp -d)
evidence=$(mktemp -d)
npm install --prefix "$tools" --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node "$tools/node_modules/playwright/cli.js" install ffmpeg
node apps/web/tests/web1.test.mjs "$tools" "$evidence" --record
node apps/web/tests/web2.test.mjs "$tools"
node apps/web/tests/web2-ui.test.mjs "$tools" "$evidence/web2-ui"
node apps/web/tests/training/browser.test.mjs "$tools" "$evidence" --record
node apps/web/tests/training/be2-browser.test.mjs "$tools" "$evidence"
```

PowerShell equivalents for the temporary directories and browser suites:

```powershell
$webTools = Join-Path $env:TEMP ('cubecore-web-tools-' + [guid]::NewGuid())
$evidence = New-Item -ItemType Directory (Join-Path $env:TEMP ('cubecore-evidence-' + [guid]::NewGuid()))
npm install --prefix $webTools --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node (Join-Path $webTools 'node_modules/playwright/cli.js') install ffmpeg
node apps/web/tests/web1.test.mjs $webTools $evidence.FullName --record
node apps/web/tests/web2.test.mjs $webTools
node apps/web/tests/web2-ui.test.mjs $webTools (Join-Path $evidence.FullName 'web2-ui')
node apps/web/tests/training/browser.test.mjs $webTools $evidence.FullName --record
node apps/web/tests/training/be2-browser.test.mjs $webTools $evidence.FullName
```

Use a disposable browser profile with the fixture harness for manual replay. Run `node apps/web/tests/training/server.mjs <unused-port>`, visit `/training`, enroll fixture A and create a regular session. Start inspection with a press and release, release a short hold to stay in inspection, then hold for 300 ms and release to start solving. Press again to stop. Escape cancels inspection. Open history and verify a single new attempt. Reopen the same origin with the same browser profile offline. The production offline entry also launches from `/training`, following successful BE2 enrollment and an **Available offline** confirmation.


## Acceptance evidence

All runs below used Windows, Node 24.13.0, pnpm 9.11.0 and Chrome 159.0.8154.108. Phone widths, landscape safe-area insets, reduced motion and touch were emulated. No physical devices were exercised.

| Scope | Observed |
| --- | --- |
| AUTH-01–06 | Isolated synthetic provider drove the production login form. Wrong code, resend to an empty focused field, signup after inbox verification, safe route and neutral recovery passed. The built production entry kept credentials disabled without a provider. |
| AUTH-07–08 | Two Next tabs shared one renewal. One member used the same installation in both tabs. A second member received its own UUID and an empty history. Logout locked training. WebCrypto verified all 12 published signed vectors plus live proof of a generated non-exportable installation key. The neutral cached shell saved five timed solves after the Next tabs closed and a new offline tab opened. |
| TIMER-01–07 | The training fixture relaunched the browser process offline and separately saved five timed attempts. Shared vectors covered a lost acknowledgement, two identical replays, penalty revision and conflict, foreign parent and cursor denial, tombstones and cursor recovery. The harness checked a failed IndexedDB commit with retry, then held A's response during a switch to B. Malformed snapshot pages left the acknowledged base and pending queue intact. |
| UI-01 | Both locales show a decimal point throughout timer, history, profile statistics and draft previews. Tests cover 8.42, 1:02.34, raw 8.429, +2 and DNF. Comma-based manual input remains covered. |
| UI-02 | Focus starts on inspection release. Space and CDP touch preserved focus through a short arming release and into the solve. The grid center matched the viewport with asymmetric safe-area insets. Tab stayed on the active pad. A repeated stop produced exactly one attempt. The ready/review layout and the no-inspection path passed regression checks. |
| UI-03 | The production login and WEB2 login preview use the rounded CSS 3D cube. The recorded test exercises motion, pause and resume. Reduced motion and renderer failure show the poster. |
| UI-04 | Theme uses native radios and retains System, Light and Dark. Sune speed and training penalties and incidents also use grouped radios. Language, training session and fixture scenario use styled native pickers. WEB1, WEB2, WEB2-UI and training checks cover persistence, keyboard and touch. |

| Command | Exit | Result |
| --- | --- | --- |
| `git fetch origin` and base ancestry check | 0 | Assigned base is an ancestor of origin/main. |
| `pnpm install --frozen-lockfile` | 0 | Verified the pinned dependency lock. |
| `pnpm verify` | 0 | Specs, harness, lint, types, Nest tests and builds. |
| `node --test docs/harness/training-v1/contract.test.mjs` | 0 | 4/4. |
| `pnpm --filter web test:training` | 0 | 33/33. |
| WEB1 browser suite | 0 | 6/6, including animation and poster fallback. |
| WEB2 browser suite | 0 | 11/11. |
| WEB2-UI browser suite with captures | 0 | 9/9. |
| Training browser suite with recordings | 0 | 7/7. |
| BE2 browser suite against the Next production build | 0 | 2/2 with isolated HTTP fixtures. |
| `docker info` and Go service health probe | 1 and 28 | The Docker daemon was unavailable. Go was absent from PATH and port 3002 did not respond. |

- Inspection, arm, solve and review recordings with [Space](captures/inspection-through-solve-space.webm) and [emulated touch](captures/inspection-through-solve-touch.webm).
- Focus stills with [inspection at 390 px](captures/inspection-space.png), [solve at 390 px](captures/solve-space.png), [landscape inspection](captures/inspection-touch.png) and [landscape solve](captures/solve-touch.png).
- [Login animation](captures/login-animation.webm), [motion at 390 px](captures/login-motion-390-pt.png), [reduced-motion poster at 320 px](captures/login-reduced-320-en-dark.png) and [renderer-failure poster at 430 px](captures/login-renderer-fallback-430-pt-light.png).
- Timer layouts at [320 px, Portuguese dark](captures/training-320-pt-BR-dark.png), [390 px, Portuguese light](captures/training-pt-BR-light.png), [390 px, English light](captures/training-en-light.png), [390 px, English dark](captures/training-en-dark.png), [430 px, Portuguese dark](captures/training-430-pt-BR-dark.png) and [desktop](captures/training-1440-pt-BR-dark.png).
- [200% text](captures/text-200-pt-BR-dark.png), [quota failure](captures/quota-failure-en.png) and [five solves on the neutral Next shell](captures/production-shell-offline-en-dark.png).

## Pending integration

The backend lane's local integration server uses the real Go router and a disposable PostgreSQL database with synthetic proof delivery. It could not run in this environment. Live credential and mail providers, real Go/PostgreSQL and physical device sessions remain unverified here. G1 still depends on coordinator approval of the BE3 contract and an integrated retest.

At binding time, supply the local receipt kind from the submitted operation because the proposed GraphQL receipt omits it. Normalize nullable rejection fields and validate the fixed snapshot watermark. The proposal also caps corrections at 20 incidents. Current web records can hold more, so reconcile that limit with the coordinator before activating writes and preserve existing pending work.

## Rollback

Revert the web commits through the coordinator's integration PR. Preserve IndexedDB and pending records. The new database version adds an installations store, and the baseline fixture expects version 1. Reapply the newer web build to recover its queued records. If a deployed rollback must retire the offline shell immediately on reconnect, include an explicit worker retirement update at `/training-worker.js`. Devices that remain offline follow their grant expiry.
