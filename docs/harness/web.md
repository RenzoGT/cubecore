# Web client work packets

**Design exploration** · [Mobile study and OpenPencil boards](../design/studio/README.md) are available for founder review. Keep the active WEB2 correction scope unchanged. Adoption of the layouts is pending.

Use the [current board](README.md#delivery-board) for task status. Read the [shared boundaries](contracts.md) and [report format](review.md#executor-report). Work in `apps/web/` and `packages/ui/`. Coordinate any dependency or root configuration change first so the shared lockfile stays consistent.

## WEB1 · Web foundations

**Accepted** · [Windows retest](reviews/be1-web1.md#web-retest) · [Design system](../design/system/README.md) · [Tokens](../design/system/tokens.json) · [Identity](../design/identity.md)

- Replace the starter view with a bilingual, accessible sign-in entry and reusable surfaces. Define semantic theme and motion tokens, type, focus rings, spacing and touch targets. Preserve Three faces and its yellow, orange and blue mark. Support English and Brazilian Portuguese.
- Build the mobile and desktop navigation, centered Following and For you group, one post, time-source and Solve badges, confirmation dialog, offline and upload states as components. Review in a test gallery or isolated preview. No production gallery, fake login or public feed. The initial route stays closed without a valid session.
- Test form labels, keyboard order, visible focus, contrast, disabled states, 200% text, reduced motion and a 320 px viewport. Check both themes with long Portuguese text. Avoid fixed coordinates from the editable file. Keep instructional cube colors independent of UI themes.
- Return light and dark captures at phone and desktop widths, test commands, component locations and the minimum data needed from BE1. Demonstrate that direct navigation cannot reveal a member or a post. Treat PROFILE-06 as partial until live identity and authorization exist.
- Run the relevant web and UI checks plus `pnpm verify`. Report any difference between the tested branch and a checkout containing local Prisma work. Do not implement server logic or pick a credential vendor.

## WEB2 · Sign-in and private profiles

**Review** · Resume `feat/web-auth-profiles` using the [correction handoff](reviews/web2.md#handoff). The [original packet](prompts/web2.md) defines the fixture scope for `be1-viewer-1`. Session exchange, refresh and live authorization require the BE2 contract.

After WEB1 and the BE1 contract, consume the reviewed operation types. Build verification, challenge, expiration, recovery, sign-out and safe destination restore. Implement follow requests, approvals and privacy settings. Handle HTTP and GraphQL errors, token renewal and logout without exposing cached data. Exercise [AUTH-01 through AUTH-08](../../specs/authentication/README.md) and [PROFILE-01 through PROFILE-06](../../specs/profiles/README.md) with fixtures first, then with BE2. Distinguish which tests require the backend or a real provider.

## WEB3 · Timer and offline storage

After WEB1 and the agreed attempt shape, separate measurement, scoring, rendering and storage. Reproduce the [scramble worker experiment](../research/feasibility.md) inside Next. Test Space and touch, inspection boundaries, interruption, raw time, +2, DNF, Ao5, multiple sessions, manual entry and deletion. Persist attempts and pending operations in one account-scoped transaction. Check cold restart offline, worker availability, storage failure, account switching and replay with BE3.

Use [TIMER-01 through TIMER-07](../../specs/timer/README.md) and the [scoring vectors](../architecture/timer.md). Return the five-attempt evidence for G1. Schedule TIMER-08 with import/export in the beta. Do not show offline readiness until assets and persistence are verified.

## WEB4 · From timer to feed

After G1 and the BE4 contract, implement a private draft, explicit publication preview, video attachment, upload retry and the Following experience. Show one post model. Explain which data is shared and keep session details private. Test [SOCIAL-01 through SOCIAL-05](../../specs/social/README.md), revocation, reactions, comment and save. Verify empty and failure states with keyboard and touch.

## WEB5 · Practice and provenance

After WEB4 and the BE5 contract, connect the [rounded prototype](../design/cube-3d/README.md) to one reviewed lesson. Check all [LEARN cases](../../specs/learning/README.md) including 54 stickers at eight boundaries, backwards stepping, 2D fallback, reduced motion, drill separation and authorized return. Implement optional WCA linking from settings, source/date display, consent denial and stale-data states against the [WCA cases](../../specs/wca/README.md). Return the full G2 recording or equivalent sanitized evidence.
