# DEV-PREVIEW independent review

[Board](../README.md) · [Round handoff](https://github.com/RenzoGT/cubecore/blob/d61eecf5ad689e92818ecc99629b2f7ad1910117/docs/harness/round-handoff.md) · [PR #58](https://github.com/RenzoGT/cubecore/pull/58) · [Author runbook](https://github.com/RenzoGT/cubecore/blob/3a3aa7f54805e5524b058c3147a543a2e2cd2bd3/tools/local-preview/README.md)

**Verdict: changes requested at `3a3aa7f`. One P2 (PREV-R0, Windows `--port` takes over another program's loopback traffic) and P3 follow-ups.** Everything else passed. The launcher keeps every listener on IPv4 loopback, keeps its lifecycle and Go control credentials private, writes no logs, rejects database URL overrides and removed every process and temporary file it owned in all clean paths that were exercised. The real Go, PostgreSQL 17 and production Next path passed the author's Chrome suite and an independent walkthrough on the exact head and on the disposable combination with `e7d0f12`. The CRLF failure is a pre-existing repository issue in the Go vector test, not a launcher defect. On Windows the lifecycle, isolation, unit and partial-failure checks passed, but an explicitly requested port already held by another program on `0.0.0.0` is accepted and the preview captures that program's loopback traffic.

## Scope and revisions

| Item | Value |
| --- | --- |
| Task | DEV-PREVIEW, `chore/local-preview`, [parallel assignment](https://github.com/RenzoGT/cubecore/blob/d61eecf5ad689e92818ecc99629b2f7ad1910117/docs/harness/parallel.md) and [clickable release policy](https://github.com/RenzoGT/cubecore/blob/d61eecf5ad689e92818ecc99629b2f7ad1910117/docs/harness/clickable.md) |
| Original base | `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` |
| Head tested | `3a3aa7f54805e5524b058c3147a543a2e2cd2bd3` (unchanged since the handoff; PR head and remote branch match) |
| Code base | `e7d0f128c81821e735d6e89002507c0cc2cd8503` (main after Atlas R2.1, tree `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94`) |
| Disposable combination | `git merge --no-ff 3a3aa7f` on `e7d0f12`, clean, tree `3c271268aec0bf80cd83fb5bef514bce1a93129e`. Not pushed |
| Planning read | `d61eecf5ad689e92818ecc99629b2f7ad1910117` via `git show` (README, round-handoff, atlas-r1, parallel, clickable). Not merged |
| Diff against base | One commit, 10 new files, +2234 lines, all under `tools/local-preview/`. No product route, app code, schema, worker, lockfile or CI change |
| CI | `verify` succeeded on `3a3aa7f` |

Only `tools/local-preview` is in scope. Feed and composer remain synthetic harnesses. Community is not exposed. Decisions still pending in the atlas, login (#54) and other open PRs are not requirements here.

## Environment

Linux review host: Ubuntu 24.04.5, regular non-root account, Node 24.24.0, pnpm 9.11.0, Go 1.27.5 linux/amd64, PostgreSQL 17.12 (official `postgres:17` binaries run natively, not in a container), Chrome for Testing 159.0.8154.112 through Playwright 1.58.2 in a separate tool directory. Fresh clones per checkout, `core.autocrlf=false` for LF copies.

Windows host (founder PC, run on its own device and reported back): Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.113, Go 1.27.5 windows/amd64 and PostgreSQL 17.12 (embedded-postgres binaries left in `%TEMP%` by an earlier review, passed through `PREVIEW_GO` and `PREVIEW_PG_BIN`; neither is on `PATH`). Fresh LF (`core.autocrlf=false -c core.eol=lf`) and CRLF (`core.autocrlf=true`) worktrees of `3a3aa7f` under `%TEMP%`, removed afterwards. The original checkout's status was identical before and after. Only the head was tested there, not the combination or the Chrome suites.

## Findings

No P1 finding.

| ID | Severity | Location | Finding | Suggested follow-up |
| --- | --- | --- | --- | --- |
| PREV-R0 | P2 | `tools/local-preview/http.mjs:9-16`, `preview.mjs:253-258`, `preview.test.mjs:222` | On Windows `start --port N` succeeds when another program listens on `0.0.0.0:N`, because Windows allows the more specific `127.0.0.1` bind (`exclusive: true` only affects Node cluster). While the preview ran, `127.0.0.1:N` and `localhost:N` reached the preview and only the LAN address still reached the other program. This contradicts the README promise to report an occupied port without disturbing its listener. Linux refused the same case. The unit test covers only a `127.0.0.1` holder | Before listening on a requested port, refuse it when a TCP connect to `127.0.0.1:N` (and `[::1]:N`) succeeds, or probe binds on `0.0.0.0` and `::`. Add a test with a wildcard holder. Default OS-allocated ports are unaffected |
| PREV-R1 | P3 | `tools/local-preview/processes.mjs:28`, `:132` | On Windows pnpm runs through `cmd.exe /d /s /c` and `stop` calls `child.kill`, which ends only the direct process. A stop or timeout during `pnpm install` could leave pnpm and Node descendants running inside the temporary workspace. POSIX uses process groups and was clean. On Windows, `stop` after ready left no `postgres.exe`, `local-integration.exe` or preview Node child; a stop during `pnpm install` was not exercised there | Terminate the Windows process tree (`taskkill /T /F /PID`) for owned children, or launch pnpm's JavaScript entry with `process.execPath` |
| PREV-R2 | P3 | `tools/local-preview/panel.mjs:43`, `README.md:54` | After merging into `e7d0f12` the panel says the approved community module is not present in this revision, but WEB4-C is accepted and present on main. Behavior is correct (no link, no simulated community), only the explanation becomes false | Reword to "not exposed in the preview until WEB4-INT" at merge time |
| PREV-R3 | P3 | `README.md:51` | The walkthrough names **Sincronizar agora**. The pt-BR button is **Sincronizar** (`Sync now` in English) | Fix the label |
| PREV-R4 | P3 | `processes.mjs:82-96`, `preview.mjs:184`, `preview.mjs:418` | `diagnose` prints a JavaScript object rather than JSON, unlike `status`. Failures surface only a hint such as `PostgreSQL initdb failed (exit 1).` or `go test ./... failed (exit 1).` The actionable tool line (missing `postgresql.conf.sample`, the failing Go package) is discarded. Secrecy is preserved, but the first-run diagnosis needs a manual rerun | Print a bounded, sanitized tail for tools that never receive credentials (initdb, compile, `go vet`, failing package names from `go test`) |
| PREV-R5 | P3 | `preview.mjs:447`, `README.md:110` | After the supervisor is killed, every child stopped (good), but the slot (867 MB) stays and `status` and `stop` exit 1 until it is removed by hand. The README recipe and hash were verified | Optional `stop --stale` that removes the slot only when the recorded listener is unreachable and no owned process remains |
| PREV-R6 | P3 | `services.mjs:316` | `stop` during the Next build makes `start` report `Next production build failed (exit 143).` The cleanup itself was correct | Report "stopped during startup" when shutdown was requested |
| PREV-R7 | P3, unverified | `http.mjs:7`, `:12` | The gateway binds `127.0.0.1` but prints `http://localhost:<port>`. If another process listens on `[::1]` with the same port, Chrome may prefer it and send the preview's `localhost` cookies there. The review host has no IPv6 loopback, so this was not reproduced | Probe or reserve `[::1]:<port>` as well, or fail when it is occupied |
| PREV-R9 | P3 | `preview.mjs:260-263`, `services.mjs:94` | Mode `0o600` on `owner.json` and the temporary password file has no effect on Windows. They inherit the `%TEMP%` ACL, which on the founder PC also grants Modify to a sandbox users group and one other SID. The token controls status, stop and go-check only | Set an explicit owner-only ACL on the slot on Windows, or document the limitation |
| PREV-R8 | Pre-existing, outside the diff | `services/api/internal/identity/offlinegrant/offlinegrant_test.go:243`, `.gitattributes` | A `core.autocrlf=true` checkout turns `services/api/docs/offline-grant-vectors.json` into CRLF and `TestPublishedVectors` fails as stale. Reproduced on Linux and on Windows (`offlinegrant_test.go:243`, exit 1 in CRLF, exit 0 in LF). Every other Go package and `pnpm verify` passed in the same CRLF checkout. The launcher's `go-check` inherits the failure | Backend owner: add `services/api/docs/*.json text eol=lf` (or compare after newline normalization). Not a DEV-PREVIEW blocker |

Informational, not defects: any local process can reach the loopback gateway and obtain a synthetic session by sending a matching `Origin` header, which is expected for a developer tool with synthetic data. The ownership slot name is predictable from the checkout path, so another account on a shared POSIX host could pre-create it and block `start` (denial only, the slot is created `0700` and ownership checks refuse foreign directories). The launcher strips proxy and CA variables from child environments (`processes.mjs:9`), so a first Go module download behind an authenticated proxy would fail inside the launcher. This host reaches the Go proxy directly, so that path was not reproduced. Warming the cache with `go mod download` beforehand avoids it.

## Results

### Repository checks

| Command | Head `3a3aa7f` | Combination `3c27126` | CRLF copy of head |
| --- | --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | 0 | 0 (offline) |
| `pnpm verify` | 0 | 0 | 0 |
| `pnpm check:specs`, `pnpm test:harness` | 0, 0 | 0, 0 | 0, 0 |
| `pnpm --filter web test:training` | 0, 59 passed | 0, 59 passed | not run |
| `pnpm --filter web generate:training --check` | 0 | 0 | not run |
| `node --test docs/harness/training-v1/contract.test.mjs apps/web/tests/social/feed/unit.test.mjs apps/web/tests/social/feed/media-scope.test.mjs` | 0, 25 passed | 0, 25 passed | not run |
| `node --test apps/web/tests/social/community/unit.test.mjs apps/web/tests/social/community/data-binding.test.mjs` | n/a | 0, 20 passed | n/a |
| `node --test tools/local-preview/preview.test.mjs` | 0, 7 passed | 0, 7 passed | 0, 7 passed |
| `node --test tools/local-preview/startup-failure.test.mjs` | 0, 1 passed | 0, 1 passed | not run |
| `PREVIEW_BROWSER_TOOLS=… node --test tools/local-preview/browser.test.mjs` | 0, 2 passed | 0, 2 passed | 0, 2 passed |
| `preview.mjs go-check` (live preview database) | test and vet passed | test and vet passed | vet passed, test failed (PREV-R8) |
| `GOWORK=off go test -count=1 ./...` and `go vet ./...` against a separate PostgreSQL 17, `CUBECORE_API_REQUIRE_DB_TESTS=1` | 0, 9 packages ok | not repeated (no Go change on main) | 1, only `offlinegrant` failed |

The first `startup-failure` run on this host failed because the extracted PostgreSQL lacked `postgresql.conf.sample`. The launcher reported only `PostgreSQL initdb failed (exit 1).` (PREV-R4) and still cleaned its slot and listener. The test passed after the installation was completed.

### Lifecycle and isolation (Linux, head and combination)

| Check | Observed |
| --- | --- |
| `diagnose` | Printed Node, pnpm, Go and PostgreSQL versions, exit 0 |
| `status` while starting | Showed each stage (Go compile, Next build) from a second shell |
| `start` while running | `A preview already owns this checkout. Use status or stop.`, exit 1 |
| `stop`, `status`, `start`, `status`, `stop` | Clean restart, new panel port, no owned process or `cubecore-preview-*` directory left |
| `start --port` on a port held by another `127.0.0.1` or `0.0.0.0` listener | `Loopback port … is already in use.`, exit 1, the foreign listener still answered, `status` stopped |
| `stop` during the Next build | Clean, no process or slot left (message per PREV-R6) |
| SIGKILL PostgreSQL postmaster after ready | Supervisor stopped everything and removed the slot in about 2 s |
| SIGKILL `next-server` after ready | Same, about 2 s |
| SIGKILL supervisor | Runners stopped Go, PostgreSQL and Next. Slot left, `status`/`stop` exit 1 with the recovery hint. Manual removal per README worked (PREV-R5) |
| Optional fixture failure (feed harness altered in a disposable worktree) | `Ready with an unavailable social fixture`, Feed card **Indisponível**, training 200, composer available |
| Two previews from different checkouts at once | Separate slots and ports. Both stopped cleanly |
| Listeners | Gateway, both fixtures, PostgreSQL (`-k ""`, no Unix socket), Go API and control, Next: all `127.0.0.1` only |
| Slot permissions | Directory `0700`, `owner.json` and `npmrc` `0600`, password file removed after `initdb` |
| Admin endpoints | 404 without the bearer token, with a wrong token, with any `Origin` or `Sec-Fetch-Site`, or with `Host: 127.0.0.1` |
| Gateway | 403 for `Host: 127.0.0.1`, foreign `Host`, `//host` targets, cross-site fetches and sign-in posts without or with a foreign `Origin`. 503 for `PUT`. Next headers preserved, `X-Frame-Options: DENY` added |
| Go control port | `/shutdown`, `/mail` and `/readyz` return 404 without the private key |
| Secrets | No log files. `start`, `status` and `go-check` outputs and copied logs contain no token, password or database URL. Process command lines carry none |

### Chrome walkthrough with synthetic data

Script [`walk.mjs`](#evidence) ran on a fresh preview of the head and, separately, of the combination: 21 of 21 checks passed on both.

- Panel in pt-BR, System Light 320 px, System Dark 390 px, Light 1280 px, reduced motion: no horizontal overflow, keyboard order `Entrar como A > Entrar como B > Abrir treino > Ver tela de login > Abrir feed > Abrir rascunhos`, no Community link, fixture links open in new tabs with `noreferrer`.
- **Ver tela de login** reached the app gate (atlas A01). A signed in through the official Go transaction, a second **Entrar como A** in the same profile returned 409 with the Portuguese notice.
- A enabled offline training (S39/S40), closed every tab and reopened `/training` offline from the service worker (N05), saved two solves with inspection off (T01, T08, T09) and kept three pending operations.
- After reconnecting, the first `syncTraining` response was dropped after the server committed it. The client replayed the same operations, all receipts were `APPLIED`, pending reached 0 and the server held exactly two attempts and one session.
- **Sair** cleared the session (`me` unauthenticated, timer hidden). B then signed in **in the same profile**: different member, empty history, no server changes, and its single pending operation was its own new session (one `SESSION` after sync). A re-entered as the same member with two attempts.
- A persistent profile reused across two runs on the same `--port`: the stale cookie was rejected, the old run's unsynced attempt was neither shown to the new A nor uploaded (server held only the new `SESSION`).
- Feed (H01, H02, H11) and Rascunhos (C19, C21) open on two distinct `127.0.0.1` origins, separate from the `localhost` training origin. No CubeCore cookie is readable there. The explicit theme propagated. With normal motion the tab change ran two 180 ms animations, with reduced motion none.

The author's `browser.test.mjs` also passed on both trees: five offline solves, six applied receipts, identical replay, zero pending, B empty, logout and re-entry, feed playback and composer reload and simulated publication (C13, C24). Run it on a fresh preview: on a reused preview A already has records and its count assertions fail by design.

### LF and CRLF

| Copy | `git ls-files --eol` | Result |
| --- | --- | --- |
| LF clone of `3a3aa7f` | `i/lf w/lf` for the vectors file | All Go tests pass |
| `core.autocrlf=true` worktree of `3a3aa7f` | `i/lf w/crlf` for the vectors file, `localserver_test.go`, the feed harness and `preview.mjs` | Launcher start, unit tests, author browser suite and `pnpm verify` passed. The launcher normalizes CRLF in the files it adapts. Only `TestPublishedVectors` failed (PREV-R8) |

### Windows (head only)

| Check | Observed |
| --- | --- |
| `pnpm install --frozen-lockfile` (LF and CRLF) | 0 |
| `diagnose` | 0 (object output, PREV-R4) |
| `start`, `status` from a second shell, `stop`, `start`, `stop` | 0. Ready in 149 s, then 89 s on a new panel port. Stages visible while starting. Stops took 16 s and 22 s. No owned process left and `%TEMP%\cubecore-preview-<hash>` removed |
| Listeners | All on `127.0.0.1`. PostgreSQL `-h 127.0.0.1 -k ""`, scram-sha-256, `log_statement=none`. Panel 403 on `127.0.0.1`, fixtures 421 on `localhost`. Admin endpoints 404 without the token. No secret in any output |
| `start --port` on a port held on `127.0.0.1` | Exit 1, holder untouched, no slot or PostgreSQL left |
| `start --port` on a port held on `0.0.0.0` | **Exit 0**, preview captured loopback traffic for that port (PREV-R0). The holder answered on loopback again after `stop` |
| `node --test tools/local-preview/preview.test.mjs` | 0, 7 passed (LF and CRLF) |
| `node --test tools/local-preview/startup-failure.test.mjs` | 0, 1 passed, nothing left |
| CRLF `start`, `go-check`, `stop` | Ready in 64 s. `go-check` exit 1 with only `go test ./... failed (exit 1).` (PREV-R8, PREV-R4). Stop clean |


## What WEB4-INT needs from the launcher after it merges

Not a requirement for this PR. Recorded so INT and the launcher stay compatible.

1. Allow `PUT` (and any method INT uses) on the approved same-origin `/media/*` upload path only. The gateway currently answers 503 for anything other than GET, HEAD and POST (`preview.mjs:235`), and the BE4 contract uploads with PUT.
2. Offer at least three synthetic accounts. The panel and `formChoice` accept only A and B (`http.mjs:102`), while the WEB4 matrix requires three.
3. Let sign-in return to the integrated social entry, not only `/training` (`http.mjs:169`), and add panel links to the real authenticated feed, composer and profile routes.
4. Retire or clearly separate the simulated Feed and Rascunhos cards once the real routes exist, so testers cannot confuse fixture publication with real publication. Update the Community card (PREV-R2).
5. Keep the Go integration server's synthetic media processor and expiry behavior reachable through the gateway, and add a browser check for upload, preview confirmation, publication to a second account and follower removal.
6. Repeat the integrated session-invalidation, expired media and PostgreSQL checks requested in the round handoff through the launcher, not only through fixtures.

## Not covered

- Physical phones, PWA installation and phone URLs. A desktop loopback URL is not a phone URL.
- IPv6 loopback behavior (PREV-R7) and a cold Go module download behind an authenticated proxy.
- The original raw `be3-local.test.mjs` against the preview.
- Combination with #54 or any other open PR (not a dependency). #54 keeps the `cc-theme` cookie name the panel reads.
- macOS.
- Windows Chrome walkthrough, Windows `browser.test.mjs`, Windows `pnpm verify` and the Windows combination with `e7d0f12`. The Linux runs cover those paths. The author reported the Windows Chrome suite.

## Rollback

Report only. Nothing was pushed to `chore/local-preview`. Revert this review commit if needed. Rolling back DEV-PREVIEW itself means reverting its single commit, which touches only `tools/local-preview/`. Stop any running preview first. Remove a stale `cubecore-preview-<hash>` directory only after confirming its listeners and processes are gone.

## Evidence

Stored outside Git in the project folder `dev-preview-review/`: screenshots for both trees (`head/`, `combo/`), fixture clips in normal and reduced motion, the reviewer scripts `walk.mjs`, `lifecycle.sh` and `reuse.mjs`, and sanitized test logs (`logs/`). No account, cookie, token, capability or database URL is stored.
