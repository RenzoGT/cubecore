# CubeCore local preview

DEV-PREVIEW starts a disposable desktop environment from one checkout. The panel is in Brazilian Portuguese. Training uses the production Next build, the repository's Go integration test and a fresh PostgreSQL 17 cluster. Feed and composer use separate synthetic harnesses. The delivery base is `13ae4f7dbd5b3f1107df2aeb222c8816a28593da`. Product preferences follow the decisions at `60cb5b3f7251d2d25ab2238734317df226b0bc1b`.

## Requirements

- Node 24, pnpm 9.11.0, the Go module toolchain (`go1.27.5`), and native PostgreSQL 17 with `initdb`, `postgres` and `pg_ctl`. Use a regular non-administrator account. PostgreSQL on POSIX refuses to initialize as root.
- Run the repository's frozen installation first so the preview can reuse the pnpm store offline. Allow space for a second web build and the temporary PostgreSQL cluster. The first Go build may need public module and toolchain downloads. Chrome is required for the browser checks.
- Put Go and PostgreSQL on `PATH`, or set `PREVIEW_GO` to the absolute Go executable and `PREVIEW_PG_BIN` to PostgreSQL's `bin` directory. PowerShell examples use installed tool paths that you can replace. The launcher rejects database URL overrides and keeps database credentials in its owned subprocesses.

### Windows PowerShell

The launcher uses the built-in Windows PowerShell to put commands such as pnpm and Next build into a private Windows Job Object. PostgreSQL keeps a direct child handle for its graceful stop.

For Go verification, preserve LF when creating the checkout. `git ls-files --eol services/api/docs/offline-grant-vectors.json` should report `w/lf`. The base test compares exact bytes. Use `git -c core.autocrlf=false -c core.eol=lf worktree add --detach <new-directory> <revision>` for a fresh review checkout if Git converts the file to CRLF.

```powershell
# Optional when these commands are already available on PATH.
$env:PREVIEW_GO = 'C:\Program Files\Go\bin\go.exe'
$env:PREVIEW_PG_BIN = 'C:\Program Files\PostgreSQL\17\bin'

pnpm install --frozen-lockfile
node tools/local-preview/preview.mjs diagnose
node tools/local-preview/preview.mjs start
node tools/local-preview/preview.mjs status
node tools/local-preview/preview.mjs go-check
node tools/local-preview/preview.mjs stop
```

### POSIX sh

```sh
# Optional when these commands are already available on PATH.
export PREVIEW_GO=/usr/local/go/bin/go
export PREVIEW_PG_BIN=/usr/lib/postgresql/17/bin

pnpm install --frozen-lockfile
node tools/local-preview/preview.mjs diagnose
node tools/local-preview/preview.mjs start
node tools/local-preview/preview.mjs status
node tools/local-preview/preview.mjs go-check
node tools/local-preview/preview.mjs stop
```

Copy the `panel` URL printed by `start` into a disposable Chrome profile. Keep the browser hostname as printed so Chrome accepts the `Secure` session cookies. The default port is allocated by the OS. `start --port <port>` checks for an existing TCP listener on both localhost address families before dependency checks or starting PostgreSQL. On a conflict the command exits 1 with `port-in-use` and leaves the other listener available. The TCP checks and binds are separate OS operations. Concurrent binds can still race the preflight. `diagnose` and `status` return JSON. Errors report a fixed category and message. Raw child output stays private. Run `status` from a second terminal during startup. It shows the current phase and lists the fixture URLs once available. `go-check` runs `go test ./...` and `go vet ./...` from `services/api`, with PostgreSQL tests required and isolated databases created by the existing test support. Run `stop` from the same checkout.

## Screen walkthrough

