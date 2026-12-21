# WEB4-A · Feed, post detail, playback and saved

Task: WEB4-A from `docs/harness/prompts/web4-a.md` (plan at 2417d49).
Branch `feat/social-feed`, base `488cbe3bce7ba502245e564cc97547424740cbe2`.
Head: the commit that adds this file. Run `git log -1 feat/social-feed` and compare it with the head reported in the handoff.

Status: delivered for independent review. Nothing is merged, deployed or bound to a real transport.

## Changed paths

Only the exclusive paths. No root, lockfile, dependency, route, global style, auth, training, service worker, `packages/ui`, Go or harness board edits.

- `apps/web/features/social/feed/` holds production modules, imported only through `index.ts`:
  - `types.ts` holds the narrow be4-posts-1 shapes A reads, plus `FeedClient`, `Destination`, `Change`, `ChangeSource` and `Connectivity`.
  - `errors.ts` maps failures and fails closed. Unknown codes become `UNKNOWN`.
  - `feed-list.ts` is the list store. It handles generations, dedupe by ID, overlap, late responses, stale cursor restart, failure scopes and the end of the list.
  - `media.ts` holds POSTER/PLAYBACK leases, the single `playback` coordinator and the muted-by-default `sound` session preference.
  - `video-player.tsx` is the reusable player.
  - `post-card.tsx` gives one card anatomy for text, video alone, time card and Solve.
  - `sheets.tsx` holds the result details, share and delete-confirmation sheets.
  - `list-view.tsx` and `feed-screen.tsx` build the Following / For you screen.
  - `post-detail.tsx` and `saved-screen.tsx` are the detail and saved screens.
  - `resources.ts` holds the shared lease/list wiring, change handling and resume detection.
  - `copy.ts`, `format.ts` and `links.ts` hold PT-BR/EN copy, time formats and safe links.
  - `motion.tsx` is the motion seam with static fallbacks.
  - `feed.css` holds the scoped `sf-` styles, which the components import the way `training-app.tsx` does.
- `apps/web/tests/social/feed/` holds the unit suite and the browser suite. It also has the fixture client and data, a loopback harness (`server.mjs`, `harness.tsx`, `harness.css`) and the evidence `capture.mjs`.
- `apps/web/review/WEB4-A/` holds this README, `keyboard-proof.json` and `captures/`.

## Integration map (for INT)

Every screen takes the shared props `viewerId`, `locale` (`"pt-BR" | "en"`), `client`, `onNavigate(destination)` and `onInvalidate(change)`, as in `interfaces.md`.

| Export                                                     | Extra props                                                                                                                                                                               | Notes                                                                                              |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `FeedScreen`                                               | `renderActions(post)`, `renderFollow(author, state)`, `changes?`, `initialFeed?`, `onFeedChange?`, `motion?`, `connectivity?`, `postLink?`, `pageSize?`, `recheckAfterHiddenMs?` (15 000) | One screen with two centered tabs. Each tab keeps its own list, scroll, cursor and recovery state. |
| `PostDetail`                                               | `postId`, `onBack`, `receiptRevision?`, `renderActions`, `renderComments(postId)`, `renderFollow`, `changes?`, `motion?`                                                                  | Opens by receipt ID. It refetches while `revision < receiptRevision` (250/750/1500 ms).            |
| `SavedScreen`                                              | `onBack`, `renderActions`, `renderFollow`, `changes?`                                                                                                                                     | SAVED list in server order. It rechecks on every resume.                                           |
| `PostCard`, `VideoPlayer`, `createMediaLeases`, `playback` |                                                                                                                                                                                           | These are exposed for reuse, for example by B's preview or C.                                      |
| `receiptDestination(receipt)`                              |                                                                                                                                                                                           | Returns `{ kind: "post", postId }`, or null when deleted.                                          |

