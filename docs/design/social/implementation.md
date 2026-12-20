# Implementation notes

This file lists what each screen needs, what BE4 must provide and how WEB4 can be accepted. It does **not** define GraphQL operations or field names. The [contracts boundary](../../harness/contracts.md) asks BE4 and WEB4 to agree on those together; the lists below are the input to that conversation.

## Data needed per screen

| Screen | Data |
| --- | --- |
| Feed Seguindo (01, 03) | Page of eligible posts from followed accounts, newest first, with a stable cursor. Per post: id, author (display name, handle, avatar), created time, event, method if shared, post kind, caption, hashtags, mentions, media (ready state, poster, duration, playback URL with expiry), result snapshot (value, penalty, source, PB flag), feedback flag, viewer's reaction, reaction total, comment count, viewer saved flag |
| Feed Para você (02) | Only posts from public profiles with audience "Todos os membros". The same post shape plus a short reason string ("Popular em 3×3 nesta semana") and the viewer's follow state for each author. No duplicates across pages |
| Feed empty (05) | Suggested members with handle, avatar and a short descriptor |
| Post details (07) | Post as above; comments page ordered by relevance or time; each comment with author, text, time, like count, viewer liked flag, reply count and first replies; whether the author of the comment is the post author |
| Resolution details (08) | Snapshot facts: source (Timer or Manual), inspection setting if shared, recorded date, video duration, shared scramble, shared optional fields; official WCA result reference if one exists for the same event, with import date |
| Reactions (09) | Allowed reaction set, viewer's current reaction |
| Share (10) | Canonical post link that requires login and rechecks access |
| Unavailable (11) | A single neutral "not available" outcome for deleted, revoked or never-authorized posts |
| Composer (12, F02) | Draft id, author audience default, linked attempt summary (event, value, penalty, source, PB flag, timestamp, revision), attachments, upload state per attachment, local save time |
| Link solve (13) | Recent attempts of the viewer's own sessions with event, value, penalty, date, PB flag and whether a video is already attached |
| Drafts (15) | Viewer's drafts with last edit time, kind, linked time, upload state, offline flag |
| What to share (F05) | Which optional fields exist for this attempt (scramble, method, cube model, Ao5, Ao12) and their values. All start unselected |
| Audience (F06) | Profile privacy, allowed audiences |
| Preview (F07) | Server-side validation result: badge eligibility, missing requirements, final audience, shared and private field lists |
| Video processing (F08) | Media state of the draft (uploading, processing, ready, failed) visible only to the author. Publish is enabled only when the media is ready |
| Post preview (23) | Same validation as F07 for text and media posts: final audience and post kind |
| Profile (16, 17, 18) | Display name, handle, avatar, bio, cover, follower and following counts, favorite events, WCA link state and id, best training time per event (if visible), official WCA bests with competition and date, posts and solve posts, viewer relationship (none, requested, following, follows you), privacy |
| Followers (19) | Followers page with search, pending requests count and first names |
| Saved (21) | Viewer's saved items with availability per item |
| Notifications (22) | Grouped requests; items for reactions, comments, replies, mentions, follows and new PBs, each with actor, target thumbnail if still authorized, and time |

## Backend dependencies for BE4

1. **Authorized upload** · Issue an upload ticket bound to the author and the draft. The founder set no product limit on duration or format for now; any technical safeguard must surface as a clear error. Report bytes received so the client can show real progress. Support resume or restart after interruption.
2. **Media processing state** · Pending, ready, failed, with a reason the client can show. Poster frame and duration on ready.
3. **Draft persistence** · Drafts belong to the author only. The Timer attempt stays private; the draft references an attempt revision.
4. **Publish once** · One idempotent publish operation that revalidates actor, audience, attempt revision, selected fields and media ownership, and computes badge eligibility on the server (SOCIAL-02, SOCIAL-03). A retry after timeout returns the same post.
5. **Ready media only** · Publish accepts only media that is ready and owned by the author. Media still uploading or processing belongs to the private draft. No post, badge, feed entry or notification exists before a successful publish (SOCIAL-02).
6. **Snapshot** · The post stores the shared values at publish time. Later edits to training do not change it.
7. **Source and provenance** · The server sets the source. Clients can never mark a result as WCA or official.
8. **Feeds** · Following in reverse chronological order. For you with simple, explainable rules and a reason string. Exclude content the viewer cannot see.
9. **Reactions, comments, saves** · One current reaction per member per post. One reply level. Saves private to the saver (SOCIAL-04).
10. **Revocation** · Removing a follower or changing audience removes access from feeds, notifications, hashtags, saves, nested fields and fresh signed URLs; old URLs expire quickly (SOCIAL-05, PROFILE-04, PROFILE-05).
11. **Unavailable outcome** · One response shape for deleted, revoked and unknown posts so access state does not leak.
12. **Notifications** · Events for reactions, comments, replies, mentions, follows, requests and PBs, with previews that respect current access.
13. **Rate limits** · On publish, comments and reactions, with an error the client can show.

