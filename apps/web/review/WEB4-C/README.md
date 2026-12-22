# WEB4-C · Profile and community

Task: WEB4-C from `docs/harness/prompts/web4-c.md` (planning revision f4cc54a, read with `git show`).
Branch `feat/social-community`, base `488cbe3bce7ba502245e564cc97547424740cbe2` (accepted BE4 baseline, before motion integration).
Head: the commit that adds this file. Run `git log -1 origin/feat/social-community` and compare it with the head reported in the handoff.

Status: correction round 3 (WEB4-C-R3) delivered for independent retest on draft PR #46. Nothing is merged, deployed or bound to a real transport. No planning, sibling, motion or main branch was merged into this branch. The pending revisions b3323ae (A) and 393905b (DATA) were read with `git show` only, and the accepted DATA binding was exercised only in a disposable merge with main (below). Nothing was imported or copied from them.

## WEB4-C-R3 · The session event retires the mounted screen

Packet `docs/harness/prompts/web4-c-fix-r3.md` (planning revision dd2efb3), retest `docs/harness/reviews/web4-c-retest-r2.md` (e616eb9), both read with `git show`. The branch resumed at `14f2fd2e116f9391e391750b37b440210e9f49a2`, which had no newer commits, and gained normal commits only. The retest approved C1 and the original unblock case. This round fixes the remaining C2 P1.

- **Cause.** On `{ kind: "session" }` the mounted profile cancelled its reads and showed "Perfil indisponível", but its mutation lifetime and `AbortController` lived on until the host changed a prop or unmounted it. A held edit, removal or block that answered in between still counted as live. An access change in that window could also start a read for the ended session.
- **One teardown.** `retire()` ends a lifetime synchronously: it bumps the lifetime and read generations, aborts the mutation scope and both reads, and drops the intents, the queued recheck and the known target. Effect cleanup and the session event share it, and repeating it is harmless.
- **The screen stays closed.** The session event calls `endSession()`, which records the ended viewer and session, retires the lifetime and clears dialogs, their errors, the menu, followers and the status announcement (it can name a removed follower). While that pair is current, access changes, repeated session events, retries, and a new handle or locale start nothing, and no live scope is created. A different `viewerId` or `session` resumes normally with a fresh scope. A remount does too.
- **Late answers.** Success, error and `finally` paths check the lifetime before any effect, and a mutation started after the event but before React renders is not sent.
- **Server-reported ends.** `UNAUTHENTICATED` or `SESSION_CHANGED` on a read, a follower page or a mutation takes the same path. An edit used to keep the profile open with an error in its dialog, and an access change could reopen the others.
- **Limit.** Aborting is local. A write the server already committed stays committed, and the next authorized read shows it.

