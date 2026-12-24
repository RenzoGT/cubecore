# Web client work packets

**Approved design** · Start with the [product atlas](../design/atlas/README.md). Include frame IDs and motion evidence in each handoff. Follow the [visual standard](../design/studio/frontend.md) and [16 reference screens in both themes](../design/studio/README.md) for all frontend work. Preserve the [WEB2-UI regression coverage](reviews/web2-ui.md#retest).

Use the [current board](README.md#delivery-board) for task status. Read the [shared boundaries](contracts.md) and [report format](review.md#executor-report). Work in `apps/web/` and `packages/ui/`. Coordinate any dependency or root configuration change first so the shared lockfile stays consistent.

## WEB1 · Web foundations

**Accepted** · [Windows retest](reviews/be1-web1.md#web-retest) · [Design system](../design/system/README.md) · [Tokens](../design/system/tokens.json) · [Identity](../design/identity.md)

- Replace the starter view with a bilingual, accessible sign-in entry and reusable surfaces. Define semantic theme and motion tokens, type, focus rings, spacing and touch targets. Preserve Three faces and its yellow, orange and blue mark. Support English and Brazilian Portuguese.
- Build the mobile and desktop navigation, centered Following and For you group, one post, time-source and Solve badges, confirmation dialog, offline and upload states as components. Review in a test gallery or isolated preview. No production gallery, fake login or public feed. The initial route stays closed without a valid session.
- Test form labels, keyboard order, visible focus, contrast, disabled states, 200% text, reduced motion and a 320 px viewport. Check both themes with long Portuguese text. Avoid fixed coordinates from the editable file. Keep instructional cube colors independent of UI themes.
- Return light and dark captures at phone and desktop widths, test commands, component locations and the minimum data needed from BE1. Demonstrate that direct navigation cannot reveal a member or a post. Treat PROFILE-06 as partial until live identity and authorization exist.
- Run the relevant web and UI checks plus `pnpm verify`. Report any difference between the tested branch and a checkout containing local Prisma work. Do not implement server logic or pick a credential vendor.

## WEB2 · Sign-in and private profiles

**Client preview accepted** · [PR #1](https://github.com/RenzoGT/cubecore/pull/1) includes the [reviewed corrections](reviews/web2.md). The [original packet](prompts/web2.md) defines the fixture scope for `be1-viewer-1`. Session exchange, refresh and live authorization require BE2.

After WEB1 and the BE1 contract, consume the reviewed operation types. Build verification, challenge, expiration, recovery, sign-out and safe destination restore. Implement follow requests, approvals and privacy settings. Handle HTTP and GraphQL errors, token renewal and logout without exposing cached data. Exercise [AUTH-01 through AUTH-08](../../specs/authentication/README.md) and [PROFILE-01 through PROFILE-06](../../specs/profiles/README.md) with fixtures first, then with BE2. Distinguish which tests require the backend or a real provider.

## WEB2-UI · Apply the approved frontend standard

**Accepted** · [PR #4](https://github.com/RenzoGT/cubecore/pull/4) passed the [retest](reviews/web2-ui.md#retest) against the [original visual scope](prompts/web2-ui.md). Live training, publishing and practice remain assigned to WEB3–WEB5.

## WEB3 · Timer and offline storage

**Accepted** · [PR #11](https://github.com/RenzoGT/cubecore/pull/11) · [5d0ad94 retest](reviews/web3.md#retest). The real BE2 session and grant adapter, BE3 sync and G1 remain. Use one canonical UUID installation per member and device with the [BE2 contract](../../services/api/docs/identity-contract.md).

Separate measurement, scoring, rendering and storage. Reproduce the [scramble worker experiment](../research/feasibility.md) inside Next. Test Space and touch, inspection boundaries, interruption, raw time, +2, DNF, Ao5, multiple sessions, manual entry and deletion. Persist attempts and pending operations in one account-scoped transaction. Check cold restart offline, worker availability, storage failure, account switching and replay with BE3.

Use [TIMER-01 through TIMER-07](../../specs/timer/README.md) and the [scoring vectors](../architecture/timer.md). Return the five-attempt evidence for G1. Schedule TIMER-08 with import/export in the beta. Do not show offline readiness until assets and persistence are verified.

## WEB3-INT · Connect identity and training

**Accepted** · [PR #18](https://github.com/RenzoGT/cubecore/pull/18) · [96c89d5 retest](reviews/be3-web3-int.md#web3-int-retest-at-96c89d5) · [G1](reviews/be3-web3-int.md#g1) · [BE2 review](reviews/be2.md#notes-for-integration) · [WEB3 review](reviews/web3.md#non-blocking-notes) · [UI rules](../design/studio/frontend.md#product-ui-rules)

1. Start from the same accepted main as BE3 in an independent checkout. Own web and shared UI only. Connect the existing sign-in, renewal, logout and enrollment flows to the [BE2 contract](../../services/api/docs/identity-contract.md). Keep the production gate closed without verified identity. Coordinate one renewal leader across tabs. Use a canonical installation UUID per member and device. Validate grant version, issuer, type, algorithm, signature, audience, key binding and scope before unlocking. Convert seconds to milliseconds once. Test expiry, account switches and stale replies.
2. Include UI-01 and UI-02 with the timer changes. Record Space and touch flows showing full-screen focus from the first inspection frame through arming and running. Verify no scramble or navigation appears between clocks, cancellation restores Ready, and skipping inspection enters focus at solve start. Apply UI-04 to preferences and training controls as they are touched. Implement UI-03 with the login screen as a separate visual commit. Finish the remaining UI-04 inventory before the next visual sign-off. Preserve the [accepted ready-state layout](reviews/web3.md#retest). Prune obsolete neutral asset caches only after the replacement is complete and timing is idle.
3. Use the [training-v1 examples](training-v1/README.md) until BE3 publishes reviewed operations. Then regenerate client bindings and connect the durable sync transport. Keep synthetic peers confined to tests. Confirm queue survival, idempotency, conflict recovery, same-owner reauthentication and two-device isolation. Record pending provider checks separately.
4. Run the existing WEB1, WEB2, WEB2-UI and training suites, training unit tests, contract vectors and pnpm verify. Attach the UI-01–04 evidence to the web review. G1 requires the [integrated journey](review.md#review-gates). A simulated server cannot prove durable synchronization. Track AUTH-09 separately for an authorized real provider and mail trial. Do not select a vendor, deploy or expose a test login.

## WEB4-DRAFT · Private local drafts

Use the [standalone packet](prompts/web4-draft.md) and [posts-v1](posts-v1/README.md). No visual or service dependency.

## WEB-MOTION · Shared motion and app integration

**Accepted in [PR #30](https://github.com/RenzoGT/cubecore/pull/30).** [Independent retest](reviews/web-motion-retest-2.md) · [Original packet](prompts/web-motion.md). WEB4-INT will connect social components currently exercised in fixtures.

## WEB4 · From timer to feed

[Parallel packets](web4/README.md) · [Interfaces](web4/interfaces.md). Start DATA, feed, composer and community independently. Only WEB4-INT mounts the features after motion acceptance.

Use the [social](design-social.md) and [motion](design-motion.md) handoffs. After BE4 schema review, integrate the draft library, explicit publication preview, video attachment, upload retry and the Following experience. Show one post model. Explain which data is shared and keep session details private. Test [SOCIAL-01 through SOCIAL-05](../../specs/social/README.md), revocation, reactions, comment and save. Verify empty and failure states with keyboard and touch.

## WEB5 · Practice and provenance

After WEB4 and the BE5 contract, connect the [rounded prototype](../design/cube-3d/README.md) to one reviewed lesson. Check all [LEARN cases](../../specs/learning/README.md) including 54 stickers at eight boundaries, backwards stepping, 2D fallback, reduced motion, drill separation and authorized return. Implement optional WCA linking from settings, source/date display, consent denial and stale-data states against the [WCA cases](../../specs/wca/README.md). Return the full G2 recording or equivalent sanitized evidence.