## WEB4 acceptance criteria

Each item should be demonstrated in light and dark, at 390 px and 1280 px, with reduced motion on and off.

1. After a solve, the Timer offers **Compartilhar tempo** and nothing else is shared. Opening it creates a private draft prefilled with event, time, penalty and source, locked.
2. Going offline in the composer keeps the draft. **Publicar** becomes **Aguardando conexão**. Reconnecting does not publish; the member publishes explicitly (SOCIAL-01).
3. The composer shows the three Solve requirements. A DNF with video qualifies. A solve without a ready video publishes as a standard post with a time card and no badge, and the preview says so (SOCIAL-02).
4. Video uploads while the member edits, with real progress, cancel, failure, **Tentar de novo** and **Remover**. A failure never deletes the draft.
5. Optional fields start unchecked. Notes and session history are not offered. The preview lists shared and private fields.
6. Audience offers **Todos os membros** and **Seguidores aprovados** as radio rows, defaulting to the profile setting (private profile: approved followers; public profile: all members).
7. No post, with or without a linked solve, is published without the preview. **Publicar** in the preview creates exactly one post, even after a timeout and retry (SOCIAL-03).
8. While media uploads or processes, the member stays in the private draft or preview and **Publicar** reads **Aguardando o vídeo**. Test upload failure, cancellation, reconnect during processing and a duplicate publish retry: none of them creates a post, badge or notification before one successful publish.
9. The feed renders text, video, lesson, solve and time-card posts with one post component, Seguindo and Para você tabs, skeleton, empty and offline states.
10. Video autoplays muted under the visibility rules, one at a time, with a global sound toggle.
11. Tap likes, long-press opens reactions, choosing again replaces, tapping the active reaction removes. Only the post author can open the list of who reacted. Replies render one level deep. Saves are private (SOCIAL-04).
12. Removing a follower shows the confirmation, and that member loses the post in every surface listed in SOCIAL-05, including saved items, which drop out of the list on refresh. An old link opens the unavailable screen (13).
13. Deleted, revoked and unknown posts show the same unavailable screen.
14. Closing the composer with changes asks to save or discard. Drafts are listed and resumable.
15. No time on any social screen uses a decimal comma (UI-01). No generic select appears (UI-04).
16. Screen readers announce the post summary, badge and action states described in [interactions](interactions.md#accessibility).

## MVP and later

| MVP (BE4 and WEB4) | Later |
| --- | --- |
| Feed C with Seguindo and Para você | Immersive video mode (direction A) |
| Solve post S-A, details sheet | Full-screen player with lower third (direction S-B) |
| Composer K-A for text, video, linked solve, lesson attachment | Image export of a solve card; session summary posts; polls |
| Timer to post flow with all alternate states | Scheduled posts, multiple videos, video trimming in app |
| Reactions, one-level replies, saves, share link | Reposts, quotes, stories, livestreams (deferred by the PRD) |
| Follow requests, remove follower, unavailable state | Close-friends lists, muted words |
| Notifications for social events and PBs | Push notifications, email digests |
| Profile with posts, solves, training, WCA tabs and private saves | Compact activity list in the Treino tab (direction B) |
| Header inbox entry in the frontend now, connected when B4 messaging ships | Group chat and attachments in messages |
