# WEB4-C · Profile and community

Task: WEB4-C from `docs/harness/prompts/web4-c.md` (planning revision f4cc54a, read with `git show`).
Branch `feat/social-community`, base `488cbe3bce7ba502245e564cc97547424740cbe2` (accepted BE4 baseline, before motion integration).
Head: the commit that adds this file. Run `git log -1 origin/feat/social-community` and compare it with the head reported in the handoff.

Status: delivered for independent review. Nothing is merged, deployed or bound to a real transport. No planning, sibling, motion or main branch was merged. The pending revisions b3323ae (A) and 393905b (DATA) were read with `git show` only. Nothing was imported or copied from them.

## Changed paths

Only the exclusive paths. No root, lockfile, dependency, route, global style, auth, training, service worker, `packages/ui`, Go or harness board edits, and no existing WEB2 code changed.

- `apps/web/features/social/community/` holds the production modules. INT imports only `index.ts`.
  - `types.ts` holds the narrow wire shapes C reads (field names and nullability from `profiles.graphql` and `posts.graphql`), `CommunityClient` (13 methods with the DATA names and the `(args, signal?)` shape), `ProfileFollowers`, `Destination`, `Change` and `ChangeSource`.
  - `errors.ts` maps failures to `unavailable`, `uncertain`, `rateLimited`, `staleCursor`, `invalid`, `session`, `conflict` and `failed`. Unknown codes fail closed.
  - `interactions.ts` is the shared action store (`createInteractions`) behind the action row, media double-tap and follow buttons.
  - `pages.ts` merges pages in server order, dedupes by ID and knows when a list is complete.
  - `post-actions.tsx`, `reaction-list.tsx`, `follow-button.tsx`, `comment-thread.tsx`, `profile-screen.tsx`, `follow-requests.tsx`, `member-row.tsx` and `dialog.tsx` are the components.
  - `copy.ts`, `format.ts` and `hooks.ts` hold PT-BR/EN copy, relative times and the store hooks.
  - `community.css` holds the scoped `cm-` styles. The components import it the way `training-app.tsx` imports its CSS.
- `apps/web/tests/social/community/` holds the unit suite, the browser suite, the typed fixture server and client, the loopback harness (`server.mjs`, `harness.tsx`, `harness.css`) and the evidence `capture.mjs`. Nothing here is reachable from an app route.
- `apps/web/review/WEB4-C/` holds this README and `captures/`.

## Integration map (for INT)

Shared vocabulary from `docs/harness/web4/interfaces.md`: `viewerId`, `locale` (`"pt-BR" | "en"`), `client`, `onNavigate(destination)`, `onInvalidate(change)` and an inbound `changes` (`{ subscribe(listener) }` of `Change`).

### One interaction store per session

```ts
const interactions = createInteractions({ viewerId, client, onInvalidate });
const stop = changes.subscribe(interactions.handleChange);
// On sign-out, viewer change or remount: stop(); interactions.dispose();
```

Create it once per session generation and share it between A's cards, the detail screen and the profile. It keeps one request in flight per post and channel (reaction, save) and per member (follow). It replays an unconfirmed operation with the same `operationId` before any newer intent. A session failure or a `session` change clears it.

### A's feed slots (b3323ae)

