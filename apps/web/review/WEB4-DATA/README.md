# WEB4-DATA review

| Item                                     | Revision                                                                                                                                             |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base and BE4 wire source                 | `488cbe3bce7ba502245e564cc97547424740cbe2`                                                                                                           |
| Delivery plan                            | `2417d4924e40e92dea3452ad44a7c98caed15081`                                                                                                           |
| First published bindings                 | `4b663c38cbdc026b503162a1d5d65ffbe5dd4f50`                                                                                                           |
| Reviewed predecessor                     | `393905b37bbb5ab89ef47b567d10f23bb76dfd54`                                                                                                           |
| Correction packet and independent review | `4ed929e7f2f5d54e2ca0a4986a22959accef73e7` and `f3c38342adeb54b0de97ac4a781f94b50654f053`                                                            |
| Tested correction                        | `0b6fe3b3bfaa1190fa19389a62bbda86d17331bc`                                                                                                           |
| Review head                              | `git log -1 --format=%H -- apps/web/review/WEB4-DATA/README.md` on [feat/social-client](https://github.com/RenzoGT/cubecore/tree/feat/social-client) |
| Schema                                   | `be4-posts-1` with `be2-identity-1`. Complete SDL tree `077ec1dec4a2b79070bd6d7753968b12b47b0e21`                                                    |

Changed paths are [the social data module](../../features/social/data/), [isolated tests](../../tests/social/data/), [the generator](../../scripts/generate-social.mjs) and this review folder. The client becomes reachable when INT mounts it. The router, identity implementation, training, service worker, server, workspace configuration and locks are outside this delivery.

## Operations and consumers

Numbers are expanded field counts for the named standalone documents, including each root and repeated fragment uses. The largest document has 47 selections against the limit of 128.

| Consumer                | Root fields and selection counts                                                                                                                                                                            | Data                                                                                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A, feed and detail      | `postFeed` 47, `post` 43                                                                                                                                                                                    | FOLLOWING, DISCOVERY and SAVED, opaque cursors, author and relationship, evidence, lesson, media metadata and action state                                          |
| A, media and deletion   | `postMediaGrant` 3, `deletePost` 4                                                                                                                                                                          | One grant per purpose, and tombstone receipt                                                                                                                        |
| B, media                | `beginUpload` 12, `uploadStatus` 7, `abandonUpload` 7, `putUpload` (HTTP PUT)                                                                                                                               | Exact declared byte count and MIME type, capability, status, expiry and failure                                                                                     |
| B, compose              | `previewPost` 34, `createPost` 4, `previewPostEdit` 34, `editPost` 4, `post` 43                                                                                                                             | Effective audience, share decisions, immutable result, receipt and revision                                                                                         |
| C, profiles and follows | `profile({ handle, followersFirst?, followersAfter? }, signal?)` 22, `followRequests` 10, `updateProfile` 22, `requestFollow` 22, `decideFollow` 1, `unfollow` 22, `removeFollower` 1, `setMemberBlocked` 1 | Relationship, current access, nullable counts and settings, cursor pages for followers and requests. See the [typed signature](bindings.md#web4-c-follower-paging). |
| C, interactions         | `setPostReaction` 43, `setPostSaved` 43, `postComments` 14, `addPostComment` 10, `postReactions` 10                                                                                                         | Authoritative counts and viewer state, one reply level, author-only list of reaction identities                                                                     |

The [public entry](../../features/social/data/index.ts) provides the bindings and the client. `profile({ handle })` returns the default follower page of 20. Subsequent pages pass its cursor as `followersAfter`. The nullable follower connection continues to reflect the viewer's access. The schema at this base has no author-post query, following list, profile photo upload, inbox API, or notification feed.

## INT wiring

- Build Next with `CUBECORE_GO_ORIGIN=http://127.0.0.1:3002` (or the chosen loopback API port) and start the local browser app at `http://localhost:3000`. Set Go's `CUBECORE_API_PUBLIC_ORIGIN=http://localhost:3000` in the normal server, or `CUBECORE_API_LOCAL_ORIGIN=http://localhost:3000` in the local integration harness. Keep the browser hostname and port identical to the configured origin. The existing Next build rewrites `/auth/*` and `/graphql`.
- INT supplies an exact `uploadOrigin` of `http://localhost:3000` and proxies `PUT /media/upload` and `GET/HEAD /media/view` to the Go origin. Preserve the opaque query string, method, raw body, Content-Length, Content-Type and Range. Forward the 204, 206, Content-Range and no-store behavior. Exclude grant URLs and request query strings from logs, caching and redirects. The normal Go binary requires a configured media adapter. The local runbook enables the synthetic processor.
- Construct `createSocialClient({ getSession, uploadOrigin })` from the shell's verified online identity. `getSession` reads the live `{ viewerId, generation, signal }` or returns null. Abort the previous signal and remount on every session transition, including a new generation for the same member. The client checks the viewer under BE2's origin-wide lock, uses its existing renewal and retries only a definitive authentication rejection. Refresh affected projections on post, access and session invalidations using the agreed change messages. Clear playback, grants and stale projections immediately on access loss.
- Call `putUpload({ capability, file, onProgress }, signal)` with the original in-memory capability object returned by the same client and the original Blob. The direct transfer has a 120-second timeout and sends exactly the granted type and declared length. It reports `(0, total)` at start and `(total, total)` after HTTP 204. The browser fixture demonstrated these two byte counts. Intermediate wire progress remains open. Use an indeterminate upload state between callbacks and the separately authorized status query for server processing.
- Keep immutable submitted arguments and original operation IDs in the controller until a receipt resolves the intent. `SocialError.outcome === "unknown"` means a mutation or transfer may have taken effect. A caller cancellation preserves its AbortSignal reason and may leave an accepted write or transfer. Recheck upload status or replay the same recorded mutation intent when the operation supports replay. `GRANT_EXPIRED` on PUT requires checking authoritative status before obtaining a fresh grant. Playback requests a fresh grant for each purpose after expiry or invalidation. Preserve explicit nulls and render the server's evidence as returned.

## Review corrections

| Finding | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1      | The real Go and PostgreSQL journey pages 23 accepted followers in groups of 10, 10 and 3, then independently continues from the default 20-member page. It checks exact membership, excludes three pending requesters, rejects a cursor from another viewer and a cursor from `followRequests` with `BAD_USER_INPUT / INVALID_CURSOR`, and verifies null followers and count for a pending requester. The unit fixture covers omitted, provided and explicitly null page variables. |
| R2      | DATA returns the server's unchanged `expiresAt` and leaves enforcement to the authoritative media endpoint. The decoder still rejects malformed timestamps and the PUT still checks the issuing client, exact origin, type and length. Unit fixtures cover device offsets of −2, +2 and +16 minutes, invalid timestamp responses and server 404 on PUT. The real expired playback URL still returns 404.                                                                            |
| R4      | `SocialError.reason` retains `SELF_FOLLOW` and `INVALID_INPUT` from relationship operations. Both remain distinct from the top-level GraphQL `BAD_USER_INPUT` code.                                                                                                                                                                                                                                                                                                                 |

The server continues to enforce the original grant lifetime (60 seconds for media views and 15 minutes for uploads). Consumers can attempt a freshly authorized link regardless of the device clock and recover from the server rejecting an expired link by requesting fresh authorization if access still holds. A local wall-clock comparison can discard a fresh grant early or schedule refresh too late. INT needs to reconcile the feed's local-clock lease handling and the composer's separate preview-expiry check with authoritative time. R3 remains an INT performance measurement of the BE2 lock, `me` preflight and poster-grant fan-out.

## Observed evidence

| Acceptance                               | Environment                                              | Observed                                                                                                                                                                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SOCIAL-02, SOCIAL-03                     | Real Go, PostgreSQL 17.12, synthetic MP4 and BE3 fixture | Upload ownership, exact size, abandonment, READY gate, immutable timer projection, audience narrowing, unpublished preview, lost confirmation and concurrent replay with one receipt, changed-payload conflict, edit and deletion                        |
| SOCIAL-04                                | Same disposable database                                 | Replace and clear reaction, author-only identities, one comment reply level, viewer-private saves                                                                                                                                                        |
| SOCIAL-05, PROFILE-02–06                 | Same disposable database and real BE2 sessions           | Pending and approved follow, foreign approval denied, A/B separation, access loss across direct reads, comments, Following and Saved, block, fresh grant denial, old range grant inside its lifetime and 404 after expiry                                |
| Transport and generator                  | Node fixture tests                                       | HTTP 401 and GraphQL 200 authentication handling, one renewal, same serialized input, stale and cancelled requests, rate limits, ambiguous mutations, explicit nulls, safe integer milliseconds and origin rejection                                     |
| SOCIAL-01, TIMER and AUTH-08 regressions | Existing Chromium suites                                 | Private draft survives cold restart and stays scoped through A/B switching. The production Timer gate and worker passed. Fixture coverage included offline training, narrow and desktop viewports, accessibility settings, and delayed acknowledgements. |

The local journey uses Node to send real requests with separate cookie jars and the BE4 test server for synthetic identity and mail. The browser transfer fixture uses an independent loopback server. It checks the browser's actual Blob request headers and bytes. This task supplies transport evidence. Full social screens, physical devices, Safari, live providers and an integrated service-worker or media proxy remain for later verification.

## Reproduce

Use Node 24.13.0, pnpm 9.11.0, Go 1.27.5 and PostgreSQL 17.12. Generation uses GraphQL 16.11.0 and the browser fixture builds with workspace esbuild 0.25.12. Install Playwright 1.58.2 in a separate tools directory and use the installed Google Chrome channel. Observed browser runs used Chrome 159.0.8154.108 on Windows.

```sh
pnpm install --frozen-lockfile
node apps/web/scripts/generate-social.mjs
git diff --exit-code -- apps/web/features/social/data/generated/social.ts
node apps/web/scripts/generate-social.mjs
git diff --exit-code -- apps/web/features/social/data/generated/social.ts
node apps/web/scripts/generate-social.mjs --check
node --test apps/web/tests/social/data/unit.test.mjs
pnpm verify
pnpm --filter web test:training
```

Both generation passes produced Git blob `be4d52f5081d655cda066c29158c599a37f32ecf` and matched the indexed file with empty diffs. The unit suite independently expands the actual standalone documents.

```powershell
$browserTools = Join-Path ([IO.Path]::GetTempPath()) 'cubecore-web4-browser-tools'
New-Item -ItemType Directory -Force $browserTools | Out-Null
if (!(Test-Path "$browserTools/package.json")) {
  '{"private":true}' | Set-Content "$browserTools/package.json"
}
pnpm --dir $browserTools add --save-exact playwright@1.58.2
# Run after the successful production build in pnpm verify.
node apps/web/tests/social/data/browser.test.mjs $browserTools
node apps/web/tests/post-drafts/browser.test.mjs $browserTools
node apps/web/tests/training/browser.test.mjs $browserTools
```

The browser suites allocate separate loopback ports and profiles. For real local services, use the [BE4 runbook](../../../../services/api/docs/posts-local-integration.md). The following PowerShell commands use native PostgreSQL and bind three dynamically assigned loopback ports. Run from the checkout root, with pinned tool binaries on PATH. Use a database cluster dedicated to this run.

```powershell
function Get-LoopbackPort {
  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
  $listener.Start()
  try { $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}
$run = Join-Path ([IO.Path]::GetTempPath()) ("cubecore-web4-" + [guid]::NewGuid())
$pgPort, $apiPort, $controlPort = (1..3 | ForEach-Object { Get-LoopbackPort })
New-Item -ItemType Directory $run | Out-Null
initdb -D "$run/pg" -U cubecore_api -A trust --locale=C -E UTF8
pg_ctl -D "$run/pg" -l "$run/postgres.log" -o "-h 127.0.0.1 -p $pgPort" -w start
$env:CUBECORE_API_TEST_DATABASE_URL = "postgres://cubecore_api@127.0.0.1:${pgPort}/postgres?sslmode=disable"
$env:CUBECORE_API_REQUIRE_DB_TESTS = '1'
$env:CUBECORE_API_LOCAL_SERVER = "127.0.0.1:$apiPort"
$env:CUBECORE_API_LOCAL_CONTROL = "127.0.0.1:$controlPort"
$env:CUBECORE_API_LOCAL_ORIGIN = "http://localhost:$apiPort"
Push-Location services/api
go test -count=1 -timeout 0 -run '^TestLocalIntegrationServer$' -v ./internal/app
# Stop the loopback harness with Ctrl+C after the client journey.
Pop-Location
```

In a second terminal at the checkout root, use the selected numeric ports for the client journeys. Allow about 60 seconds for real playback expiry. The follower fixture uses native HTTP connections from `127.0.0.2` onward for synthetic sign-in mail, at most five actors per source. Use a fresh test database and a TCP stack that supports the IPv4 loopback range.

```powershell
node apps/web/tests/social/data/local.test.mjs "http://localhost:$apiPort" "http://127.0.0.1:$controlPort"
```

For server regressions run `go test -count=1 -run '^Test(Social|Profile|Training)' ./internal/app` from `services/api` with the same disposable database URL and `CUBECORE_API_REQUIRE_DB_TESTS=1`. Stop PostgreSQL with `pg_ctl -D "$run/pg" -m fast -w stop` after the suites. If the Windows server launcher cannot create a restricted token, run `postgres -D "$run/pg" -h 127.0.0.1 -p $pgPort` in a dedicated terminal and stop that process when done.

| Command                                                          | Exit   | Observation                                                                                                                                                                                          |
| ---------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile --offline`                       | 0      | Existing cache used, lockfile unchanged                                                                                                                                                              |
| Generation twice, two diffs, and `--check`                       | 0 each | Same blob across both passes                                                                                                                                                                         |
| `node --test apps/web/tests/social/data/unit.test.mjs`           | 0      | 14 tests                                                                                                                                                                                             |
| `pnpm verify`                                                    | 0      | Specs, harness, lint, types, API test and production build. Ran with access to the directories that esbuild traverses.                                                                               |
| `pnpm --filter web test:training`                                | 0      | 54 tests                                                                                                                                                                                             |
| `node apps/web/tests/social/data/local.test.mjs <api> <control>` | 0      | Two tests. All 24 operations and the new follower paging fixture, native PostgreSQL, real Go API, synthetic identity and media.                                                                      |
| Go social, profile and training regression group                 | 0      | Compiled the pinned package previously and reran its test binary from `services/api/internal/app` with `-test.count=1 '-test.run=^Test(Social\|Profile\|Training)'` against the disposable database. |
| Social browser fixture                                           | 0      | 1 test. Exact Content-Length and MIME type, no ambient cookies or referrer, redirected PUT refused before the second hop                                                                             |
| Draft browser regression                                         | 0      | 5 tests. Standalone browser harness                                                                                                                                                                  |
| Training browser regression                                      | 0      | 7 tests. Production gate and worker plus standalone training fixtures                                                                                                                                |

## Integration simulation

Used fetched `origin/main` at `e8b632c22632d3a301ac470be0c10bedadfaa82b`. The command `git merge-tree --write-tree origin/main 0b6fe3b` exited 0 with tree `9c9473282bd5fe58a51b06733aa7aa61cc3d2e6e`. In a detached worktree at `origin/main`, restore the task-owned paths from that tree with `git restore --source=<tree> --staged --worktree -- <paths>`. The scratch `git write-tree` matched the simulated tree. The task branch retained its accepted base and separate history.

| Command on simulated tree                                         | Exit | Observation                                                                     |
| ----------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile --offline`                        | 1    | The sandboxed scratch install could not read a required tarball from the store. |
| `pnpm install --frozen-lockfile --prefer-offline`                 | 0    | The rerun with access to the existing store installed the locked workspace.     |
| `node apps/web/scripts/generate-social.mjs --check`               | 0    | Combined checkout reproduces the corrected bindings.                            |
| `node --test apps/web/tests/social/data/unit.test.mjs`            | 0    | 14 tests                                                                        |
| `pnpm --filter web test:training`                                 | 0    | 59 tests including the additional motion-era training cases in main.            |
| `pnpm verify`                                                     | 0    | Combined production build passed.                                               |
| `node apps/web/tests/social/data/browser.test.mjs <browserTools>` | 0    | 1 Chromium transport test.                                                      |

The real Go and PostgreSQL journey and the draft and training browser suites were run on the correction branch. The simulation is a build and client compatibility check. Mounted WEB4 screens, physical devices, Firefox, Safari and live providers remain outside this evidence.

## Rollback

The coordinator can revert the WEB4-DATA commits through a review PR. If INT has already mounted the client, disable its entry points and abort the active session generation before reverting the binding. Preserve private drafts, pending writes, PostgreSQL data and the offline shell.
