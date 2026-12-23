# DEV-PREVIEW-R1 independent retest

[Board](../README.md) · [Round handoff](https://github.com/RenzoGT/cubecore/blob/a56cd7f66d034033bfc040abb93192a9ba4d32f0/docs/harness/round-handoff.md) · [PR #58](https://github.com/RenzoGT/cubecore/pull/58) · [First review](https://github.com/RenzoGT/cubecore/blob/8e78015ea362b62b8bdaf8bca00eef0880a171de/docs/harness/reviews/dev-preview-review.md) · [Runbook at the tested head](https://github.com/RenzoGT/cubecore/blob/9e43d394e80a921080e939d149536783d495cfeb/tools/local-preview/README.md)

**Recommendation: accept `9e43d39` for the tested scope.** The P2 that blocked the first review (PREV-R0) no longer reproduces on real Windows, on the head or combined with main. No P1 or P2 is open. Three P3 follow-ups remain, plus one `go-check` failure on Windows that was not explained and did not recur. The scope is a local developer tool. This is not acceptance of WEB4-INT, of any partial integration, or of the checks listed as not run.

## Revisions

| Item | Value |
| --- | --- |
| Head tested | `9e43d394e80a921080e939d149536783d495cfeb`, tree `569959960ea99e3ce00bd6a228ec1576f940760f`. Still the remote head when this report was written |
| Compared with | `3a3aa7f54805e5524b058c3147a543a2e2cd2bd3`. One commit, 11 files, +927 −157, all under `tools/local-preview/` |
| Reference base | `e7d0f128c81821e735d6e89002507c0cc2cd8503` (main) |
| Combination | Clean `git merge --no-ff` of the head into the base, tree `560d5d03bc30c3bf77f6b940a65814382410e1e7`, built independently on Linux and Windows with the same result. Not pushed |
| Planning read | `a56cd7f66d034033bfc040abb93192a9ba4d32f0`, via `git show`, not merged |
| CI | `verify` succeeded on the head |

## Environments

- **Windows, native.** Windows 10 22H2 (19045.6466), Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12, Chrome 159.0.8154.113, Playwright 1.58.2. IPv4 and IPv6 loopback available. Fresh LF clone and private `TEMP` in a disposable directory. Up to three previews ran in parallel, so timings are inflated.
- **Linux.** Ubuntu 24.04.5, non-root, Node 24.24.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12, Chrome for Testing 159.0.8154.112, Playwright 1.58.2. No IPv6.

All accounts, listeners and data were synthetic. No firewall rule, installed service, existing database or personal browser profile was used or changed.

## Status of the earlier findings

| ID | Result | Evidence |
| --- | --- | --- |
| PREV-R0, occupied wildcard port (P2) | **Fixed** | Own Windows probe below. The guard is the TCP check before binding (`http.mjs:35-68`). Windows itself still allows the overlapping bind |
| PREV-R1, Windows process trees | **Fixed** | Real pnpm install and Next build interrupted, and timeouts of real pnpm and a `cmd` → node → detached node chain. No descendant left. Independent node, PowerShell and `cmd` processes survived the interruptions |
| PREV-R2, Community card | **Fixed** | "A prévia aguarda a integração de Comunidade." with no link, on both trees |
| PREV-R3, button label | **Fixed** | README says **Sincronizar**, as the UI does |
| PREV-R4, diagnostics | **Mostly fixed** | JSON categories with fixed text. The missing PostgreSQL files and CRLF cases have their own category. A failing Go package is still not named, see R1-F2 |
| PREV-R5, stale state | **Documented, by design manual** | Unproven slots stay intact and the README recovery worked. See R1-F1 for a foreign listener on the old port |
| PREV-R6, stop during startup | **Fixed** | `interrupted`, "Preview stopped during startup." |
| PREV-R7, IPv6 localhost | **Fixed** | The panel answers on `127.0.0.1` and `[::1]`, and occupied `::1` and `::` ports are refused |
| PREV-R8, CRLF vectors | **Open, outside this PR** | Still fails in a CRLF checkout, now with a useful `go-fixture` hint. Belongs to the backend owner |
| PREV-R9, Windows ACL | **Documented** | The README asks for a private per-user temp directory on shared hosts |

## Open findings

### R1-F1 · P3 · Stale state trusts any JSON listener on the recorded port

`tools/local-preview/preview.mjs:484-533`. If the supervisor was killed and another program later listens on the recorded port, a 200 `application/json` response is accepted as the supervisor. Reproduced on both systems.

1. Start the preview and kill only its supervisor. The slot remains.
2. Serve `{"state":"ready"}` as `application/json` on the port recorded in `owner.json`.
3. `status` prints the foreign JSON and exits 0. `stop` does not finish. Probes ended it at 12 s on Linux and 20 s on Windows. The code waits up to 180 s.

Both commands send the stale bearer token to that listener. Nothing was deleted and the token controls nothing once the supervisor is gone. Suggested fix: have the supervisor prove knowledge of the token (for example an HMAC over a client nonce) before the CLI trusts it, and validate the response shape.

### R1-F2 · P3 · A failing `go-check` does not say which package failed

`tools/local-preview/preview.mjs:192-200`, `tools/local-preview/diagnostics.mjs:79-95`. On Windows the first `go-check` on the head failed once: `go test ./...`, exit 1, category `command-failed`, after 324 s with other previews running. `go vet` passed. **The cause is unknown** because the output is discarded.

It did not recur. A raw `go test -count=1 ./...` with its own PostgreSQL passed all nine packages, two later `go-check` runs passed (the second probably used Go's cache), and the combination passed. On Linux, three simultaneous uncached runs under CPU load also passed. Load on the Windows host is a hypothesis, not a conclusion. Suggested fix: report the names of failing packages and tests, which are not sensitive.

### R1-F3 · P3 · On Linux, killing one internal runner orphans its service

`tools/local-preview/processes.mjs:50-53`, `tools/local-preview/preview.mjs:310-315`. `SIGKILL` on only the `processes.mjs runner` that owns PostgreSQL or Next makes the supervisor stop and delete the slot while that service keeps running. `status` then reports `stopped`. The Go runner case was clean. On Windows, killing the Next or Go runner left nothing (53 s and 34 s to finish). The PostgreSQL runner was not tried there. This needs an external kill of an internal helper, so normal use is unaffected. Suggested fix: send the service PID to the supervisor and verify its exit before removing the slot.

**Limitation, not a defect:** on Linux a descendant that starts its own session survives a timeout, because ownership is by process group. The real pnpm install did not do this.

## Windows results

### Occupied ports

A separate process served a fixed status, header and body. The response was hashed before, about every 20 ms during, and after each `start --port N`. Every attempt exited 1 with `port-in-use` and empty stdout. The holder stayed alive, no PostgreSQL files appeared and `status` returned `stopped`.

| Holder | Time | Polls during attempt | Mismatches |
| --- | --- | --- | --- |
| `127.0.0.1` | 301 ms | 10 | 0 |
| `0.0.0.0`, also polled by LAN address | 224 ms | 16 | 0 |
| `::1` | 1241 ms | 13 | 0 |
| `::` dual stack, also polled by IPv4 and LAN | 684 ms | 66 | 0 |
| `::` IPv6 only | 264 ms | 9 | 0 |
| Silent TCP on `0.0.0.0` | 293 ms | n/a | Open connection kept |
| Silent TCP on `::1` | 2664 ms | n/a | Open connection kept |
| Combination, `0.0.0.0` and LAN | 309 ms | 20 | 0 |

The check opens a short TCP connection to the holder. The README states that a simultaneous bind can still race it. That race was not tested.

### Lifecycle and isolation, head

| Check | Observed |
| --- | --- |
| Free requested port | Started. Panel 200 on both loopback families, 403 for another `Host`. The port could be rebound on all four addresses after `stop` |
| Automatic allocation with 500 wildcard listeners open | None of the seven preview ports collided. A separate 20,000 automatic binds also had no collision |
| Go control | `/shutdown`, `/mail` and `/proof` returned 404 without the key, with a wrong key and with a foreign `Origin`. Admin endpoints 404 without valid credentials. The preview stayed ready |
| Stop in dependency check, real pnpm install and Next build | `stop` 0, `start` 1 with `interrupted`, no descendant or slot left, private `TEMP` empty |
| Supervisor killed | All descendants gone in 0.2 s, slot kept |
| Stale slot with a sentinel | `start`, `status` and `stop` exit 1 with `ownership`, sentinel intact, manual recovery worked |
| Missing PostgreSQL or Go, synthetic `DATABASE_URL` | `dependency` or `configuration`, exit 1, no path, password or raw output |

Two probe runs were discarded and repeated. One process tracker matched PIDs reused by a parallel preview, and one 45 s limit expired while cleanup was still in progress. Both repeats left nothing behind.

## Suites

| Command | Windows head | Windows combination | Linux head | Linux combination |
| --- | --- | --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | 0 | 0 | 0 |
| `pnpm verify` | 0 | 0 | 0 | 0 |
| `pnpm --filter web test:training` | 59 passed | not run | 59 passed | 59 passed |
| Training contract, feed unit and media scope tests | not run | not run | 25 passed | 25 passed |
| Community unit and data binding | n/a | 20 passed | n/a | 20 passed |
| `node --test --test-concurrency=1` on `preview`, `startup-failure` and `lifecycle` | 17 passed | 17 passed | 13 passed, 4 skipped | 13 passed, 4 skipped |
| `browser.test.mjs` on a fresh preview | 2 passed | 2 passed | 2 passed | 2 passed |
| `preview.mjs go-check` | failed once, then passed twice (R1-F2) | passed | passed | passed |

The Linux skips are two Windows-only tests and two IPv6 tests. The browser suite uses real Go and disposable PostgreSQL: two members, five offline attempts, six applied receipts, identical replay, zero pending, empty B, logout and re-entry.

Additional Linux checks:

- The reviewer's Chrome walkthrough passed 21 of 21 on each tree. It covers a cold offline restart, a lost acknowledgement without duplicates, A and B in one profile, separate fixture origins, and normal and reduced motion. It exercises Atlas A01, S39, T01, H01, H02, C19 and C21. The PR changes none of those screens.
- Reusing one port and browser profile across two runs did not show or upload the earlier member's pending attempt.
- `stop` in five startup stages left no process or slot, and an independent process survived.
- A CRLF copy of the head started and passed the CLI and partial-failure tests. Only the known Go vector check failed.

## Not run

- macOS, physical phones, PWA installation and real identity providers.
- A simultaneous bind race for the same port, and polling through a LAN IPv6 address.
- CRLF on Windows at this head.
- On the Windows combination: the reviewer's own interruption, kill, stale-state and diagnostic probes. The author's lifecycle suite covered interruption and timeout there. The launcher files are identical in both trees.
- Combination with #54, #62 or any other open branch. The launcher needs its own retest once WEB4-INT is final, including `PUT` on `/media/*`, a third account and removal of the simulated cards.

## Rollback

This change is a report only. To undo the correction, stop any preview and revert `9e43d39`, which brings PREV-R0 back on Windows. To retire the launcher, also revert `3a3aa7f`. Both touch only `tools/local-preview/`. There is no migration or persistent service.

## Evidence

Reviewer scripts, Linux screenshots and sanitized logs are in the project folder `dev-preview-r1-retest/`, outside Git. The Windows logs were deleted with the disposable directory, so this report holds the Windows record.
