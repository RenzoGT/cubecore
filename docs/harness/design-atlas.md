# OpenPencil product atlas

[Dispatch](parallel.md) · [Product](../product/prd.md) · [Backlog](roadmap.md) · [Acceptance](../../specs/README.md) · [Studio](../design/studio/README.md) · [Social](../design/social/README.md)

Studio covers 16 mobile references. Social covers 35 views in both themes with overlap. Neither is an exhaustive inventory. Use this checklist to discover missing surfaces. Do not count reused states or themes as different destinations. Resolve behavior from the specifications and flag undecided policy for founder review.

## Coverage by journey

| Group | Views, overlays and important branches |
| --- | --- |
| Shell | Launch, navigation and return paths, deep links, offline lock, session loss, forbidden, removed, unavailable, update, retry, support and feedback |
| Access | Google, Apple, password, provider cancellation or failure, signup, verification and resend, age and consent, handle, interests, recovery, reset, duplicate and linking conflict |
| Home | Following and For You, pull to refresh, pagination, post variants, media viewer, reactions, comments and replies, save, links, reports, block, edit and delete |
| Create | Timer to private draft, drafts list, text, photo, video, upload, processing, retry, caption, mentions, hashtags, feedback, optional time or session card, audience, preview, explicit publish and recovery |
| Explore | User and tag search, results and filters, popular and recent, community list, detail and membership, official versus unofficial indicators |
| Inbox | Activity categories and destinations, requests, direct conversations, compose, delivery failure, limits, blocked, report, safety and moderation review path |
| Profile | Self, other, private, follow request, followers and following, approvals and removal, posts, solves, stats, WCA, badges, editing, equipment, goals, progress and optional streaks |
| Timer | Event and session selection, scramble and diagram, inspection, hold, running, stop, save, retry, penalties, manual time, notes, repeat, PB, history, detail, deletion and share |
| Statistics | Session summary, rolling averages, records, charts, filters, insufficient data, special event units, import preview and conflicts, export and backup |
| Learn | Beginner path, CFOP, library, methods, case detail, Sune player, notation, alternatives, recognition, finger tricks, fallback, practice, trainer, review, favorites, tutorials and progress |
| WCA | Link, consent, no ID, conflicts, disconnect, results, history, rankings, competition calendar and detail, news, provenance, last refresh and stale data |
| Settings | Index and every detail below, save, cancel, validation, confirmation, unsaved changes, failure and reauthentication |

## Settings inventory

- Account and security. Profile, handle, credentials, connected Google, Apple and WCA identities, recovery, sessions, sign out, unsynced work, deletion and retention.
- Privacy and safety. Profile and training audiences, charts, PBs, sessions, goals, follow requests, blocked members, messaging permissions, reports and contact safeguards.
- Experience. Language, System by default with Light fallback, explicit Light and Dark, reduced motion and accessibility. Only settings exposes theme selection.
- Training. Preferred event, equipment per event, inspection, timer options, history, import, export, backup, local storage, offline enrollment, pending sync, conflict resolution and retry.
- Learning and progress. Method, practice preferences, goals, optional streaks and visibility. Distinguish lesson controls from persisted preferences.
- Notifications, support and legal. In-app categories, help, feedback, policies, age and consent. Flag proposed controls without a contract. Do not assume push or email digests.

## Completion evidence

Produce a traceable row per destination, sheet, dialog, setting and meaningful state with ID, source, scope, entry, exit, constraints, editable frame and review status. Mark approved, proposed, deferred and unresolved separately. Include a control's default, options, persistence scope and failure behavior where known. Cross-check every acceptance ID and B1–B8. Do not silently add deferred features to MVP.

Design mobile first now. Founder installation and device acceptance move to roughly 80–90% MVP readiness, judged by usable integrated journeys. This is a target window, not a measured current percentage. Preserve the approved references. Submit review batches with editable files, previews, navigation map and an explicit gaps list before UI implementation of new journeys.