- The client subset A calls is `postFeed`, `post`, `postMediaGrant` and `deletePost`. Each takes one args object and an optional `AbortSignal`, the DATA shape. A never constructs a transport.
- `changes` is an inbound `{ subscribe(listener) }` of `Change`. A post change reloads that post and drops its grants. An access change stops playback, drops every grant and reloads the active list. A session change does the same and resets sound to muted. A also calls `onInvalidate` itself after a confirmed deletion.
- Stale cursors: A restarts when a `SocialError` has code `INVALID_INPUT` and `reason` `INVALID_CURSOR` (or `INVALID_PAGE`). **DATA must pass the server's `reason` through on `SocialError`.** `interfaces.md` lists only `code` and `retryAfterSeconds`. Without `reason`, a stale cursor shows the retryable page error instead of auto-restarting.
- Media grant URLs must be same-origin or `https:` and carry no credentials. Anything else fails closed. The `<img>`/`<video>` tags point straight at the grant URL, and `next/image` is deliberately not used because it would proxy and cache a private grant.
- `postLink(postId)` defaults to `/posts/<id>`. INT should pass the real route builder. Share links are origin + path only, with no query, hash or token.
- Edits call `onNavigate({ kind: "edit", postId })`, which routes to B. Create calls `onNavigate({ kind: "composer" })`. The timer CTA calls `{ kind: "timer" }`. Profiles call `{ kind: "profile", handle }`.
- Motion seam (`motion` prop, type `FeedMotion`): `PageLoading`, `PaginationLoading`, `Refreshable`, `TabPages`, `FullscreenVideo` and `MediaGestures`. The defaults are static (a cube icon with `role=status`, no animation). Nothing from the blocked WEB-MOTION branch is imported or copied.
- The inbox button is rendered `aria-disabled` and reads "Mensagens chegam em breve" until messaging exists.

## Acceptance criteria and observed results

The browser suite (22 tests) renders the production components with the fixture client. Unit tests: 15.

| Criterion                                                                                                                                                                 | Evidence                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| One card anatomy for text, video alone, time card and Solve. Only provided fields. Dots for times. DNF and +2. Trustworthy source labels. No synthetic WCA, PB or reasons | browser "one card anatomy…", unit "time formats", "summaries" and `captures/compare/*`                                    |
| Following and For you are centered, with separate scroll, pagination and recovery                                                                                         | browser "Following and For you keep separate…" and layout test (tab center ≤ 2 px)                                        |
| Server order, overlap dedupe, late pages, stale cursor restart, end of list                                                                                               | browser pagination, late-page and stale-cursor tests, unit `mergePage` / `FeedList`                                       |
| Loading, refresh, empty, offline, retry, rate limit                                                                                                                       | browser "loading, empty, offline, retry and rate limit states" and `04/05/06` captures                                    |
| Own posts are not assumed into Following                                                                                                                                  | The Following list renders only server nodes. Ada's own post appears only where DISCOVERY returns it (`delete-confirm-*`) |
| Detail by receipt, unavailable is neutral, recheck on access change, owner removal, Back and tab resume                                                                   | browser "detail opens by receipt…" and "feed rechecks… after resume"                                                      |
| C slots injected, edit to B, owner delete with explicit confirmation                                                                                                      | browser "result details sheet, owner-only edit and confirmed deletion" and "slots and the motion seam are injected"       |
| Private share link with no token                                                                                                                                          | browser "share copies a same-origin link without tokens" and unit "share links"                                           |
| No post data in metadata, storage, caches or console                                                                                                                      | browser "no post data in metadata, storage, caches or console"                                                            |
| Separate on-demand POSTER/PLAYBACK grants, one active muted player, manual play, accessible controls                                                                      | browser "video grants are on demand and separate…"                                                                        |
| Stop offscreen, on navigation, logout, expiry or revocation                                                                                                               | browser "post change, access change, session end, navigation and hidden tab stop playback"                                |
| Renewal without loops, failed byte ranges, slow grants for recycled cards, unavailable content, two simultaneous cards                                                    | browser byte-range, expiry and recycled-card tests                                                                        |
| Keyboard, focus and touch                                                                                                                                                 | browser keyboard and focus-handoff tests, `keyboard-proof.json`, keyboard clips                                           |
| PT-BR/EN, light/dark, 320/390/430, landscape, desktop, 200% text, reduced motion, axe                                                                                     | browser layout and axe/reduced-motion tests, `captures/states/*`                                                          |

One defect was found while recording the keyboard proof and fixed with a regression test: starting playback with Enter dropped focus to `<body>`. Focus now moves to the pause control.

## Run the evidence

Pins: Node 24.22.3, pnpm 9.11.0, and Chrome for Testing 158.0.8127.88 (Playwright `channel: "chrome"`). The external test tools live in an isolated directory, outside the workspace and lockfile:

```sh
npm install --prefix /tmp/feed-tools --no-package-lock --no-audit --no-fund \
  esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
pnpm install --frozen-lockfile                                  # exit 0
pnpm verify                                                     # exit 0
pnpm --filter web test:training                                 # exit 0, 54 pass
node --test apps/web/tests/social/feed/unit.test.mjs            # exit 0, 15 pass
pnpm --filter web build                                         # exit 0 (before browser suites)
node apps/web/tests/social/feed/browser.test.mjs /tmp/feed-tools   # exit 0, 22 pass (3 consecutive runs)
node apps/web/tests/social/feed/capture.mjs /tmp/feed-tools /tmp/web4a-evidence   # exit 0
```