| A slot                                    | C binding                                                                                                                                                                                                         | Notes                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renderActions(post)`                     | `<PostActions post={post} interactions={interactions} locale={locale} onNavigate={onNavigate} />`                                                                                                                 | Renders inside `.sf-actions-slot`. `post` must carry `id`, `author`, `reactionCount`, `commentCount`, `viewerReaction` and `viewerSaved`, which A's `FeedPost` already has. The store adopts A's projection only while nothing is pending on that post. `onComment` is optional and defaults to `onNavigate({ kind: "post", postId })`. |
| `renderFollow(author, authorFollowState)` | `<FollowButton member={author} state={authorFollowState} interactions={interactions} locale={locale} onProfile={…} />`                                                                                            | Renders nothing for the viewer. NONE follows (or requests for a private profile), PENDING cancels the request, ACCEPTED asks for confirmation before unfollowing.                                                                                                                                                                       |
| `renderComments(postId)`                  | `<CommentThread postId={postId} postAuthorId={post.author.id} viewerId={viewerId} viewerHandle={handle} locale={locale} client={client} onNavigate={onNavigate} onInvalidate={onInvalidate} changes={changes} />` | `postAuthorId` marks the author's comments. The thread owns its composer. Its sticky position needs a native scroll container.                                                                                                                                                                                                          |
| `onMediaDoubleTap(post)`                  | `interactions.doubleTap(post)`                                                                                                                                                                                    | Same logic as the heart: it likes once and never removes or replaces an existing reaction. It returns `"sent"`, `"queued"`, `"kept"`, `"limited"` or `"unavailable"`, so A can decide on its burst. A keeps its gesture handler. C adds none to the media.                                                                              |

Layout notes for A: the share button sits after `.sf-actions-slot`, so save is not the far-right control as in design screen 07. At 200% text on 320 px, A's header keeps `.sf-author-end` on the name's line and the follow button squeezes the name. The harness lets the header wrap (`flex-wrap: wrap`, name `flex: 1 1 8rem`), which A may adopt.

### Screens

| Export           | Props beyond the shared ones                                                       | Notes                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ProfileScreen`  | `handle`, `interactions`, `profileFollowers?`, `onBack?`, `createId?`, `pageSize?` | Client subset `profile`, `updateProfile`, `removeFollower`, `setMemberBlocked`. Owner rows navigate to `{ kind: "requests" }` and `{ kind: "feed", feedKind: "SAVED" }` (A's Saved). |
| `FollowRequests` | `onBack?`, `now?`, `pageSize?`                                                     | Client subset `followRequests`, `decideFollow`.                                                                                                                                      |
| `ReactionList`   | `postId`, `isAuthor`, `pageSize?`                                                  | Client subset `postReactions`. `PostActions` opens it for the author. A non-author never sends the request.                                                                          |

Invalidations C emits: `{ kind: "post", postId }` after a confirmed comment, or when a post turns out unavailable; `{ kind: "access", memberId }` after a follow, unfollow, request decision, follower removal, block or privacy change; `{ kind: "session" }` when the server reports a session failure. They carry IDs only, never text, handles or capabilities, so they are safe for cross-tab relay.

Invalidations C consumes: `session` clears everything. `access` for the viewer or the open profile reloads that profile or thread. `post` for the open thread reloads it.

### Client methods and DATA (393905b)

`CommunityClient` uses DATA's method names, its one args object plus optional `AbortSignal`, and its selections (`ProfileFields`, `PostCommentFields`, `PostFields`, the follow request and reaction nodes). Optional arguments (`first`, `after`, `parentId`, `reaction`) match DATA's generated variables. No profile operation receives an `operationId`. Only `setPostReaction`, `setPostSaved`, `addPostComment` and `setMemberBlocked` do, each with a stable ID per intent. C never constructs a transport.

Errors: C reads `code`, `outcome` (`"unknown"` keeps the intent and offers a replay), `reason` (`INVALID_CURSOR` or `INVALID_PAGE` restart a list; `DISPLAY_NAME_INVALID` marks the field) and `retryAfterSeconds`. A paged `BAD_USER_INPUT` without a reason (another viewer's cursor) also restarts.

### Missing binding: follower pagination

The schema has `Profile.followers(first, after)`, but DATA's `Profile($handle)` query only selects the default first page. Its page size is a server default.

- C takes a narrow injected capability, `profileFollowers({ handle, first?, after? }, signal?) => Promise<MemberConnection | null>`. The tests bind it to the typed fixture.
- Without it, C shows the first page and says it is only the first page ("Mostrando os primeiros N. A lista completa ainda não está disponível aqui."). It never says "end of list" unless `hasNextPage` is false. There is no dead "load more" control.
- **DATA and INT:** add a query such as `ProfileFollowers($handle: String!, $first: Int, $after: String) { profile(handle: $handle) { followers(first: $first, after: $after) { nodes { ...MemberSummaryFields } pageInfo { ...PageInfoFields } } } }`, expose it on the client and pass it as `profileFollowers`. A `null` profile or `null` followers ends the list with the restricted note.

### Motion

WEB-MOTION is not in this base, so C uses CSS only, with the shared tokens: picker rise, count change, dialog sheet and press feedback. With `prefers-reduced-motion` they become fades with no travel or scale. INT can map the approved motion components (reaction burst, counters, bookmark, profile open) on top of `data-reaction`, `data-pending` and `data-state` on `.cm-actions` and `.cm-follow-button`. C adds no animation system.

## Criteria

"Browser" means the browser suite on the loopback harness with production components and the typed fixture server. "Unit" means `unit.test.mjs`. Server enforcement belongs to BE4. These tests prove the client responsibilities only.

| Criterion  | Client responsibility shown                                                                                                                                              | Evidence                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| PROFILE-01 | Server only (handle claims). C opens profiles by handle and treats missing and suspended accounts as the same neutral "Perfil indisponível".                             | Browser "open by handle…", still 16                                                                            |
| PROFILE-02 | No follow button on one's own profile. One pending request. The button shows "Solicitado" and cancels it.                                                                | Browser "PROFILE-02/03…", still 10                                                                             |
| PROFILE-03 | A third member (B) deciding C's request to A is rejected as `NOT_FOUND`. C still sees the locked profile.                                                                | Browser "PROFILE-02/03…"                                                                                       |
| PROFILE-04 | B is approved and sees A's post, A removes B only after confirmation, and B's card then turns unavailable.                                                               | Browser "PROFILE-04…", "saves are private…", still 13, clip `follow-approve-remove`                            |
| PROFILE-05 | Privacy and statistics controls appear only to the owner. Others get the locked state and nullable counts. Pending grants nothing.                                       | Browser "PROFILE-05…", stills 09, 15                                                                           |
| PROFILE-06 | A viewer change remounts every screen and rechecks access. No data of the previous member stays.                                                                         | Browser "PROFILE-06…", "access loss and session change…"                                                       |
| SOCIAL-04  | One reversible reaction from the four kinds, server counts, author-only actor list, one reply level (a reply to a reply targets its root), private and reversible saves. | Browser tests 1–12, unit suite, stills 01–05, clips `reactions-touch-and-keyboard`, `comment-replay-and-reply` |
| SOCIAL-05  | B saves A's post, A removes B, and B's stale card can no longer act: the post invalidates and leaves B's view. The author never sees B's save.                           | Browser "saves are private… a revoked post drops its save"                                                     |

Also covered in the browser suite: rapid repeated taps, lost acknowledgements, failures, rate limiting with a countdown, out-of-order responses, comment replay without duplicates, stale cursors, block confirmation with a stable operation ID and unblock, follow request paging with accept, decline and withdrawn requests, the followers capability versus the first page, and no content, cookies or capabilities in console, storage or invalidation messages.

## Commands

Environment: Node 24.22.3, pnpm 9.11.0, Chrome for Testing 158.0.8127.88 (Playwright `channel: "chrome"`). External test tools stay outside the repository, at exact pins:

```sh
npm install --prefix /tmp/community-tools --no-package-lock --no-audit --no-fund \
  esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
```

| Command                                                                       | Exit | Result                                                      |
| ----------------------------------------------------------------------------- | ---- | ----------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                              | 0    |                                                             |
| `pnpm verify`                                                                 | 0    | specs, harness, lint, types, API tests and production build |
| `pnpm --filter web test:training`                                             | 0    | 54/54                                                       |
| `node --test apps/web/tests/social/community/unit.test.mjs`                   | 0    | 13/13                                                       |
| `node apps/web/tests/social/community/browser.test.mjs /tmp/community-tools`  | 0    | 25/25, three consecutive runs                               |
| `node apps/web/tests/web2-ui.test.mjs /tmp/community-tools`                   | 0    | 8 pass, 1 skipped (capture needs an output folder)          |
| `node apps/web/tests/post-drafts/browser.test.mjs /tmp/community-tools`       | 0    | 5/5                                                         |
| `node apps/web/tests/social/community/capture.mjs /tmp/community-tools <out>` | 0    | evidence below                                              |

The harness bundles the production components with esbuild (production React) and serves them on `127.0.0.1` at a dynamic port. It accepts only GET and HEAD, checks the Host header and sends a strict CSP with `no-store`. `pnpm verify` runs the Next production build before the browser suites.

## Evidence

All accounts and content are synthetic: Ada (A, private owner), Bia (B, public member), Caio (C, unauthorized third member), Lu, 25 followers and 23 requesters. All data is local. Captures come from `capture.mjs` as PNG and are stored as WebP (Pillow 13.0.0, `quality=90`).

- `captures/states/` has 17 states in light and dark at 390×844 (DSF 2): action row (01), reaction picker (02), author's reaction list (03), comments with a reply (04), an unconfirmed comment (05), a rate-limited action (06), own profile (07), public profile (08), private profile (09), pending request (10), followers first page (11), follow requests (12), remove follower (13), block (14), edit profile (15), unavailable profile (16) and unfollow (17). `en-*` repeats 01, 02, 04, 07 and 12 in English.
- `captures/layouts/` has 320×640, 430×932, landscape 844×390 and desktop 1280×800 for 01, 04, 07 and 12, plus `text-200-*` at 320 px with 200% text.
- `captures/clips/` has four recordings: reactions by tap, long press with slide and keyboard; a comment whose acknowledgement is lost, then replayed without a duplicate, then a reply; follow request, approval and removal; and a block whose acknowledgement is lost, replayed, then undone.

### What is observed and what is not

- **Observed UI:** Chrome for Testing, headless, on the loopback harness. Touch is CDP touch emulation (long press, slide, native scroll and tap). The keyboard paths are real key events.
- **Fixtures:** the typed fixture server enforces follow state, privacy, blocks, author-only reactions, one reply level, idempotent operation IDs and viewer-bound cursors. It is not the Go service.
- **Real local services:** none. No run against the Go API or PostgreSQL for C. INT should repeat the flows against BE4 once DATA's transport is bound.
- **Missing devices:** no physical phone, no iOS Safari and no screen reader run. Long press on iOS (`-webkit-touch-callout`, text selection) and VoiceOver announcements of the live status are untested.
- **Skipped:** nothing in the suites is skipped. Axe runs with `region` and `page-has-heading-one` disabled for the slot harness only. The profile and requests screens assert exactly one `h1` themselves.

### Layout, safe areas and focus

- Every interactive target is at least 44×44 px, asserted in every layout of the matrix. The action row keeps a fixed slot per control, and the count has a minimum width, so reaction and count changes never move the row.
- Screens pad with `env(safe-area-inset-*)`. Dialogs are bottom sheets under 600 px, with bottom padding of at least `env(safe-area-inset-bottom)`, and centered above.
- No horizontal overflow at 320 px, including 200% text, which the suite asserts. Long names and comments wrap with `overflow-wrap: anywhere`. At 200% text, member actions and counts drop to a second line.
- Dialogs use native `<dialog>` with `showModal`. Focus moves to the title, Escape and the backdrop close unless busy, and focus returns to the opener, also when the opener re-renders. The reaction picker is keyboard-operable (arrows, Home, End, Escape, Tab) and returns focus to the heart. A visually hidden "Mais reações" button appears on focus as the keyboard alternative to long press. After a request decision, focus goes to the screen title.

## Remaining dependencies

- DATA: the `ProfileFollowers` query and `profileFollowers` binding (above).
- INT: bind the DATA client, create the interaction store per session, map A's slots as above, relay `Change` across tabs, route `requests`, `profile`, `post` and `feed: SAVED`, and map the approved motion components.
- A: optional header wrap at large text sizes. Save sits before A's share button.
- BE4: real enforcement of everything the fixture enforces, checked by INT on local integration.
- Unsupported, and reported in the UI: profile posts tab, WCA results and claims, profile search and messages. C never infers profile posts from a partial feed.

## Rollback

Delete the three exclusive directories, or revert the WEB4-C commit on `feat/social-community`. Nothing else references them until INT binds them.