| Screen                                      | Access and clicks                                                                                                                                                                                                                                                                                                                     | Expected result and data                                                                                                                                                                                                                                                                                                                                                                                            | Limits                                                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel                                       | Open the printed `panel` URL. Inspect the status below each screen name.                                                                                                                                                                                                                                                              | Training lists real services with simulated identity. Feed and Rascunhos are simulated and open in separate tabs.                                                                                                                                                                                                                                                                                                   | Only applications pinned in the checkout are exposed. Use a fresh disposable profile for each preview run.                                                                                                                            |
| Login and re-entry                          | From the panel, click **Ver tela de login** to inspect the app's gate. Return to the panel and click **Entrar como A**. In training, click **Sair**, return to the panel and click **Entrar como A** again. Open another disposable Chrome profile and enter as **B**.                                                                | The launcher completes the official Go login transaction using generated `example.test` accounts and a synthetic Google proof. First registration uses the test mailbox. Returning accounts use the linked test identity. The Go API issues the same cookie types and enforces the same session checks as ordinary login. A re-enters the same account during this run. B has its own session and training records. | Real mail, passwords, federated providers and real account data are outside this preview. The app's ordinary signed-out UI can be inspected independently from the panel entry.                                                       |
| Training and sync                           | Enter as A, click **Ativar treino offline**, wait for **Disponível offline**, and open the training tools. For a quick exercise, turn off inspection, wait for a scramble, hold Space for at least 300 ms, release, then press Space to stop. Repeat five times. Open the attempt history and use **Sincronizar** after reconnecting. | The app saves attempts in browser storage. Training sync uses `be3-training-2`, Go commits the changes in PostgreSQL and the queue clears after applied receipts. With five solves in a new session, expect five attempts plus one session receipt and zero pending operations. B starts with empty history.                                                                                                        | Full receipt payloads are verified by the automated browser check. The source app owns timer and offline behavior. Phone acceptance and PWA installation are deferred.                                                                |
| Feed and post detail                        | Click **Abrir feed**, switch **Para você** and **Seguindo**, then use a card's play control or open its detail.                                                                                                                                                                                                                       | The accepted feed components render synthetic posts and a local sample video. Moving between tabs and detail exercises the fixture client.                                                                                                                                                                                                                                                                          | Feed state and media capabilities are simulated. Following and comment slots are placeholders for WEB4-C. Live moderation, authorization and private media are outside this fixture.                                                  |
| Draft list, composer and publication review | Click **Abrir rascunhos**, then **Novo post**. Enter a synthetic caption under **Legenda**, wait for **Rascunho salvo neste dispositivo** and reload. Reopen the draft, click **Revisar post**, then **Publicar**.                                                                                                                    | A fresh browser origin starts empty. Edits survive reload in the composer origin. The in-memory publication adapter returns **Publicação confirmada**.                                                                                                                                                                                                                                                              | The composer uses its own browser storage and simulated upload/publication. It does not import the live training account, seed timer attempts or publish into the feed fixture. Drafts are local to that specific origin and profile. |
| Community                                   | Inspect the **Comunidade** card on the panel.                                                                                                                                                                                                                                                                                         | The card reports **Indisponível** while the preview awaits WEB4-INT.                                                                                                                                                                                                                                                                                                                                                | WEB4-C can be present in the checkout. Community exposure belongs to the separate WEB4-INT assignment.                                                                                                                                |

The panel follows the browser's System theme with Light fallback, and reads explicit Light or Dark from the current app preference cookie. The feed and composer inherit that explicit choice when opened from the panel. The Next login and training screens retain the source app's own preferences. Startup gives the browser separate social origins so the composer cannot touch the training origin's IndexedDB.

## Verification

```sh
pnpm verify
pnpm --filter web test:training
pnpm --filter web generate:training --check
node --test docs/harness/training-v1/contract.test.mjs apps/web/tests/social/feed/unit.test.mjs apps/web/tests/social/feed/media-scope.test.mjs
node --test --test-concurrency=1 tools/local-preview/preview.test.mjs tools/local-preview/startup-failure.test.mjs tools/local-preview/lifecycle.test.mjs
```

The CLI unit suite expects the preview to be stopped. The startup failure suite builds a temporary, intentionally incomplete checkout with the launcher and no Go test source. It starts PostgreSQL, fails during Go setup and verifies that the port can be rebound and the preview is stopped. On Windows, the lifecycle suite uses a controlled pnpm stand-in whose descendant serves a disposable loopback listener. It exercises a runner timeout and CLI stop during workspace installation with native Go and PostgreSQL. Both cases check that the descendant closes and a separate listener stays available. The normal restart check is `start`, `stop`, `status`, `start`, `status`, `stop`. Open the second panel from a fresh browser profile and verify that its new synthetic account has empty training history and no pending writes.