Regression suites from earlier lanes were run after the build, each with exit 0: post-drafts browser 5 pass, training browser 7 pass and training BE2 browser 2 pass. `pnpm verify` printed one blocked Vercel telemetry connection, which is harmless.

The harness binds `127.0.0.1` on port 0, so it always takes a dynamic port. It rejects foreign `Host` headers with 421 and serves CSP and `no-store`. esbuild bundles the harness in React production mode. The media server serves the existing `tests/web2/art/solve.webp`/`solve.webm` with byte ranges, expiry, revocation and injected range failures.

## What is observed, fixture or missing

- **Observed UI:** real production components rendered in headless Chrome for Testing on Linux. The stills, clips and keyboard transcript come from that run.
- **Fixtures:** all data is synthetic (Ada as viewer, plus Lu, Rafa, Mio and Bia) and the client is in-memory (`fixture-client.ts`). The reactions, comments, save and follow controls are labelled WEB4-C fixtures. Media is the existing synthetic test clip.
- **Real local services:** none. There was no Go/PostgreSQL run and no real DATA client, by design ("No actual post transport").
- **Missing devices and engines:** no physical phone, no Safari/WebKit, no Firefox, no real notch. Safe areas are covered by CSS `env(safe-area-inset-*)` and were not observed on hardware.
- **Skipped:** none of the listed suites were skipped. Native fullscreen was not exercised in headless mode. The button is present and keyboard-reachable.

## Captures

- `captures/compare/<state>-<theme>.png`: the design PNG (left) next to WEB4-A (right) at 390 px for 01, 02, 03, 04, 05, 06, 07, 08, 10, 11 and 21, in light and dark.
- `captures/states/`: 320, 430, landscape 844×390, desktop 1280×800, 200% text, EN feed and detail (+2), the time-card detail, delete confirmation and end of list.
- `keyboard-proof.json`: each key press with the focused role, name and outline style. The sheet titles take programmatic focus (`tabindex=-1`) and are intentionally drawn without a ring.
- Full-resolution stills (2x) and the clips `flow-light`, `flow-dark`, `keyboard-light` and `keyboard-dark-reduced-motion` (WebM and GIF) are in the project files bundle `web4-a/`. Regenerate them with `capture.mjs`.

## Layout notes: safe areas, overflow and focus

- The header, cards and sheets pad with `env(safe-area-inset-*)`. Sheets are bottom sheets on phones and become centered dialogs at ≥ 37.5 rem.
- There is no horizontal overflow at 320–1280 px or at 200% root text. Video uses the media aspect ratio, clamped to 3:4–16:9 with `max-block-size: 72vh` (landscape keeps the controls visible). Captions clamp with "mais/menos".
- Every A-owned hit area is at least 44 px. Focus rings come from tokens. Sheets return focus to their opener. The tab list supports arrow keys and Home/End. The post menu supports arrow keys, Home/End, Escape and Tab. Reduced motion swaps the sheet slide for a fade. A forced-colors rule keeps the controls visible.

## Known gaps and decisions for review

- Saved uses the same cards, not the design's poster grid. The grid would need poster grants for every tile.
- Hashtags, PB, WCA, suggestions and "why you see this" strings are absent because the schema has none. The design's "Recorde pessoal" chip is intentionally not drawn.
- The share button follows C's slot in the footer, because A owns sharing and C owns the other actions.
- Double-tap and pull-to-refresh need the motion seam (`MediaGestures`, `Refreshable`). By default there is only an explicit refresh button.
- The test clip only becomes seekable once fully downloaded, so expiry is proven for requests that start after expiry, not mid-stream.
- The feed refreshes on resume only after 15 s hidden. Detail and Saved recheck on every resume.
- An access change clears and reloads the active list, which resets its scroll to the top.

## Remaining dependencies

- DATA: a `SocialError.reason` pass-through (see above) and the session-bound client subset.
- C: real `renderActions`, `renderComments` and `renderFollow`.
- B: the `edit` and `composer` destinations, and publish receipts through `receiptDestination`.
- MOTION (blocked): implementations for the `FeedMotion` seam.
- INT: routes (`/`, `/posts/[id]`, saved), the `changes` source, `postLink` and the production CSP for same-origin `/media/*`.

## Rollback

Everything is additive and unreferenced by existing routes. Revert the WEB4-A commits on `feat/social-feed`, or delete the three exclusive directories. No data, schema or configuration needs undoing.
