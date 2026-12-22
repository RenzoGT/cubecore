# WEB4-C independent review

**BLOCKED for `263c3021cc63bb7fb145003993c8f65e65ac8445`.** C keeps previously visible followers on screen while it revalidates revoked access. An unconfirmed unblock also gets a fresh operation ID on retry. Both findings reproduced on the submitted tree and the simulated integration.

## Revisions and scope

- [Draft PR #46](https://github.com/RenzoGT/cubecore/pull/46), `feat/social-community`. Fetched origin and verified that the branch and `refs/pull/46/head` both pointed to the submitted SHA. The comparison base and merge base were `488cbe3bce7ba502245e564cc97547424740cbe2`. GitHub's current target base and the fetched `origin/main` were `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44`.
- Planning was read at `e7bbe4ecc98e4533b546af2dc33c450dcdee2d67` and `5f73616`. The DATA retest at `36f788c83661ed8bc3cecfba555bd566ee007c24` records the correction delivered by `5c5af14` and merged in PR #36. The WEB4-C runbook's missing binding note describes the earlier DATA revision.
- The diff contains 89 paths under `apps/web/features/social/community/`, `apps/web/tests/social/community/` and `apps/web/review/WEB4-C/`. Reviewed the actual components, fixtures, runbook, [profile criteria](../../../specs/profiles/README.md), [social criteria](../../../specs/social/README.md), [posts-v1](../posts-v1/README.md), both approved community screens and the motion and accessibility decisions. The active contracts were `profiles.graphql` and `posts.graphql`.
- The exact head ran in a detached clone. The second clone staged a clean `git merge --no-commit --no-ff 263c3021` from fetched main. Its staged tree was `3bb48ee10a3ab54c51d42200fdd6a01a9461abed`. The integration delta from C's base includes accepted DATA, shared Motion and training changes. The planning snapshots and pending A and B code were kept outside both tested trees.

## Findings

### C1 · P1 · Profile keeps restricted rows during access revalidation

[profile-screen.tsx at the submitted SHA](https://github.com/RenzoGT/cubecore/blob/263c3021cc63bb7fb145003993c8f65e65ac8445/apps/web/features/social/community/profile-screen.tsx#L138-L230)

B opens A's private profile as an accepted follower and starts another follower page. A removes B. Deliver the access change and hold B's profile revalidation in the synthetic harness. The authorized screen should withdraw the previous rows and counts as soon as it receives that change, keep the pending page fenced and wait for the new authorized projection. C aborts the follower request and increments the generation, but calls `load(true)`, which retains the ready profile and follower list. On both trees, 20 rows remained during the held read and 20 remained after the old follower completion was released. The locked profile showed zero only when the new read completed. The null or unavailable follower-page path also uses the retaining reload. This leaves previously authorized list content visible for the duration of the revalidation. It blocks the client side of PROFILE-04/05 and SOCIAL-05.

### C2 · P2 · Unblock retry sends a new operation ID

[profile-screen.tsx at the submitted SHA](https://github.com/RenzoGT/cubecore/blob/263c3021cc63bb7fb145003993c8f65e65ac8445/apps/web/features/social/community/profile-screen.tsx#L303-L317)

C blocks B, chooses Unblock and loses the first acknowledgement after the synthetic peer commits. The component announces that the result is unconfirmed. Press Unblock again. Both trees sent two mutations with `blocked: false` and different IDs. The expected retry sends the same member, desired state and operation ID and prevents concurrent submissions of that intent. The final fixture state converged, but the second request bypasses the original deduplication key. A fresh write can consume another rate-limit slot or apply the old user's intent again after an intervening relationship change.

## Acceptance evidence

| Criteria | Observation with synthetic Ada, Bia and Caio |
| --- | --- |
| PROFILE-01 | Own, public, private, missing and suspended profiles were checked by handle. Missing and suspended use neutral copy. The WEB2 regression exercises normalized handle conflicts through its fixture. |
| PROFILE-02/03 | No own-profile follow control. A duplicate private request leaves one pending request. B withdrew a request, C could not decide for A, and A could accept or deny. The requests screen recovered when an already withdrawn row disappeared. |
| PROFILE-04/05 | B could see A's approved-follower card after acceptance, and the fixture removed the card after access loss. Owner-only settings, nullable counts, private-state copy, block confirmation and restricted statistics passed. C1 fails during the revalidation interval. A lost block acknowledgement replayed the same ID. C2 fails on unblock. |
| PROFILE-06 | Switching from B to C cleared the old profile during the new read. The independent same-member rotation check held a second-page request and verified zero previous rows before the new generation's default page restored exactly 20. |
| SOCIAL-04 | The four reaction choices shared one current reaction per member. Changing or undoing a reaction, repeated intent, racing responses, lost acknowledgement replay and server counts passed. A saw reaction identities for A's own post. Observers did not issue the actor-list read. Bookmarks were reversible and viewer-specific. Comments remained ordered and reply actions targeted a root on the same post. Comment replay did not duplicate the entry. Rate limits produced a visible wait. |
| SOCIAL-05 | The fixture omitted the revoked card and its save. Comments cleared on access and session changes. The independent deleted-equivalent test sent a neutral `NOT_FOUND` for a reaction and verified post invalidation and withdrawal of the action. Actual deletion through Feed and fresh media authorization belong to the mounted test. |

The accessibility and layout suite checked both locales and themes, 320/390/430 CSS px, landscape and desktop, 200% text, overflow, 44 px controls and axe. It exercised keyboard alternatives, dialog focus and recovery, reduced motion and CDP touch including long-press, slide and native scroll. The harness uses the production components and production React. Its surrounding card, actors, data and media placeholder are fixtures.

The corrected independent browser probe finished with two passes and two failures on each tree. Sanitized observations were 20 follower rows before the old completion, 20 after it and zero after the authorized response. Unblock attempts reported lost then acknowledged, with distinct IDs. The same-member rotation and neutral unavailable post checks passed.

## DATA adapter

The [accepted bindings](../../../apps/web/review/WEB4-DATA/bindings.md) and generated client support the default page and nested follower pagination. A scratch strict TypeScript check assigned the complete `SocialClient` to `CommunityClient` and contextually typed the adapter without casts.

```ts
const profileFollowers: ProfileFollowers = async ({ handle, first, after }, signal) =>
  (await client.profile({ handle, followersFirst: first, followersAfter: after }, signal))
    ?.followers ?? null
```

The 13 methods match the generated named argument and result shapes. `profile`, nested followers, settings and restricted counts preserve null. `setMemberBlocked`, `setPostReaction`, `setPostSaved` and `addPostComment` carry operation IDs. The other profile operations do not. The client is bound to the viewer, generation and session abort signal. It distinguishes caller abort, `SESSION_CHANGED`, explicit rejection, unknown mutation outcome, cursor and validation reasons, and rate-limit delay. C's replay ownership for unblock still fails as described in C2.

A separate Node probe ran the real merged `createSocialClient`, including wire encoding and decoding, against a synthetic GraphQL peer at the fetch boundary. Default page 20 plus 3 and explicit pages 10/10/3 returned the same 23 unique accepted IDs in order. Pending requesters were excluded. The probe covered a null outer profile, restricted nested followers, access removal between pages, invalid and foreign cursors, independent request cursors, cancellation, same-member rotation and a viewer switch while a response was held. The old reply was rejected even when the peer returned it after cancellation. The unmodified C browser suite exercised its fixture paging capability and verified the honest 20-row partial label with no load-more button when omitted. No current-review check used Go or PostgreSQL. Docker's local engine endpoint was unavailable. The live service evidence in the DATA retest belongs to that review.

## WEB4-INT handoff

At [A's read-only reference](https://github.com/RenzoGT/cubecore/tree/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/features/social/feed), `renderActions(post)` supplies the author, counts and viewer reaction/save fields to `PostActions`. `renderFollow(author, authorFollowState)` maps to `FollowButton`. Detail's `renderComments(postId)` maps to `CommentThread` with the current viewer, post author and change source. A owns the media gesture and calls C's `doubleTap(post)` exactly once. C's explicit controls own their own intents. Double tap preserves an existing reaction and never toggles it off.

Wire C's confirmed post changes to authorized re-reads in Feed, Saved and detail, including comment counts. Route access invalidations to affected surfaces and stop media while authorization is pending. The C interaction store clears on session changes and delegates post/access re-reads to its host. Remount the store and sensitive components on every session generation, including same-member rotation. Relay change kind and opaque IDs only. The fixture inspected emitted messages, console and storage. Real tab delivery, mounted routes, feed scroll and media grants were outside this module run. Keep A's media owner and B's composer separate. Profile search, a posts-by-author query, DMs and WCA records were outside the approved C contract.

## Verification

Windows x64, Node 24.13.0, pnpm 9.11.0 and headless Chrome 159.0.8154.113 with Playwright 1.58.2. The browser tools were installed in a sibling directory at the runbook pins, including esbuild 0.25.12 and axe-core 4.11.1. Both Next production builds finished before the browser suites. Physical phones, Firefox, WebKit/Safari, screen readers and remote production behavior were unverified.

| Command | Submitted head | Simulated integration |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | Exit 0 | Exit 0 |
| `pnpm verify` | Initial exit 1 at esbuild. Retry exit 0 | Initial exit 1 at esbuild. Retry exit 0 |
| `git diff --check 488cbe3b 263c3021` / `git diff --cached --check` | Exit 0 | Exit 0 |
| `node --test apps/web/tests/social/community/unit.test.mjs` | Exit 0, 13 passed | Exit 0, 13 passed |
| `pnpm --filter web test:training` | Exit 0, 54 passed | Exit 0, 59 passed |
| `node apps/web/tests/social/community/browser.test.mjs <tools>` | Exit 0, 25 passed | Exit 0, 25 passed |
| `node apps/web/tests/web2.test.mjs <tools>` | Exit 0, 11 passed | Exit 0, 11 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | Exit 0, eight passed and one skipped | Exit 0, eight passed and one skipped |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | Exit 0, five passed | Exit 0, five passed |
| `node apps/web/tests/training/browser.test.mjs <tools>` | Exit 0, seven passed | Exit 0, seven passed |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>` | Exit 0, two passed | Exit 0, two passed |
| `node apps/web/scripts/generate-social.mjs --check` and `node --test apps/web/tests/social/data/unit.test.mjs` | Merged DATA is absent from this tree | Exit 0 for each, 14 DATA unit cases passed |
| Strict TypeScript adapter assignment and independent DATA runtime probe | Merged DATA is absent from this tree | Exit 0 for each, one compound runtime test passed |
| Independent browser checks via `node --test-name-pattern '^review:' <scratch-suite> <tools>` | Exit 1, two passed and two failed after harness correction | Exit 1, two passed and two failed after harness correction |

The original root denied writing `.git/FETCH_HEAD`. The clone fetched successfully after retrying SSH with the clone's per-command Git ownership exception. Dependency setup initially used an incomplete offline store, then hit restricted registry access in the second checkout and for browser tools. Both frozen installs completed with the existing complete pnpm store and the browser-tool install was retried successfully. The initial `pnpm verify` attempts failed because esbuild could not read an ancestor directory. The authorized retry completed with no product edits. The first browser probe waited for all requests while it intentionally held a read. The rerun waited for two animation frames instead. Initial DATA probe assertions expected pretty-printed GraphQL and the wrong fixture code for a foreign list cursor. The corrected probe passed with the generated document and `INVALID_INPUT/INVALID_CURSOR` for foreign lists, and `BAD_USER_INPUT` for a foreign viewer. WEB2-UI's capture-only case was skipped because no capture directory was supplied.

GitHub displayed a successful `verify` job for the exact draft head. That workflow runs the standard repository checks. The module and supplemental browser suites are the local evidence in this review. [CI run](https://github.com/RenzoGT/cubecore/actions/runs/50943396968)

## Correction request

> WEB4-C owner, correct C1 and C2 on `feat/social-community`. Withdraw cached restricted profile and follower projections as soon as a relevant access change arrives or a continuation becomes unavailable. Abort old work and accept only the latest authorized viewer, profile and generation. Preserve ordinary confirmation and focus behavior and keep the first-page-only fallback. Track a single unblock intent for the active viewer and member. Serialize submission, retain the original operation ID after an unknown outcome and reuse it on retry. Add delayed revalidation, same-member rotation, rapid unblock and lost-acknowledgement regressions. Rerun the exact corrected head and a clean integration with the accepted DATA binding. Return the corrected SHA, command results and synthetic evidence to the coordinator.

The docs checkout passed pnpm check:specs, pnpm test:harness and git diff --cached --check. Only this English report is in the docs commit. The report can be reverted independently. If C is ever integrated and requires rollback, revert the C integration through the coordinator. This module introduced no migration and currently has no mounted routes. Discard the disposable integration and probes independently of the root workspace and its existing files.