Use a separate tooling directory for Playwright. Start a fresh preview before each run of `browser.test.mjs` so the checks begin with no stored training records.

```powershell
$previewBrowserTools = Join-Path ([IO.Path]::GetTempPath()) ('cubecore-preview-browser-' + [guid]::NewGuid())
npm install --prefix $previewBrowserTools --no-package-lock --no-audit --no-fund playwright@1.58.2
$env:PREVIEW_BROWSER_TOOLS = $previewBrowserTools
node --test tools/local-preview/browser.test.mjs
```

```sh
preview_browser_tools=$(mktemp -d)
npm install --prefix "$preview_browser_tools" --no-package-lock --no-audit --no-fund playwright@1.58.2
PREVIEW_BROWSER_TOOLS="$preview_browser_tools" node --test tools/local-preview/browser.test.mjs
```

Browser acceptance covers the access gate, two member sessions, logout and re-entry (AUTH-01, AUTH-06–08), five offline attempts, replay of a committed acknowledgement, and isolation with zero pending writes (TIMER-01, TIMER-02, TIMER-05, TIMER-07). It also covers feed playback, theme propagation and the composer draft and simulated publication flow. The original [WEB3-INT runbook](../../apps/web/review/WEB3-INT/README.md) and [BE3 test server](../../services/api/docs/training-contract.md#local-integration-server) describe the broader app and provider fixtures. The unmodified `be3-local.test.mjs` accepts raw control and database endpoints. The preview browser suite keeps those endpoints private and observes receipts through the browser's same-origin GraphQL traffic.

### DEV-PREVIEW-R1 review evidence

The correction starts at `3a3aa7f54805e5524b058c3147a543a2e2cd2bd3`. The combination copies only `tools/local-preview/` into a detached checkout of `e7d0f128c81821e735d6e89002507c0cc2cd8503`. Both runs used Windows 10 22H2 (build 19045), Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12 and Chrome 159.0.8154.113. IPv4 and IPv6 loopback were available.

- PREV-R0 and PREV-R7. Four requested-port tests hold `127.0.0.1`, `0.0.0.0`, `::1` and `::` on disposable HTTP listeners. Their status, header and body match before, during and after every refusal. All attempts exit 1 with `port-in-use` and release the ownership slot. Automatic allocation serves the panel on both loopback families.
- PREV-R1 and PREV-R6. The timed installer and interrupted CLI installation each have a descendant with its own loopback listener. The descendant closes while an independent listener keeps answering. A separate Windows check interrupted the real pnpm install after it created the virtual store. `start` returned `interrupted` and the temporary workspace was removed.
- PREV-R2–R5. The Community card awaits integration, the walkthrough uses **Sincronizar**, and CLI diagnostics use JSON categories with fixed text. The stale-slot test confirms that `start`, `status` and `stop` leave unproven state intact.
- On the author checkout and the combination, `pnpm install --frozen-lockfile`, `pnpm check:specs`, `pnpm test:harness` and `pnpm verify` passed. The author checkout also passed 59 web training tests, the generated contract check and 25 shared-contract and feed tests. The combination passed 20 Community unit and data-binding tests.
- The final Windows run passed 17 CLI, partial startup and lifecycle tests and both Chrome scenarios on each checkout. The walkthrough used a new Go and PostgreSQL instance for each run. Two sessions stayed separate, five offline solves produced six applied receipts with identical replay and zero pending operations, and logout and re-entry worked. Feed playback and draft reload and simulated publication passed on their separate origins.
- `node tools/local-preview/preview.mjs go-check` passed `go test ./...` and `go vet ./...` against the combination's dedicated PostgreSQL with database tests required. The combination had LF vector bytes. The CRLF failure described below is still documented for the author checkout.

This round exercised Windows only. Linux, macOS, real identity providers, phones and PWA installation were outside the retest. The launcher continues to expose the synthetic social fixtures while Community awaits WEB4-INT.

### Initial delivery Windows checks

Windows used Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12 and desktop Chrome 159.0.8154.113.

| Command or check                                                                                | Result                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` and `pnpm verify`                                              | Exit 0. The verification was repeated with the Turbo cache bypassed.                                                                                                                                                                                                                                                    |
| `pnpm --filter web test:training` and `pnpm --filter web generate:training --check`             | 59 tests passed and the generated contract matched.                                                                                                                                                                                                                                                                     |
| Training contract vectors, feed unit tests and media scope tests                                | 25 passed.                                                                                                                                                                                                                                                                                                              |
| Existing feed and composer browser suites with Playwright and axe-core                          | 37 feed and 18 composer tests passed.                                                                                                                                                                                                                                                                                   |
| `node --test tools/local-preview/browser.test.mjs`                                              | Both Chrome scenarios passed. Chrome saved five solves offline, saw six applied receipts and identical replay, reported zero pending writes, and kept B's history and server changes empty. A signed out and re-entered the same account. Feed playback and composer reload and publication passed on separate origins. |
| `node --test tools/local-preview/preview.test.mjs tools/local-preview/startup-failure.test.mjs` | The two files passed separately, seven unit checks and one native PostgreSQL partial startup check. The occupied port's independent listener stayed reachable.                                                                                                                                                          |
| Stop and restart                                                                                | The preview stopped, removed its temporary workspace, and opened the panel and both fixture origins on another run.                                                                                                                                                                                                     |
| Go checks against the Windows worktree                                                          | `go vet ./...` passed. `go test ./...` exited 1 in `internal/identity/offlinegrant/TestPublishedVectors`. Git reported an LF index and CRLF working bytes for `services/api/docs/offline-grant-vectors.json`. Go integration packages passed with PostgreSQL required.                                                  |
| Go checks from a temporary Git archive of the base                                              | `go test ./...` and `go vet ./...` both exited 0 with PostgreSQL required. The archived vector fixture matched the original LF Git blob byte for byte.                                                                                                                                                                  |

The restricted Windows sandbox initially blocked filesystem traversal by esbuild. The affected Windows checks ran with the required filesystem access. POSIX launch, native phone testing and PWA installation were untested. The original raw `be3-local.test.mjs` was not run against the preview.

## Isolation and recovery

- The panel binds to IPv4 loopback and also to IPv6 loopback where available, so both localhost addresses serve the same preview. The other services bind to IPv4 loopback. The panel gateway and social fixtures check the listener host and browser origin. The Go app keeps its existing CSRF and session checks. A temporary Go test overlay protects proof, mail and shutdown calls with a process-private credential. The lifecycle requests use a different credential in the user's temporary ownership directory. Neither control credential appears in URLs or diagnostics.
- The launcher builds in its own source copy. Its only source adaptations are to the staged test harnesses and the Go test overlay. Next and generated worker assets are built with `be3-training-2` in that copy. Normal repository builds keep their usual authentication and worker behavior. No database URL is taken from the caller.
- `stop` uses the owned supervisor and its child handles. On Windows, closing the private command job also closes owned descendants. A stop requested during startup reports `interrupted` after cleanup. Go drains through its private shutdown path. PostgreSQL stops against its own data directory, and the launcher removes that directory and the temporary build. A failed required service cleans up the run. A failed optional fixture displays **Indisponível** while training remains usable. Internal ports can be claimed between selection and bind. If startup reports such a conflict, rerun `start` to allocate new ports.
- After a forced process kill or machine restart, `status` may report stale ownership. Verify which checkout owns the slot, that all its listeners and child processes are inactive, and that the resolved directory is the expected direct child of the OS temp directory. Keep the slot in place whenever any of those facts are uncertain. With all three verified, remove the corresponding `cubecore-preview-<checkout hash>` directory in the OS temp folder. The hash is the first sixteen hexadecimal digits of SHA-256 over the checkout's real absolute path as resolved by Node. Never use the recorded state to kill a process by a stale PID. Keep the pnpm store and Go caches for subsequent runs. On Windows, the temporary files inherit the parent directory ACL. Use a private per-user temp directory on a shared host.
- The same hostname can share cookies across ports. Keep the preview in a dedicated profile away from other CubeCore work on `localhost`. Browser storage is origin-scoped and remains in the dedicated profile after `stop`. Discard the profile when you finish reviewing. Reusing the same selected port across runs can reopen old browser data until account checks complete.

To roll back, stop the preview and revert the DEV-PREVIEW-R1 correction through the repository's review procedure. Revert the initial DEV-PREVIEW commit as well if retiring the launcher. Startup cleanup removes its disposable database and temporary build.