Before and after, the 17 round 3 browser regressions ran against `14f2fd2` (with this round's test folder copied in) and against this correction. The fixture commits each write, ignores the abort and delivers the answer after the session event, on the same mounted screen with unchanged props. "Callbacks" and "reads" count what happened after the release. Every run sent one write.

| Held answer, then late result    | `14f2fd2`: signal aborted, callbacks / reads, screen               | This correction                 |
| -------------------------------- | ------------------------------------------------------------------ | ------------------------------- |
| Edit profile, success            | No, 1 / 0, 20 follower rows and names restored                     | Yes, 0 / 0, unavailable, 0 rows |
| Edit profile, unknown outcome    | No, 0 / 0, unavailable                                             | Yes, 0 / 0, unavailable, 0 rows |
| Edit profile, `NOT_FOUND`        | No, 0 / 0, unavailable                                             | Yes, 0 / 0, unavailable, 0 rows |
| Remove follower, success         | No, 1 / 1, 20 follower rows and names restored                     | Yes, 0 / 0, unavailable, 0 rows |
| Remove follower, unknown outcome | No, 0 / 0, unavailable                                             | Yes, 0 / 0, unavailable, 0 rows |
| Remove follower, `NOT_FOUND`     | No, 1 / 1, 20 follower rows and names restored                     | Yes, 0 / 0, unavailable, 0 rows |
| Block, success                   | No, 1 / 0, block confirmation replaced the unavailable screen      | Yes, 0 / 0, unavailable, 0 rows |
| Block, unknown outcome           | No, 0 / 0, unavailable                                             | Yes, 0 / 0, unavailable, 0 rows |
| Block, `NOT_FOUND`               | No, 1 / 1, unavailable (the obsolete read met the committed block) | Yes, 0 / 0, unavailable, 0 rows |
| Unblock, each of the three       | No, 0 / 0, unavailable                                             | Yes, 0 / 0, unavailable, 0 rows |

Each of those 12 tests also compares markup, accessibility tree and focus before and after the release, and records every node and text change in between, so a restricted projection shown for a single frame fails it.

| Other round 3 regression                                                            | `14f2fd2`                                                           | This correction |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------- |
| Repeated session and access events before a remount, then a new `session` resumes   | Fail: 1 callback and 2 reads for the ended session, content is back | Pass            |
| A removal held across the event is silent in the next session, which can edit       | Pass (kept as a regression)                                         | Pass            |
| The same mounted screen under another account never receives the old answer         | Pass (kept as a regression)                                         | Pass            |
| Held initial read, queued recheck and announcement end with the session             | Fail: an access change after the event left the unavailable screen  | Pass            |
| A server-reported session end closes the screen for edit, remove, block and unblock | Fail: after the rejected edit the unavailable screen never came     | Pass            |

**Not changed, for the coordinator.** `FollowRequests` and `CommentThread` already fence and clear on a session event, but an access change that arrives after it and before their remount starts one more list read (measured: 1 read each). Their held writes were not part of the finding or of this packet. INT remounts both per session.

## WEB4-C-FIX-R2 · Reads before the target is known, screen-bound mutations

Packet `docs/harness/prompts/web4-c-fix-r2.md` (planning revision 8852823), retest `docs/harness/reviews/web4-c-retest.md` (6fd0225), both read with `git show`. The branch resumed at `c642d110c87cf08f1a7eeab776d224ae43007b70`, which had no newer commits, and gained normal commits only.

- **C1 (P1), reads before the target ID is known.** The access listener used to match only the viewer or the profile already on screen, so a change naming A while A's first read was still loading was ignored and the stale authorized answer rendered. Now the screen remembers the profile ID behind the current handle once a read reports it. Until then, an access change that arrives while a read is in flight is treated as relevant: synchronously it bumps the read generation, aborts the profile and follower reads, keeps the loading state (or withdraws a known projection to its neutral fields) and queues one recheck in a microtask. Decisions read refs, not render state, so changes that arrive before React renders still see the latest view. A burst of changes produces one read, and once the target is known, changes for unrelated members read nothing. A stale answer, even from a transport that ignores cancellation, fails the generation check and never reaches the DOM or the accessibility tree. Access messages still carry only `{ kind, memberId }`.
- **C2 (P2), mutations bound to their screen.** Each lifetime of the screen (one viewer, session and handle) owns an `AbortController`. `setMemberBlocked` (block and unblock), `removeFollower` and `updateProfile` receive its signal. Cleanup on unmount, viewer change, session rotation or navigation aborts it, bumps the lifetime and retires the block and unblock intents and any queued recheck. Completion and error paths check the lifetime, the signal and, for unblock, the current intent before any observable effect, so a late success or failure from the outgoing screen emits no invalidation, triggers no read, moves no focus and sets no state, even when the client ignores the abort. Within an active lifetime nothing changed: one unblock in flight, the same ID and arguments on an explicit retry after an unknown outcome, and fresh IDs for new intents.

Before and after, the six round 2 browser regressions ran against `c642d11` (with this round's test folder copied in) and against this correction:

| Regression (`node --test-name-pattern '^R2' …browser.test.mjs <tools>`)           | `c642d11`                                                                                                               | This correction |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------- |
| R2 C1 access change during the initial read, stale success released, fresh denial | Fail: no fresh read started (the test timed out waiting for one). The retest saw the stale projection render on release | Pass            |
| R2 C1 rapid invalidations, failed fresh read, retry recovers                      | Fail: the independent retest measured three reads in total, two expected (an earlier "five reads" here was wrong)       | Pass            |
| R2 C1 same-member session rotation during the initial read                        | Pass (kept as a regression)                                                                                             | Pass            |
| R2 C2 committed unblock answered after an account-switch remount                  | Fail: one extra access invalidation from the outgoing screen                                                            | Pass            |
| R2 C2 late success or failure after unmount, navigation or rotation               | Fail: unmount then late success emitted an invalidation                                                                 | Pass            |
| R2 C2 distinct unblock intents get fresh IDs                                      | Pass (kept as a regression)                                                                                             | Pass            |

Transport evidence: in the merge with main, `data-binding.test.mjs` also runs the real DATA client against a held `SetMemberBlocked` acknowledgement whose fetch ignores the signal. With C's scoped signal aborted, the call rejects with `AbortError` and the result is never delivered. After a session rotation it rejects with `SESSION_CHANGED`. Each case wrote once. The browser suite uses the fixture client, which records whether a signal was passed and fired.

## WEB4-C-FIX · Access withdrawal and unblock replay

Packet `docs/harness/prompts/web4-c-fix.md` (planning revision 58e7f9c), review `docs/harness/reviews/web4-c.md` (eb1c43d), both read with `git show`. The branch resumed at `263c3021cc63bb7fb145003993c8f65e65ac8445` and gained normal commits only.

- **C1 (P1), withdraw before revalidating.** `ProfileScreen` now has a `checking` state. When an access change names the viewer or the open profile, or a follower continuation comes back null or unavailable, the screen keeps only the neutral discovery fields of the last authorized projection (avatar initials, display name and handle) with a "Verificando seu acesso…" status. Counts, follow state, privacy and "follows you" chips, the more menu, statistics, posts and every follower row leave the rendered and accessibility trees in that same render, before the new read answers. Each read aborts the previous profile and follower requests and carries a generation, so a late initial read or follower page cannot land after a newer read, a navigation to another handle, a viewer change or a session rotation. Follow-action projections are adopted only for the read they started from. A failed recheck shows a neutral error with retry, never the old content. The owner's own profile refreshes in place, since nothing on it can be revoked from the owner, and a blocked view ignores access changes so its unblock control survives.
- **Session rotation.** The new optional `session` prop is the session generation. A change, including a same-member rotation, drops the projection, the follower list, dialogs and pending block and unblock intents, then reloads. INT can pass it or remount the screen.
- **C2 (P2), one unblock intent.** Unblock keeps one intent per viewer, session and member. While it is in flight the button stays focused, reads "Desbloqueando…" with `aria-disabled`, and further activations send nothing. After an unknown outcome the intent keeps its operation ID and arguments, the status says the unblock is unconfirmed and the button reads "Tentar de novo". The retry sends the same member, `blocked: false` and operation ID. A definitive answer clears the intent. A session change drops it without sending it again. Block confirmation and its operation ID replay are unchanged.
- **Accepted DATA binding.** `CommunityClient.profile` now takes DATA's `followersFirst` and `followersAfter`. `profileFollowersFrom(client)` builds the follower capability from it. Without the capability, the first-page label and the absence of "load more" are unchanged.

Before and after, the same six new browser regressions ran against the submitted head (its harness given the same adapter inline) and against this correction:

| Regression                                             | `263c302`                                                                                       | This correction |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | --------------- |
| C1 access loss with held recheck: delayed, then denied | Fail: 20 rows, counts, follow button, menu and three sections stayed while the recheck was held | Pass            |
| C1 failed recheck, then retry recovers                 | Fail: 20 rows stayed while the recheck was held                                                 | Pass            |
| C1 empty or `NOT_FOUND` continuation                   | Fail: 20 rows stayed during the recheck                                                         | Pass            |
| C1 same-member rotation and navigation with late reads | Fail: the old screen ignored the rotation and sent no new read                                  | Pass            |
| C2 rapid, delayed and lost unblock acknowledgements    | Fail: two unblock submissions while the first was in flight                                     | Pass            |
| C2 rotation drops an unconfirmed unblock               | Fail: no unconfirmed state or retry control                                                     | Pass            |

## Changed paths

Only the exclusive paths. No root, lockfile, dependency, route, global style, auth, training, service worker, `packages/ui`, Go or harness board edits, and no existing WEB2 code changed.

- `apps/web/features/social/community/` holds the production modules. INT imports only `index.ts`.
  - `types.ts` holds the narrow wire shapes C reads (field names and nullability from `profiles.graphql` and `posts.graphql`), `CommunityClient` (13 methods with the DATA names and the `(args, signal?)` shape), `ProfileFollowers`, `Destination`, `Change` and `ChangeSource`.
  - `errors.ts` maps failures to `unavailable`, `uncertain`, `rateLimited`, `staleCursor`, `invalid`, `session`, `conflict` and `failed`. Unknown codes fail closed.
  - `interactions.ts` is the shared action store (`createInteractions`) behind the action row, media double-tap and follow buttons.
  - `pages.ts` merges pages in server order, dedupes by ID and knows when a list is complete.
  - `followers.ts` holds `profileFollowersFrom(client)`, the follower page capability over DATA's `profile`.
  - `post-actions.tsx`, `reaction-list.tsx`, `follow-button.tsx`, `comment-thread.tsx`, `profile-screen.tsx`, `follow-requests.tsx`, `member-row.tsx` and `dialog.tsx` are the components.
  - `copy.ts`, `format.ts` and `hooks.ts` hold PT-BR/EN copy, relative times and the store hooks.
  - `community.css` holds the scoped `cm-` styles. The components import it the way `training-app.tsx` imports its CSS.
- `apps/web/tests/social/community/` holds the unit suite, the browser suite, the DATA fetch-boundary suite `data-binding.test.mjs` (six cases; it skips when `features/social/data` is absent, as on this branch), the typed fixture server and client, the loopback harness (`server.mjs`, `harness.tsx`, `harness.css`) and the evidence `capture.mjs`. Nothing here is reachable from an app route.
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

| Export           | Props beyond the shared ones                                                                   | Notes                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ProfileScreen`  | `handle`, `interactions`, `profileFollowers?`, `session?`, `onBack?`, `createId?`, `pageSize?` | Client subset `profile`, `updateProfile`, `removeFollower`, `setMemberBlocked`. Owner rows navigate to `{ kind: "requests" }` and `{ kind: "feed", feedKind: "SAVED" }` (A's Saved). |
| `FollowRequests` | `onBack?`, `now?`, `pageSize?`                                                                 | Client subset `followRequests`, `decideFollow`.                                                                                                                                      |
| `ReactionList`   | `postId`, `isAuthor`, `pageSize?`                                                              | Client subset `postReactions`. `PostActions` opens it for the author. A non-author never sends the request.                                                                          |

Invalidations C emits: `{ kind: "post", postId }` after a confirmed comment, or when a post turns out unavailable; `{ kind: "access", memberId }` after a follow, unfollow, request decision, follower removal, block or privacy change; `{ kind: "session" }` when the server reports a session failure. They carry IDs only, never text, handles or capabilities, so they are safe for cross-tab relay.

Invalidations C consumes: `session` clears everything, and `ProfileScreen` then stays closed until it gets another `viewerId` or `session` value or is remounted. Send the event before the new value: an event that arrives after it closes the new session's screen. `access` for the viewer or the open profile withdraws the restricted profile projection at once and rechecks it, and reloads an open thread. `post` for the open thread reloads it.

### Client methods and DATA

`CommunityClient` uses DATA's method names, its one args object plus optional `AbortSignal`, and its selections (`ProfileFields`, `PostCommentFields`, `PostFields`, the follow request and reaction nodes). Optional arguments (`first`, `after`, `parentId`, `reaction`, `followersFirst`, `followersAfter`) match DATA's generated variables. No profile operation receives an `operationId`. Only `setPostReaction`, `setPostSaved`, `addPostComment` and `setMemberBlocked` do, each with a stable ID per intent. C never constructs a transport. In the merge with main, a scratch strict check assigned DATA's `SocialClient` to `CommunityClient` and passed it to `profileFollowersFrom` without casts.

Errors: C reads `code`, `outcome` (`"unknown"` keeps the intent and offers a replay), `reason` (`INVALID_CURSOR` or `INVALID_PAGE` restart a list; `DISPLAY_NAME_INVALID` marks the field) and `retryAfterSeconds`. A paged `BAD_USER_INPUT` without a reason (another viewer's cursor) also restarts.

### Follower pagination

The accepted DATA binding (`5c5af14`, merged in PR #36) pages `Profile.followers` through `profile({ handle, followersFirst, followersAfter })`. Bind it with:

```ts
<ProfileScreen profileFollowers={profileFollowersFrom(client)} … />
```

- A `null` profile or `null` followers ends the list: C withdraws the rows and rechecks the profile.
- Without the capability, C shows the server's first page and says it is only the first page ("Mostrando os primeiros N. A lista completa ainda não está disponível aqui."). It never says "end of list" unless `hasNextPage` is false. There is no dead "load more" control.
- `data-binding.test.mjs` runs the real DATA client and wire encoding at the fetch boundary against a synthetic peer: default page 20 then 3, explicit pages 10/10/3 with the same 23 members, restricted followers between pages, and `INVALID_INPUT`/`INVALID_CURSOR` for a stale cursor. Two more cases cover caller abort and session rotation of a held `setMemberBlocked` acknowledgement.

### Motion

WEB-MOTION is not in this base, so C uses CSS only, with the shared tokens: picker rise, count change, dialog sheet and press feedback. With `prefers-reduced-motion` they become fades with no travel or scale. INT can map the approved motion components (reaction burst, counters, bookmark, profile open) on top of `data-reaction`, `data-pending` and `data-state` on `.cm-actions` and `.cm-follow-button`. C adds no animation system.

## Criteria

"Browser" means the browser suite on the loopback harness with production components and the typed fixture server. "Unit" means `unit.test.mjs`. Server enforcement belongs to BE4. These tests prove the client responsibilities only.

| Criterion  | Client responsibility shown                                                                                                                                                                                                                                    | Evidence                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| PROFILE-01 | Server only (handle claims). C opens profiles by handle and treats missing and suspended accounts as the same neutral "Perfil indisponível".                                                                                                                   | Browser "open by handle…", still 16                                                                                                            |
| PROFILE-02 | No follow button on one's own profile. One pending request. The button shows "Solicitado" and cancels it.                                                                                                                                                      | Browser "PROFILE-02/03…", still 10                                                                                                             |
| PROFILE-03 | A third member (B) deciding C's request to A is rejected as `NOT_FOUND`. C still sees the locked profile.                                                                                                                                                      | Browser "PROFILE-02/03…"                                                                                                                       |
| PROFILE-04 | B is approved and sees A's post, A removes B only after confirmation, and B's card then turns unavailable. On A's profile, B's view of followers and counts leaves on the access change, before the recheck answers, and held or late reads cannot restore it. | Browser "PROFILE-04…", "saves are private…", the four "C1: …" tests, stills 13 and 18, clip `follow-approve-remove`                            |
| PROFILE-05 | Privacy and statistics controls appear only to the owner. Others get the locked state and nullable counts. Pending grants nothing. Block and unblock each keep one intent with a stable operation ID.                                                          | Browser "PROFILE-05…", "block needs confirmation…", the two "C2: …" tests, stills 09, 15, 19                                                   |
| PROFILE-06 | A viewer change remounts every screen and rechecks access. A same-member session rotation drops the projection and intents without remounting. No data of the previous member or session stays.                                                                | Browser "PROFILE-06…", "access loss and session change…", "C1: same-member session rotation…", "C2: a session rotation…", the "R3 C2: …" tests |
| SOCIAL-04  | One reversible reaction from the four kinds, server counts, author-only actor list, one reply level (a reply to a reply targets its root), private and reversible saves.                                                                                       | Browser tests 1–12, unit suite, stills 01–05, clips `reactions-touch-and-keyboard`, `comment-replay-and-reply`                                 |
| SOCIAL-05  | B saves A's post, A removes B, and B's stale card can no longer act: the post invalidates and leaves B's view. The author never sees B's save.                                                                                                                 | Browser "saves are private… a revoked post drops its save"                                                                                     |

Also covered in the browser suite: rapid repeated taps, lost acknowledgements, failures, rate limiting with a countdown, out-of-order responses, comment replay without duplicates, stale cursors, block confirmation with a stable operation ID and unblock, follow request paging with accept, decline and withdrawn requests, the followers capability versus the first page, and no content, cookies or capabilities in console, storage or invalidation messages.

## Commands

Environment: Linux x64, Node 24.22.3, pnpm 9.11.0, Chrome for Testing 158.0.8127.88 (Playwright `channel: "chrome"`). External test tools stay outside the repository, at exact pins:

```sh
npm install --prefix /tmp/community-tools --no-package-lock --no-audit --no-fund \
  esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
```

Two trees, both from fetched origin: the exact head of `feat/social-community` in a clean detached checkout, and a disposable `git merge --no-commit --no-ff <head>` staged on `origin/main` `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` (accepted DATA, Feed, composer, WEB-MOTION and training changes). Nothing from the merge was committed or pushed. Both Next production builds (inside `pnpm verify`) finished before the browser suites. `<tools>` is `/tmp/community-tools`. In the merge, a skip of `data-binding.test.mjs` would not count as a pass: all six cases must run.

| Command                                                                                                | Exact head                                              | Merge with main        |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ---------------------- |
| `pnpm install --frozen-lockfile`                                                                       | 0                                                       | 0                      |
| `pnpm verify`                                                                                          | 0                                                       | 0                      |
| `git diff --check 488cbe3 HEAD` / `git diff --cached --check`                                          | 0                                                       | 0                      |
| `pnpm --filter web test:training`                                                                      | 0, 54 passed                                            | 0, 59 passed           |
| `node --test apps/web/tests/social/community/unit.test.mjs`                                            | 0, 14 passed                                            | 0, 14 passed           |
| `node --test apps/web/tests/social/community/data-binding.test.mjs`                                    | 0, 6 skipped (no DATA, not a pass)                      | 0, 6 passed            |
| `node apps/web/tests/social/community/browser.test.mjs <tools>`                                        | 0, 54 passed                                            | 0, 54 passed           |
| `node apps/web/tests/web2.test.mjs <tools>`                                                            | 0, 11 passed                                            | 0, 11 passed           |
| `node apps/web/tests/web2-ui.test.mjs <tools>`                                                         | 0, 8 passed, 1 skipped (capture needs an output folder) | 0, 8 passed, 1 skipped |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>`                                             | 0, 5 passed                                             | 0, 5 passed            |
| `node apps/web/tests/training/browser.test.mjs <tools>`                                                | 0, 7 passed                                             | 0, 7 passed            |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>`                                            | 0, 2 passed                                             | 0, 2 passed            |
| `node apps/web/scripts/generate-social.mjs --check`                                                    | not in tree                                             | 0                      |
| `node --test apps/web/tests/social/data/unit.test.mjs`                                                 | not in tree                                             | 0, 14 passed           |
| `node --test apps/web/tests/social/feed/unit.test.mjs`                                                 | not in tree                                             | 0, 16 passed           |
| `node --test apps/web/tests/social/feed/media-scope.test.mjs`                                          | not in tree                                             | 0, 5 passed            |
| `node apps/web/tests/social/feed/browser.test.mjs <tools>`                                             | not in tree                                             | 0, 37 passed           |
| `node apps/web/tests/social/composer/browser.test.mjs <tools>`                                         | not in tree                                             | 0, 18 passed           |
| Scratch strict `tsc --noEmit` assigning `SocialClient` to `CommunityClient` and `profileFollowersFrom` | not in tree                                             | 0 (file not kept)      |

Round 3 before and after: `node --test-name-pattern '^R3' apps/web/tests/social/community/browser.test.mjs <tools>` ran in a detached checkout of `14f2fd2` after `pnpm install --frozen-lockfile`, with this round's test folder copied in. It exited 1 with 15 failed and 2 passed. On this correction the same 17 pass inside the full suite.

Round 2 before and after: the round 2 command above ran in a detached checkout of `c642d11` after `pnpm install --frozen-lockfile`, with this round's test folder copied in. It exited 1 with the four failures listed in the round 2 table. The round 1 before/after (six failures on `263c302`) is in the WEB4-C-FIX section above.

The harness bundles the production components with esbuild (production React) and serves them on `127.0.0.1` at a dynamic port. It accepts only GET and HEAD, checks the Host header and sends a strict CSP with `no-store`. `pnpm verify` runs the Next production build before the browser suites.

## Evidence

All accounts and content are synthetic: Ada (A, private owner), Bia (B, public member), Caio (C, unauthorized third member), Lu, 25 followers and 23 requesters. All data is local. Captures come from `capture.mjs` as PNG and are stored as WebP (Pillow 13.0.0, `quality=90`).

- `captures/states/` has 19 states in light and dark at 390×844 (DSF 2): action row (01), reaction picker (02), author's reaction list (03), comments with a reply (04), an unconfirmed comment (05), a rate-limited action (06), own profile (07), public profile (08), private profile (09), pending request (10), followers first page (11), follow requests (12), remove follower (13), block (14), edit profile (15), unavailable profile (16), unfollow (17), access withdrawn while the recheck is held (18, WEB4-C-FIX) and an unconfirmed unblock ready to replay (19, WEB4-C-FIX). `en-*` repeats 01, 02, 04, 07 and 12 in English.
- `captures/layouts/` has 320×640, 430×932, landscape 844×390 and desktop 1280×800 for 01, 04, 07 and 12, plus `text-200-*` at 320 px with 200% text.
- `captures/clips/` has four recordings: reactions by tap, long press with slide and keyboard; a comment whose acknowledgement is lost, then replayed without a duplicate, then a reply; follow request, approval and removal; and a block whose acknowledgement is lost, replayed, then undone.

### What is observed and what is not

- **Observed UI:** Chrome for Testing, headless, on the loopback harness. Touch is CDP touch emulation (long press, slide, native scroll and tap). The keyboard paths are real key events.
- **Fixtures:** the typed fixture server enforces follow state, privacy, blocks, author-only reactions, one reply level, idempotent operation IDs and viewer-bound cursors. It is not the Go service.
- **Real local services:** none. No run against the Go API or PostgreSQL for C. INT should repeat the flows against BE4 once DATA's transport is bound.
- **Missing devices:** no physical phone, no iOS Safari and no screen reader run. Long press on iOS (`-webkit-touch-callout`, text selection) and VoiceOver announcements of the live status are untested.
- **Skipped:** on this branch `data-binding.test.mjs` skips its six cases because DATA is not in C's base. That skip is not evidence: all six run and pass in the merge with main. The WEB2-UI capture case skips without an output folder. Nothing else is skipped. Axe runs with `region` and `page-has-heading-one` disabled for the slot harness only. The profile and requests screens assert exactly one `h1` themselves.

### Layout, safe areas and focus

- Every interactive target is at least 44×44 px, asserted in every layout of the matrix. The action row keeps a fixed slot per control, and the count has a minimum width, so reaction and count changes never move the row.
- Screens pad with `env(safe-area-inset-*)`. Dialogs are bottom sheets under 600 px, with bottom padding of at least `env(safe-area-inset-bottom)`, and centered above.
- No horizontal overflow at 320 px, including 200% text, which the suite asserts. Long names and comments wrap with `overflow-wrap: anywhere`. At 200% text, member actions and counts drop to a second line.
- Dialogs use native `<dialog>` with `showModal`. Focus moves to the title, Escape and the backdrop close unless busy, and focus returns to the opener, also when the opener re-renders. The reaction picker is keyboard-operable (arrows, Home, End, Escape, Tab) and returns focus to the heart. A visually hidden "Mais reações" button appears on focus as the keyboard alternative to long press. After a request decision, focus goes to the screen title.

## Remaining dependencies

- DATA: none for C. The accepted binding pages followers. Pass `profileFollowersFrom(client)`.
- INT: bind the DATA client, create the interaction store per session, pass the session generation as `session` (or remount), map A's slots as above, relay `Change` across tabs, route `requests`, `profile`, `post` and `feed: SAVED`, and map the approved motion components.
- A: optional header wrap at large text sizes. Save sits before A's share button.
- BE4: real enforcement of everything the fixture enforces, checked by INT on local integration.
- Unsupported, and reported in the UI: profile posts tab, WCA results and claims, profile search and messages. C never infers profile posts from a partial feed.

## Rollback

Delete the three exclusive directories, or revert the WEB4-C commits on `feat/social-community`. To drop only a correction, revert its commits: WEB4-C-R3 brings back the late edit, removal and block answers after a session event, WEB4-C-FIX-R2 brings back the retest's C1 and C2 cases, WEB4-C-FIX also the original review's. Nothing else references these paths until INT binds them, and there is no migration.
