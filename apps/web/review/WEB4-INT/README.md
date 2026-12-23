# WEB4-INT · Social integration

Mounts the accepted WEB4 modules (DATA, feed, composer, community) behind verified identity and connects them to the Timer. R1 answers the review at `e8cccbc`. R2 fixes the connection reset that the coordinator found on Windows. Both need an independent retest. This record does not declare G2 complete.

| Item                    | Value                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task                    | 01 WEB4-INT, packet at `d61eecf` (`planning/web4-refresh`, not merged)                                                                                                          |
| Branch                  | `feat/social-integration`                                                                                                                                                       |
| Base                    | `e7d0f128c81821e735d6e89002507c0cc2cd8503`, tree `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94`                                                                                     |
| Reviewed head           | `133fc9e5e56a710d264c7c78db4ebc041fa15235`, [review](https://github.com/RenzoGT/cubecore/blob/e8cccbc116687114d69934173ff16259fb59dd26/docs/harness/reviews/web4-int-review.md) |
| Application code tested | `ff6986f8726da2d04a726c5ac68b902ae71670ad`. Later commits change only this folder                                                                                               |
| Contracts               | be4-posts-1, be3-training-2, BE2 session contract, unchanged                                                                                                                    |
| Accepted modules        | No change under `features/social/{data,feed,composer,community}`, `packages`, `services` or `docs`                                                                              |

## R2 · Reset after a refused upload

On Windows the coordinator saw `media-proxy.test.mjs` fail 12/13 at `3ba56a5`: `GET /media/upload` ended in `read ECONNRESET` after about 5.9 s.

**Cause: the production route.** When the API answered or failed before reading a whole upload, the route stopped reading too. The rest of the body stayed on the browser's connection, which Next had already offered for reuse. A trace of the server showed the socket paused with 64 KB buffered and the request never completed. The next request on that connection was never parsed and was reset when the keep-alive time ended, at 6 s. The rejected GET was only the next in line, and it never reached the API.

| Question                           | Answer                                                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Method test alone                  | Passes on `3ba56a5`. The route answers 405 on a fresh connection                                                                                                                   |
| Same test after the 32 MiB refusal | Depends on reuse. Node reuses a connection only when the client had already sent the whole body, and that depends on the platform's socket buffers. This is why Linux passed 13/13 |
| One connection pinned, on Linux    | Fails on `3ba56a5` for 413, for a dropped connection and for a closed API: two resets and one reply delayed by 6 s                                                                 |
| Test transport                     | Not the cause. The shared agent exposed the defect and is still used                                                                                                               |

**Fix.** `api-proxy.ts` reads and discards the rest of the body after an early answer or a failure. The status, `no-store` and the silent diagnostics do not change.

**Tests.** Three regressions pin one connection per agent, send 1 and 32 MiB, and require the next request on it to answer 405 in under 3 s with nothing forwarded. The method test now asserts the exact status of eight rejections, each on a fresh connection and on the shared one, instead of "300 or above". The connection regressions are what detects this defect. The method test alone does not, because the shared connection may already be closed when it runs. A reset fails any of them. There are no retries or skipped tests.

| Run at `ff6986f`                                                                     | Platform                         | Result                                                                    |
| ------------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------- |
| `media-proxy.test.mjs`, three complete runs                                          | Linux x64                        | 16 of 16, three times, 7.0 s each                                         |
| The same file against the route of `3ba56a5`                                         | Linux x64                        | 13 of 16. The three new regressions fail                                  |
| `pnpm check:specs`, `pnpm test:harness`, `pnpm verify`                               | Linux x64                        | exit 0                                                                    |
| `matrix.mjs`, real Go and PostgreSQL, SOCIAL-01 included                             | Linux x64                        | 13 of 13                                                                  |
| `skew-probe.mjs`, media through the proxy                                            | Linux x64                        | Grants, Range 206 and expiry 404 at all three offsets                     |
| `media-proxy.test.mjs`, three complete runs                                          | Windows 10 (19045), Node 24.13.0 | 16 of 16, three times, 8.2 s each, none skipped                           |
| Integration units, `check:specs`, `test:harness`, `verify` without cache             | same                             | 9 of 9, exit 0                                                            |
| Suite of `3ba56a5` at `3ba56a5`: complete, method test alone, after the large upload | same                             | 12 of 13, passes, fails. Both failures are `read ECONNRESET` after 5.85 s |
| New suite against the route of `3ba56a5`                                             | same                             | 13 of 16. The three new regressions reset after 6.0 to 6.2 s              |

Limits: the discard ends with the upload or with Node's own five minute limit for receiving a request. Next reads request bodies without back pressure, so a slow API can leave up to one upload in memory. Windows ran on one machine with the synthetic API, without the acceptance matrix. No browser was used to provoke the refusal; the connection behavior was measured with Node's HTTP client.

Rollback: revert `ff6986f`. Uploads that succeed do not change. A refused upload can again delay or reset the next request on its connection.

## R1 · Review findings

| Finding                                     | Result                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1, media capability in proxy diagnostics   | **Fixed.** Reproduced on `133fc9e` with synthetic sentinels: on both routes, a refused, dropped or malformed upstream reply printed the complete URL to stderr. Route handlers now replace those two rewrites. A failure logs `media proxy upload 502 ECONNREFUSED` and nothing else, and answers an empty 502 with `no-store` |
| P1, offline Timer cannot open Share         | **Fixed.** Share opens a private draft inside the cached Timer. See SOCIAL-01 below                                                                                                                                                                                                                                            |
| P2, profile link loses its destination      | **Fixed.** Canonical profiles and posts return after sign-in. Ten other destinations are refused                                                                                                                                                                                                                               |
| P2, `/server-clock` without `Cache-Control` | **Fixed.** `no-store` on success and failure. The `Date` is taken from the API on every request and an aged reply is refused                                                                                                                                                                                                   |
| P3, Drafts has no Back                      | **Fixed.** Labelled button, reachable by keyboard. On a direct entry it leads to Home, or to the Timer when offline                                                                                                                                                                                                            |
| P2, DATA serialization and progress         | Not changed. See [Pending by owner](#pending-by-owner)                                                                                                                                                                                                                                                                         |

[media-proxy.json](data/media-proxy.json) lists the same tests before and after. The capability also stays out of `next dev` request logs. Limits kept as in the rewrite: 30 s without traffic on the connection ends the exchange. Only the needed headers cross, and cookies never do. A 32 MiB upload was compared byte for byte.

### SOCIAL-01

`social-01-offline-draft` starts with the Timer enrolled, a cold offline start and no earlier draft:

1. Solve and save. The scenario fails when Share is missing. It fails that way on `133fc9e`.
2. Share, write a caption and close. The solve stays in the Timer.
3. Close every tab and start again offline. The draft opens from Drafts and from its own address.
4. Reconnect with the draft open. It stays open and private, no preview, upload or publication request is sent, and the follower sees nothing.
5. Another member on the same device sees no draft online or offline, and the direct addresses of the draft and of the attempt show nothing.
6. The author syncs, reviews and publishes explicitly. The second account sees exactly one post.

`social-01-access-changes` covers a page that was already open when the connection dropped. Grant expiry (device clock moved eight days) and sign-out in another offline tab both close the open draft and keep it closed after a cold start.

![Offline solve, private draft, cold start, reconnection, follower and closed access](screens/social-01.webp)

The service worker answers only `/training`, so the views live in its fragment: `#attempt/:id`, `#draft/:id`, `#edit/:id` and `#drafts`. They hold no server client and cannot publish. After a reconnection, Continue opens the same draft at `/compose/draft/:id`. Offline, Drafts replaces the Home link in the Timer toolbar. A video chosen offline is not stored, as in the accepted composer, and has to be chosen again. The offline shell grew from 284 KB to 338 KB of script and from 34 KB to 41 KB of styles, before compression.

## What was built

- `app/(social)` mounts one persistent shell for `/feed`, `/feed/discovery`, `/saved`, `/requests`, `/drafts`, `/compose`, `/compose/draft/:id`, `/compose/attempt/:id`, `/post/:id`, `/post/:id/edit` and `/profile/:handle`.
- `features/social/integration` holds the account scope, typed adapters without casts, the change bus, the server clock, strict route parsing, localized shell copy and the slots between modules. There is no second sign-in, global viewer cache or sample data.
- On session loss, the scope emits the session event, aborts requests, closes the bus, disposes interactions and then the clock, all in the same call and before React receives new props.
- `/media/upload`, `/media/view` and `/server-clock` are route handlers that call the API origin fixed at build time. No other media path is served. Social routes send `private, no-store` and `no-referrer`. Without a BE2 session cookie they redirect to sign-in. Only a canonical post or profile is kept as the return destination.
- The Timer offers Share after a save, and still does after a penalty edit. It is hidden during inspection and solving and for a deleted attempt. Offline it opens a local draft. Nothing is added to the recording path.

## Try it on a loopback machine

Requires Docker, Go 1.27.5, Node 24 and pnpm 9.11.0. Everything is synthetic and disposable. In `services/api`:

```sh
docker compose -p cubecore-int -f compose.yaml up -d
export CUBECORE_API_TEST_DATABASE_URL='postgres://cubecore_api:cubecore_api@127.0.0.1:5433/postgres?sslmode=disable'
export CUBECORE_API_REQUIRE_DB_TESTS=1
export CUBECORE_API_LOCAL_SERVER=127.0.0.1:3002
export CUBECORE_API_LOCAL_CONTROL=127.0.0.1:3012
export CUBECORE_API_LOCAL_ORIGIN=http://localhost:3000
go test -count=1 -timeout 0 -run '^TestLocalIntegrationServer$' -v ./internal/app
```

In a second terminal, from the repository root:

```sh
pnpm install --frozen-lockfile
NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2 pnpm --filter web build
pnpm --filter web exec next start --hostname localhost --port 3000
```

In a third terminal, `$tools` is an empty directory outside the repository:

```sh
npm install --prefix "$tools" --no-package-lock esbuild@0.25.12 axe-core@4.11.1 playwright@1.63.0 pg@8.16.3
I=apps/web/tests/social/integration
S="http://localhost:3000/ http://127.0.0.1:3002/ http://127.0.0.1:3012/"
node $I/walkthrough.mjs http://localhost:3000/ http://127.0.0.1:3012/ "$out" pt-BR "$tools"
# With the Go server stopped: its port is used by a synthetic peer.
node --test $I/media-proxy.test.mjs
node --experimental-strip-types $I/matrix.mjs $S "$out/matrix"
node --experimental-strip-types $I/ui.mjs $S "$tools" "$out/ui"
node --experimental-strip-types $I/r3-probe.mjs $S "$out/r3.json" 0 150
node --experimental-strip-types $I/followers-probe.mjs $S "$out/followers.json"
node --experimental-strip-types $I/skew-probe.mjs $S "$out/skew.json" 120000 -120000 0
```

`matrix.mjs` and the probes find Playwright from the working directory or `NODE_PATH`. Set `NODE_PATH="$tools/node_modules"` when it is not installed globally. BE2 limits sign-ins per source address for 15 minutes, so restart the Go server between long runs. It creates a new database each time. PowerShell sets the variables with `$env:NAME = 'value'`. The Windows path was not exercised here.

## Real services: acceptance matrix

Production Next build, BE4 local integration server and PostgreSQL 17.12, up to three accounts per scenario. Synthetic identity and the shipped `blue.mp4`. Raw result in [matrix.json](data/matrix.json): 13 of 13 passed with no page error.

| Scenario                       | Criteria           | Observed                                                                                                                                                                                                                                                       |
| ------------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `social-01-offline-draft`      | SOCIAL-01, 02      | See [SOCIAL-01](#social-01)                                                                                                                                                                                                                                    |
| `social-01-access-changes`     | SOCIAL-01          | See [SOCIAL-01](#social-01)                                                                                                                                                                                                                                    |
| `lost-ack-publication`         | SOCIAL-02/03       | The committed response was dropped. Check publication reused the same key and left one post                                                                                                                                                                    |
| `social-03-projections`        | SOCIAL-02/03       | Timer +2 with video, manual DNF alone and video alone. Unselected fields are absent and there is no WCA label. A second device received both attempts and deleted one. The published snapshot stayed                                                           |
| `social-04-interactions`       | SOCIAL-04          | Reaction set and cleared, comment and one reply, private save refreshed in another tab and removed from Saved                                                                                                                                                  |
| `social-05-follower-removal`   | SOCIAL-05, PROFILE | Acknowledgement delayed 2.5 s. The deep link, Saved, feed and new grants close for the removed follower. A third account never sees the post. The earlier grant returned 206 before its deadline and 404 after                                                 |
| `block-across-accounts`        | SOCIAL-05          | Delayed acknowledgement, and feed and profile close on the other side                                                                                                                                                                                          |
| `delayed-edit`                 | SOCIAL-03          | Edit acknowledged after 3 s. Both accounts see revision 2                                                                                                                                                                                                      |
| `deletion-and-stale-pages`     | SOCIAL-05          | A double click sent one delete. Comments, reactions and an old feed cursor return nothing after removal                                                                                                                                                        |
| `account-switch-during-upload` | UI, PROFILE        | Upload held while another account signed in. The first tab closed the composer, the second account saw no draft and the first account recovered its own                                                                                                        |
| `shared-link-sign-in`          | PROFILE-06         | Access to a shared and a restricted post is decided for the new member                                                                                                                                                                                         |
| `sign-in-destinations`         | PROFILE-06         | The production sign-in component with a synthetic provider and the real API. A profile and a post return after another member signs in. External, protocol-relative, encoded, script and non-canonical destinations end at the Timer or never leave the origin |
| `drafts-back`                  | UI                 | Back by keyboard on direct entry, after navigation and offline                                                                                                                                                                                                 |

A grant already issued keeps working until its deadline of at most 60 s. That is the accepted BE4 behavior.

### DATA review f3c3834

| Point                         | Result                                                                                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R3, cold feed with 20 posters | 20 grants, 24 `me` calls, never more than one GraphQL request in flight. No added latency: 20th poster at 0.7 s. With 150 ms per request: 8.1 s, median lock wait 2.7 s, maximum 6.1 s. [Data](data/r3-serialization.json)                              |
| Server-relative deadline      | With the device at +120 s, −120 s and 0: fresh grants opened, upload, preview and publication worked, and old grants returned 404. Buffered playback was cut between 0.4 and 0.7 s before the deadline, read every 250 ms. [Data](data/clock-skew.json) |
| Followers past 20             | 22 accepted members over two pages, two pending requesters never listed, 21 after a removal. [Data](data/followers-past-20.json)                                                                                                                        |
| Transfer progress             | The real client reports only 0 and the total. Intermediate percentages exist only in fixtures                                                                                                                                                           |

**R3 trade-off, not changed.** Each call takes the cross-tab identity lock and confirms the account first. That guarantees a renewal cannot race and a response cannot reach another account, but it makes the feed wait on slow networks. Two options for the DATA owner: request posters in a batch, or reuse one identity check for reads issued in the same short window. Both need a review of account isolation.

## Fixtures and existing suites

| Command                                                                                                                   | Result                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `pnpm install --frozen-lockfile`                                                                                          | exit 0                          |
| `pnpm verify`                                                                                                             | exit 0                          |
| `pnpm --filter web test:training`                                                                                         | 59 passed                       |
| `node --test docs/harness/training-v1/contract.test.mjs`                                                                  | 4 passed                        |
| Unit: integration 9, media proxy 16, DATA 14, feed 16, media scope 5, community 14, data binding 6, motion 10             | all passed                      |
| Browser: feed 37, composer 18, community 54, post drafts 5, DATA 1, motion 23, Timer 7, BE2 2, WEB1 6, WEB2 11, WEB2-UI 9 | all passed                      |
| `tests/social/data/local.test.mjs`, real Go and expiring media, on base and on the branch                                 | 2 passed on each                |
| `tests/training/be3-local.test.mjs`, real Go, on base and on the branch                                                   | **fails on both**, see findings |

At `ff6986f`, `verify`, media proxy, the acceptance matrix and the clock probe ran again. That commit changes only the media route and its test, so the suites below were not repeated. `verify`, training, media proxy, integration, Timer browser, BE2, motion, WEB1 and WEB2 ran at `c7153a6`. Feed, composer, community, post drafts, DATA browser and WEB2-UI ran at `6479037`. The commit between them moves markup in `training-app.tsx`, which those harnesses do not load. The probes and both live tests also ran at `6479037`. The interface matrix ran at `c7153a6`. Unit suites ran at `c7153a6`. BE2 needs a build with the default contract, which is what `pnpm verify` leaves behind.

WEB1 now expects `/login?returnTo=/profile/lu` for that one route. This is the deliberate change for PROFILE-06; every other expectation is the same.

Three defects were found and fixed here: a signed-out visitor received the social shell instead of the redirect (caught by the unmodified WEB1 test), the comment field covered the bottom navigation, and the follow button overflowed the post header at 320 px with 200% text.

## Interface

[ui.json](data/ui.json): 12 routes and four offline screens, PT-BR and English, light and dark, 320, 390 and 430 px, landscape, desktop, and 200% text at 320 and 390 px. 512 checks found no overflow, clipped control, covered navigation or axe violation. Keyboard order, the skip link and visible focus passed. Double tap likes once and never unlikes. Twelve quick navigation switches and eight tab switches settled on the last choice in normal and reduced motion, with no animation left running. Clips: [normal](rapid-navigation-no-preference.webm), [reduced](rapid-navigation-reduce.webm).

| Sheet                                                                                                                                                        | Content                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| [publish-flow](screens/publish-flow.webp)                                                                                                                    | Timer, private draft, preview, author, second account          |
| [routes A](screens/routes-a-pt-BR-light.webp) · [dark](screens/routes-a-pt-BR-dark.webp) · [English](screens/routes-a-en-light.webp)                         | Following, For you, post, own profile, other profile, requests |
| [routes B](screens/routes-b-pt-BR-light.webp) · [dark](screens/routes-b-pt-BR-dark.webp) · [English](screens/routes-b-en-light.webp)                         | Saved, drafts, composer, edit, Timer, unavailable post         |
| [offline](screens/offline-pt-BR-light.webp) · [dark](screens/offline-pt-BR-dark.webp) · [English](screens/offline-en-light.webp)                             | Timer, draft, drafts, after reconnection                       |
| [text 200%](screens/text-200.webp) · [landscape](screens/landscape.webp) · [desktop](screens/desktop.webp)                                                   | Main routes                                                    |
| [publication](screens/publication-states.webp) · [access](screens/access-removal.webp) · [account switch and return](screens/account-switch-and-return.webp) | States from the acceptance matrix                              |

Safe areas use `env(safe-area-inset-*)` in the shell and modules. They were not seen on a notched device.

### Atlas mapping

| Path                                                       | Atlas                             |
| ---------------------------------------------------------- | --------------------------------- |
| Timer, result and Share                                    | T01, T16 → C11                    |
| Composer, preview, unconfirmed, changed preview, drafts    | C01, C13, C15, C16, C19           |
| Following, For you, post, edit, delete, Saved, unavailable | H01, H02, H15, H22, H23, H25, H26 |
| Loading and refresh                                        | N02, H03, H04, H06                |
| Own profile, other profile, requests, followers, removal   | P01, P06, P09, P10, P12           |
| Session ended, offline, unavailable page                   | N04, N05, N08                     |

Differences from the Atlas, recorded and not invented around:

- Navigation shows Home, Timer and Profile. Explore and Learn have no accepted route yet.
- Notifications are absent and the inbox icon is inactive.
- Reactions are Like, Love, Fire and Clap, from the contract. H14 shows five others.
- Profile posts, solves, WCA results and training statistics say that they are not available.
- Video stays at 32 MiB. The 500 MB target is not implemented.
- The feed tab does not change the address when switched by hand.
- Timer to composer is a page load, because the Timer has its own offline shell. The shared card has no transition across it.

## Pending by owner

None of these branches or contracts was changed.

### DATA

- **Serialization (R3).** Every call takes the cross-tab identity lock and confirms the account first, so the feed never has more than one GraphQL request in flight. Twenty posters take 8.1 s with 150 ms per request. See the trade-off above.
- **Upload progress.** The client reports only 0 and the total.

### PR #54, settings

At `14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164`, not retested independently. A throwaway merge has no text conflict; the merged result was not built or tested here. Two things block it on social screens, as its own record says:

- No social route mounts `SettingsPanel`. A pending choice is stored only when `/training` opens.
- The social layout passes only `locale`. It must pass locale and theme, and a language change must not change the scope key or open drafts remount.

### PR #58, local preview

At `9e43d394e80a921080e939d149536783d495cfeb`. Its gateway (`tools/local-preview/preview.mjs:254`) admits GET, HEAD and POST. `PUT /media/upload` never reaches this application, so a video cannot be sent in that preview. The launcher needs its own retest with this branch.

### be3-local, training

`tests/training/be3-local.test.mjs:355` waits for "Sync complete" while a conflict is still kept. It fails at the same line on the base and on this code. The likely cause is the WEB-MOTION rule that reports a kept conflict as such, so the expectation looks stale. The test was not changed. The Windows cookie loss that the reviewer saw at line 271 was not reproduced on Linux.

### Other modules

- **Composer.** The heading shows a focus ring on opening. Rows in Drafts are centered instead of aligned left.
- **WEB-MOTION.** The feed's sliding pages and expandable video own their markup, so the shared primitives for those two were not connected.

## Not tested

- Physical phones, Safari, Firefox and screen readers. Touch, sizes and reduced motion were emulated in Chromium.
- Live identity providers, object storage and real network conditions. Latency was emulated.
- Social routes other than drafts offline. They have no offline shell.
- The deployed sign-in page with a real provider. It has none yet, so the return was tested with a synthetic one.
- The acceptance and interface matrices on Windows. Only the suites in [R2](#r2--reset-after-a-refused-upload) ran there.

Versions: Node 24.24.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12 (`postgres:17-alpine`), Playwright 1.63.0 with Chromium 159.0.8154.112, esbuild 0.25.12, axe-core 4.11.1, Linux x64.

## Rollback

Reverting the R1 commits restores the reviewed head, including the URL in proxy diagnostics. Drafts made offline stay in the same store and open at `/drafts`. To remove the integration, close the entry points first: remove `share` and the Home link from `training-app.tsx`, then the `app/(social)` pages. The catch-all route sends those addresses to sign-in again. Do not delete IndexedDB: drafts and pending publications live there and the Timer uses the same database. Published posts are not affected.
