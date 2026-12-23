# WEB4-INT · Social integration

Mounts the accepted WEB4 modules (DATA, feed, composer, community) behind verified identity and connects them to the Timer. Ready for independent review. This record does not declare G2 complete.

| Item                    | Value                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| Task                    | 01 WEB4-INT, packet at `d61eecf` (`planning/web4-refresh`, not merged)                             |
| Branch                  | `feat/social-integration`                                                                          |
| Base                    | `e7d0f128c81821e735d6e89002507c0cc2cd8503`, tree `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94`        |
| Application code tested | `93f63a1baa72dbe2260db938ff52bcad8b57f905`. Later commits change only tests and this folder        |
| Contracts               | be4-posts-1, be3-training-2, BE2 session contract, unchanged                                       |
| Accepted modules        | No change under `features/social/{data,feed,composer,community}`, `packages`, `services` or `docs` |

## What was built

- `app/(social)` mounts one persistent shell for `/feed`, `/feed/discovery`, `/saved`, `/requests`, `/drafts`, `/compose`, `/compose/draft/:id`, `/compose/attempt/:id`, `/post/:id`, `/post/:id/edit` and `/profile/:handle`.
- `features/social/integration` holds the account scope, typed adapters without casts, the change bus, the server clock, strict route parsing, localized shell copy and the slots between modules. There is no second sign-in, global viewer cache or sample data.
- On session loss, the scope emits the session event, aborts requests, closes the bus, disposes interactions and then the clock, all in the same call and before React receives new props.
- `next.config.js` proxies only `/media/upload` and `/media/view`, plus `/server-clock` to the API health check. Social routes send `private, no-store` and `no-referrer`. Without a BE2 session cookie they redirect to sign-in. Only a shared post is kept as the return destination.
- The Timer offers Share after a save, and still does after a penalty edit. It is hidden during inspection and solving, for a deleted attempt and offline. Nothing is added to the recording path.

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
node --experimental-strip-types $I/matrix.mjs $S "$out/matrix"
node --experimental-strip-types $I/ui.mjs $S "$tools" "$out/ui"
node --experimental-strip-types $I/r3-probe.mjs $S "$out/r3.json" 0 150
node --experimental-strip-types $I/followers-probe.mjs $S "$out/followers.json"
node --experimental-strip-types $I/skew-probe.mjs $S "$out/skew.json" 120000 -120000 0
```

`matrix.mjs` and the probes find Playwright from the working directory or `NODE_PATH`. Set `NODE_PATH="$tools/node_modules"` when it is not installed globally. BE2 limits sign-ins per source address for 15 minutes, so restart the Go server between long runs. It creates a new database each time. PowerShell sets the variables with `$env:NAME = 'value'`. The Windows path was not exercised here.

## Real services: acceptance matrix

Production Next build, BE4 local integration server and PostgreSQL 17.12, up to three accounts per scenario. Synthetic identity and the shipped `blue.mp4`. Raw result in [matrix.json](data/matrix.json): 10 of 10 passed with no page error.

| Scenario                       | Criteria           | Observed                                                                                                                                                                                                       |
| ------------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `social-01-cold-offline`       | SOCIAL-01          | Draft survives closing the tabs and an offline restart of the Timer. The follower sees no post                                                                                                                 |
| `lost-ack-publication`         | SOCIAL-02/03       | The committed response was dropped. Check publication reused the same key and left one post                                                                                                                    |
| `social-03-projections`        | SOCIAL-02/03       | Timer +2 with video, manual DNF alone and video alone. Unselected fields are absent and there is no WCA label. A second device received both attempts and deleted one. The published snapshot stayed           |
| `social-04-interactions`       | SOCIAL-04          | Reaction set and cleared, comment and one reply, private save refreshed in another tab and removed from Saved                                                                                                  |
| `social-05-follower-removal`   | SOCIAL-05, PROFILE | Acknowledgement delayed 2.5 s. The deep link, Saved, feed and new grants close for the removed follower. A third account never sees the post. The earlier grant returned 206 before its deadline and 404 after |
| `block-across-accounts`        | SOCIAL-05          | Delayed acknowledgement, and feed and profile close on the other side                                                                                                                                          |
| `delayed-edit`                 | SOCIAL-03          | Edit acknowledged after 3 s. Both accounts see revision 2                                                                                                                                                      |
| `deletion-and-stale-pages`     | SOCIAL-05          | A double click sent one delete. Comments, reactions and an old feed cursor return nothing after removal                                                                                                        |
| `account-switch-during-upload` | UI, PROFILE        | Upload held while another account signed in. The first tab closed the composer, the second account saw no draft and the first account recovered its own                                                        |
| `shared-link-sign-in`          | PROFILE-06         | The link returned after sign-in and access was decided for the new member. The session was supplied by the test, not through the provider screen                                                               |

A grant already issued keeps working until its deadline of at most 60 s. That is the accepted BE4 behavior.

### DATA review f3c3834

| Point                         | Result                                                                                                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R3, cold feed with 20 posters | 20 grants, 24 `me` calls, never more than one GraphQL request in flight. No added latency: 20th poster at 0.7 s. With 150 ms per request: 8.2 s, median lock wait 2.7 s, maximum 6.2 s. [Data](data/r3-serialization.json)                                      |
| Server-relative deadline      | With the device at +120 s, −120 s and 0: fresh grants opened, upload, preview and publication worked, and old grants returned 404. Buffered playback was cut between 0.9 s before and 0.1 s after the deadline, read every 250 ms. [Data](data/clock-skew.json) |
| Followers past 20             | 22 accepted members over two pages, two pending requesters never listed, 21 after a removal. [Data](data/followers-past-20.json)                                                                                                                                |
| Transfer progress             | The real client reports only 0 and the total. Intermediate percentages exist only in fixtures                                                                                                                                                                   |

**R3 trade-off, not changed.** Each call takes the cross-tab identity lock and confirms the account first. That guarantees a renewal cannot race and a response cannot reach another account, but it makes the feed wait on slow networks. Two options for the DATA owner: request posters in a batch, or reuse one identity check for reads issued in the same short window. Both need a review of account isolation.

## Fixtures and existing suites

| Command                                                                                                                   | Result                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `pnpm install --frozen-lockfile`                                                                                          | exit 0                          |
| `pnpm verify`                                                                                                             | exit 0                          |
| `pnpm --filter web test:training`                                                                                         | 59 passed                       |
| `node --test docs/harness/training-v1/contract.test.mjs`                                                                  | 4 passed                        |
| Unit: integration 8, DATA 14, feed 16, media scope 5, community 14, data binding 6, motion 10                             | all passed                      |
| Browser: feed 37, composer 18, community 54, post drafts 5, DATA 1, motion 23, Timer 7, BE2 2, WEB1 6, WEB2 11, WEB2-UI 9 | all passed                      |
| `tests/social/data/local.test.mjs`, real Go and expiring media, on base and on the branch                                 | 2 passed on each                |
| `tests/training/be3-local.test.mjs`, real Go, on base and on the branch                                                   | **fails on both**, see findings |

Module, WEB2-UI and motion browser suites ran at `26c6789`. The later code changes touch only `next.config.js` and `integration.css`, which those harnesses do not load. `verify`, training, Timer browser, BE2, WEB1 and WEB2 ran again at `93f63a1`. The late-conflict regression is part of the training suites.

Three defects were found and fixed here: a signed-out visitor received the social shell instead of the redirect (caught by the unmodified WEB1 test), the comment field covered the bottom navigation, and the follow button overflowed the post header at 320 px with 200% text.

## Interface

[ui.json](data/ui.json): 12 routes, PT-BR and English, light and dark, 320, 390 and 430 px, landscape, desktop, and 200% text at 320 and 390 px. 384 checks found no overflow, clipped control, covered navigation or axe violation. Keyboard order, the skip link and visible focus passed. Double tap likes once and never unlikes. Twelve quick navigation switches and eight tab switches settled on the last choice in normal and reduced motion, with no animation left running. Clips: [normal](rapid-navigation-no-preference.webm), [reduced](rapid-navigation-reduce.webm).

| Sheet                                                                                                                                          | Content                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [publish-flow](screens/publish-flow.webp)                                                                                                      | Timer, private draft, preview, author, second account          |
| [routes A](screens/routes-a-pt-BR-light.webp) · [dark](screens/routes-a-pt-BR-dark.webp) · [English](screens/routes-a-en-light.webp)           | Following, For you, post, own profile, other profile, requests |
| [routes B](screens/routes-b-pt-BR-light.webp) · [dark](screens/routes-b-pt-BR-dark.webp) · [English](screens/routes-b-en-light.webp)           | Saved, drafts, composer, edit, Timer, unavailable post         |
| [text 200%](screens/text-200.webp) · [landscape](screens/landscape.webp) · [desktop](screens/desktop.webp)                                     | Main routes                                                    |
| [publication](screens/publication-states.webp) · [access](screens/access-removal.webp) · [offline and switch](screens/offline-and-switch.webp) | States from the acceptance matrix                              |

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

## Findings for the owners

| Owner      | Finding                                                                                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DATA       | R3 serialization and coarse upload progress, above                                                                                                                                                                                                          |
| Training   | `be3-local.test.mjs:355` waits for "Sync complete" while a conflict is still kept. Reproduced on the exact base. The likely cause is the WEB-MOTION rule that a kept conflict is reported as such, so the expectation looks stale. The test was not changed |
| Composer   | The heading shows a focus ring on opening. Rows in Drafts are centered instead of aligned left. The Drafts screen has no back control                                                                                                                       |
| WEB-MOTION | The feed's sliding pages and expandable video own their own markup, so the shared primitives for those two were not connected                                                                                                                               |
| WEB1       | Its test fixes `/login` as the exact redirect for `/profile/:handle`. For that reason a signed-out profile link does not return to the profile                                                                                                              |

## Settings entry for PR #54

PR #54 (`fd40b29`) merges without text conflicts. Its `SettingsPanel` takes `locale`, `theme` and `onChange` and keeps state in `usePreferences`. After it is accepted, place the panel on the member's own profile and pass the same `usePreferences` result to `SocialApp`, which now receives the locale from the server layout. Changing the language must not change the scope key, so open drafts stay mounted. No duplicate settings control was added here.

## Not tested

- Physical phones, Safari, Firefox and screen readers. Touch, sizes and reduced motion were emulated in Chromium.
- Live identity providers, object storage and real network conditions. Latency was emulated.
- Opening Drafts offline: social routes have no offline shell. Only the Timer opens offline, and drafts return after reconnecting.

Versions: Node 24.24.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12 (`postgres:17-alpine`), Playwright 1.63.0 with Chromium 159.0.8154.112, esbuild 0.25.12, axe-core 4.11.1, Linux x64.

## Rollback

Close the entry points first: remove `share` and the Home link from `training-app.tsx`, then the `app/(social)` pages. The catch-all route sends those addresses to sign-in again. Do not delete IndexedDB: drafts and pending publications live there and the Timer uses the same database. Published posts are not affected.
