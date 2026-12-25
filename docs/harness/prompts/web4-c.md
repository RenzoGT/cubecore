# WEB4-C · Profiles, follows and interactions

[Delivery plan](../web4/README.md) · [Interfaces](../web4/interfaces.md) · [Reviews](../review.md)

```text
Implement WEB4-C for https://github.com/RenzoGT/cubecore. Your branch is feat/social-community.
Start from 488cbe3bce7ba502245e564cc97547424740cbe2 in an isolated checkout. This is the exact accepted BE4 code baseline, deliberately before motion integration.
Fetch origin, inspect git status and preserve existing work. If the task branch exists, inspect and resume it safely. Do not merge planning, sibling or motion branches. Read the current assignment on origin/main or the pinned planning revision via git show, since the initial base predates the assignment.

Read AGENTS.md, docs/harness/{README,contracts,review,web,roadmap}.md, docs/harness/web4/{README,interfaces}.md and this prompt. Read specs/README.md, docs/product/prd.md, docs/adr/README.md, specs/{social,profiles}/README.md, docs/harness/posts-v1/README.md, docs/harness/reviews/{be4,web4-draft}.md, services/api/docs/{posts-contract,posts-local-integration}.md and services/api/schema/{posts,profiles}.graphql. Inspect the approved docs/design/studio/frontend.md, docs/design/social screens, implementation notes, docs/design/motion/README.md and docs/harness/web4/interfaces.md. Newer founder motion decisions and reviewed wire fields override older prototype assumptions.

Current coordination update. WEB-MOTION was accepted on main. The feed-only exception to merge main does not apply to C. Use the original base for implementation. Inspect the following pending revisions read-only after fetching origin. No sibling imports, merges, copying generated types or edits outside C. Check these files with git show even when they are absent from your checkout.

git show b3323ae85c3e40cbf6b4b62562badfa0eea81e92:apps/web/features/social/feed/index.ts
git show b3323ae85c3e40cbf6b4b62562badfa0eea81e92:apps/web/features/social/feed/types.ts
git show b3323ae85c3e40cbf6b4b62562badfa0eea81e92:apps/web/features/social/feed/post-card.tsx
git show b3323ae85c3e40cbf6b4b62562badfa0eea81e92:apps/web/features/social/feed/post-detail.tsx
git show 393905b37bbb5ab89ef47b567d10f23bb76dfd54:apps/web/features/social/data/client.ts
git show 393905b37bbb5ab89ef47b567d10f23bb76dfd54:apps/web/features/social/data/social.graphql

Design for the existing feed slots renderActions(post), renderFollow(author, authorFollowState), renderComments(postId) and onMediaDoubleTap(post). Map inputs and outputs in your integration notes. A owns pull-to-refresh with its cube, media gestures, cards, and Saved list. Do not add a permanent reload button, duplicate gesture handlers or another animation system. Keep the action row stable across reaction and count changes. Support LIKE, LOVE, FIRE and CLAP. Use viewerReaction, viewerSaved, reactionCount and commentCount from the server. Expose shared action logic for double-tap and explicit controls, with a keyboard alternative. Preserve independent invalidation by post, access and session. No private payloads in cross-tab messages.

Known dependency to test: the schema allows Profile.followers(first, after), but DATA at 393905b exposes Profile(handle) with followers using default arguments. Requests have separate pagination. Build and test follower pagination through a narrow injected capability with typed fixtures. Document the missing cursor binding for DATA and INT. Do not invent a working network call or enable a dead control. Distinguish the first page from a complete list. For each method, match actual variables and nullability; never invent operationId arguments on profile operations.

Your exclusive paths are apps/web/features/social/community/, apps/web/tests/social/community/ and apps/web/review/WEB4-C/ plus any explicit exception below. No root edits, new dependencies, shared lockfile, app routes, global styles, shared auth, training internals, service worker, packages/ui, Go or harness edits. Use a public index.ts, local scoped styles and the agreed integration vocabulary. No imports from pending branches. Keep fixtures and harnesses under tests, isolated from production and developer routes. Use typed injected dependencies and render actual production components in an isolated loopback browser harness on a dynamic port. Do not wait for DATA. No network adapter duplication.

Implement ProfileScreen, FollowRequests, FollowButton, PostActions, CommentThread and ReactionList. Reuse approved social designs, existing profile and privacy models where possible, and the actual profiles.graphql and posts.graphql projection. Avoid changing existing WEB2 code. Inject methods through narrow props. No custom API client, post container, media player, global navigation, notifications service or DMs.

Cover self, public, private, pending and accepted states. Open by handle, handle missing accounts neutrally, paginate visible followers and requests, request/cancel/accept/decline, unfollow/remove and block with confirmation. Keep owner-only privacy controls and nullable counts. Never reveal restricted statistics or infer profile posts from a partial feed. Report unsupported tabs and unavailable data. Do not fabricate working profile search, WCA claims or message threads.

Implement one reversible reaction per member using the four schema enums, actor list author-only, viewer-private bookmark, comments and one level of replies under the same post. Use server counts and stable operation IDs. Handle rapid repeated actions, out-of-order responses, failures, rate limiting and lost acknowledgements. Support touch and keyboard, dialog focus, native scrolling and long-press alternatives. Emit access and post invalidations for A and INT. Clear data when a viewer changes or access disappears.

Demonstrate PROFILE-01–06 client responsibilities and SOCIAL-04/05 in isolated browser tests with synthetic A, B and unauthorized C. Include approved/removed, pending withdrawal, own versus third-party reaction access, cancellation, deleted saves, and replay without duplicate comments. Deliver screenshots, recordings and an integration map.

With Node 24 and pnpm 9.11.0 run frozen install, pnpm verify, pnpm --filter web test:training and targeted regression suites. Build before production browser tests. Include reproducible commands with exact pins for external test tools and dynamic ports. Test PT-BR and English, light and dark, 320/390/430 px, landscape, desktop, 200% text, keyboard, touch and reduced motion. Document safe areas, overflow and focus. Use only synthetic accounts and local data. Never log content, cookies or capabilities.

Write repository material and commits in English. Report to Renzo in Portuguese. Include a portable evidence README in your review directory. Distinguish observed UI, fixtures, real local services, missing devices and skipped tests. Document task, base and head, changed paths, criteria, commands and exit codes, remaining dependencies and rollback. Check staged paths and git diff --cached --check. Push only feat/social-community, verify the remote head and return it for independent review. No force push, merge, shared board edits, third-party provisioning or deployment. Coordinator owns PRs, reviews, integration releases and merges.
```
