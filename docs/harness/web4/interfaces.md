# WEB4 · Parallel client interfaces

[Work split](README.md) · [BE4 transport](../../../services/api/docs/posts-contract.md) · [Examples](../../../services/api/docs/posts-examples.json) · [Draft store](../../../apps/web/review/WEB4-DRAFT/README.md) · [Privacy](../posts-v1/README.md)

These are TypeScript integration conventions, not new backend operations. The schema under services/api/schema at 488cbe3 is authoritative. Validate every operation against the complete schema, including profiles and identity. Do not infer fields from an image. Use the canonical enum strings, opaque string IDs and cursors, ISO timestamps, integer-valued JS milliseconds and explicit nullable fields. Do not ship independent transports or multiple caches.

## Module exports

Each folder has a public index.ts. UI lanes declare narrow structural props using only the fields they consume. No imports from an unmerged lane, handwritten network clients or duplicate generated types. The data owner publishes typed methods. INT binds narrow props to those methods and typechecks the mapping without unsafe casts. If a required field is missing, communicate it before implementation proceeds on that field.

| Folder | Required exports | Consumer |
| --- | --- | --- |
| data | createSocialClient, SocialClient, SocialError and generated types | INT injects a session-bound client subset into each screen |
| feed | FeedScreen, PostDetail, PostCard | INT supplies navigation, profile and community slots |
| composer | ComposerScreen, DraftList, createComposerController | INT supplies access-gated draft storage, timer entry and publish completion |
| community | ProfileScreen, FollowRequests, FollowButton, PostActions, CommentThread, ReactionList | INT mounts profile screens and fills feed/detail slots |
| integration | Authenticated composition, adapters, navigation, session invalidation and media proxy wiring | Only after release of WEB4-INT |

Shared prop vocabulary: viewerId, locale (pt-BR or en), client, onNavigate(destination), onInvalidate(change). Remount on session generation changes even for the same member. Use existing theme tokens. A destination is a discriminated object with kind equal to feed (feedKind), post (postId), profile (handle), requests, composer (optional draftId OR attemptId), edit (postId) or timer. Only validated internal routes and opaque identifiers travel through navigation. No URLs with signed grants, draft payloads or identity tokens.

Feed owns containers, author and result layout, scroll and media. A accepts injected renderActions(post), renderComments(postId) and renderFollow(author, authorFollowState) render functions. It never imports C directly during parallel work. C implements the action row, comments and follow controls. B owns preview-specific composition of the server card using returned data and can accept an optional renderPreview(preview) adapter. Never coerce a preview into a published Post. A owns the SAVED list. C owns the save action. A routes author edit to B and handles confirmed deletion. C emits follow, privacy and block changes. B emits successful publication or edit only after a receipt.

Change messages use kind post (postId), access (memberId) or session. Refresh affected projections from the authorized server. A post change invalidates feed, saved, detail and comment counts. On access loss or session change immediately stop playback, remove sensitive projections, drop in-memory capabilities, abort obsolete work and recheck visible content before redisplay. Revalidate when resuming or returning to a protected route. Cross-tab messages carry invalidation only. Never propagate private response bodies.

## Client shape

Each GraphQL method uses the exact root field name, takes one object of named root arguments followed by an optional AbortSignal and resolves to the unwrapped field value. Preserve nullable results. For example, postFeed({ kind: "FOLLOWING", first: 20, after: null }, signal) returns nodes and pageInfo. Do not expose raw errors, provider URLs or member data in diagnostic logs. SocialError carries code and optional retryAfterSeconds. Preserve abort semantics and distinguish transport uncertainty from a definitive rejection. Unknown errors fail closed. One social root and at most 128 expanded selections per document. Use separate requests for different resources.

| Consumer | Methods | Projection |
| --- | --- | --- |
| A | postFeed, post, postMediaGrant, deletePost | FOLLOWING, DISCOVERY, SAVED. Post, author, authorFollowState, timestamps, counts, viewer fields, result including selected averages, lesson, media metadata, pageInfo. Request POSTER and PLAYBACK separately |
| B | beginUpload, uploadStatus, abandonUpload, previewPost, createPost, previewPostEdit, editPost, post | Upload state, failure and expiry, effective preview with selected fields, immutable result, receipt and revision. Full candidate input only |
| C | profile, followRequests, updateProfile, requestFollow, decideFollow, unfollow, removeFollower, setMemberBlocked | Profile by handle, visibility, current access, viewer relationship, nullable counts/settings, followers and requests with cursor pages |
| C | setPostReaction, setPostSaved, postComments, addPostComment, postReactions | Use LIKE, LOVE, FIRE, CLAP or null. Return authoritative viewer state and counts. One reply level. Reaction identities author-only |

DATA also exposes putUpload({ capability, file, onProgress }, signal) returning Promise<void>. file is a Blob and onProgress takes loaded and total bytes. B owns selection, abort, retry, status polling and stable operation IDs. DATA owns approved origin checks and byte transfer without cookies. A owns in-memory playback lifecycle. INT provides same-origin /media/* plumbing with range support and no private caching. No long-lived credentials or URL persistence.

## State transitions

- Session: reuse BE2 same-origin cookie, CSRF and renewal lock. One owner and generation per operation. Check before and after asynchronous work. Do not let a renewal replay an unsafe write as another account. Only local draft work is available offline after verified enrollment.
- Media: follow the [technical limits](../../../services/api/docs/posts-contract.md) for MP4/WEBM, 32 MiB and 600,000 ms. PUT whole file with the issued type, accept 204, then poll with bounded backoff. No invented processing percentage. Keep 15-minute upload and 60-second playback capabilities in memory. FAILED or EXPIRED requires a fresh upload. Abort does not imply server cancellation.
- Draft: WEB4-DRAFT currently returns a null candidate for attached video. B adds a narrow, tested path that binds the current attachment to its owned READY status while preserving all other blockers. Never remove the video to bypass the guard. Never serialize the whole draft. Keep lesson, METHOD, EQUIPMENT and accumulated non-DNF +2 blocked per BE4. Do not invent an official badge or PB from a local result.
- Publish: every new post and edit goes through server preview. Display the effective audience, actual exclusions and result, then require explicit confirmation. Bind the exact request and UUID to the author before sending. Reuse them on ambiguous timeout, including after restart, without publishing on reconnect. Do not discard a newer edit once an older receipt returns. A stale or expired preview requires renewed review after reconciling uncertain writes. No optimistic publication.
- Feedback: expose localized pending, conflict, retry and unavailable outcomes. Keep stable operation IDs for a retried intent. One in-flight action per target or an explicitly tested ordering strategy. No automatic resubmission loops.
