# Design handoff · Social experience for BE4 and WEB4

[Design package](../design/social/README.md) · [Decisions](../design/social/decisions.md) · [Implementation notes](../design/social/implementation.md) · [Delivery board](README.md)

**Status · Proposal awaiting founder review.** This handoff does not change the delivery board. The coordinator decides whether and when it enters the BE4 and WEB4 packets. Until the founder accepts it, the [approved Studio](../design/studio/README.md) remains the visual reference and this package is input for planning.

## What the package contains

- An editable OpenPencil document with five pages: explorations, components, 35 light screens, the same 35 in dark, and flows with navigation. If the `.fig` is missing, regenerate it from the [source scripts](../design/social/source/README.md).
- PNG exports of every screen, exploration, component board and flow.
- Decisions with alternatives, the recommended direction and open questions.
- Data needed per screen, backend dependencies, WEB4 acceptance criteria and the MVP split.

## Recommended direction

| Area | Recommendation |
| --- | --- |
| Feed | C · Equilíbrio, the approved anatomy with a result strip below the media |
| Solve post | S-A · result strip, details sheet that separates Timer, video and WCA |
| Composer | K-A · one composer for every post kind, choices in sheets, preview required for a linked solve |
| Timer to post | Ten explicit steps with offline, upload failure, no video, discard and draft recovery states |
| Navigation | Five-item bottom bar unchanged. Criar, Notificações and Mensagens in the Home header |

## For the BE4 executor

Read [implementation.md](../design/social/implementation.md#backend-dependencies-for-be4). The design depends on authorized upload with real progress, media processing states, author-only drafts, an idempotent publish that computes badge eligibility on the server, publish only with ready owned media, post snapshots, server-set provenance, revocation across every surface, a single unavailable outcome and rate limits. The client never submits a publish for media that is still uploading or processing. Agree operation shapes with WEB4 as the [contracts boundary](contracts.md) describes. The design does not define GraphQL names.

## For the WEB4 executor

Use the light and dark screens as the reference for the social scope, in addition to the Studio. Map components to `packages/ui` before adding new ones; [components.md](../design/social/components.md) lists the sets and states. Implement the motion and accessibility rules in [interactions.md](../design/social/interactions.md). Demonstrate the [WEB4 acceptance criteria](../design/social/implementation.md#web4-acceptance-criteria) alongside SOCIAL-01 to SOCIAL-05.

**Future scope, not WEB4.** Image export (**Salvar imagem**, marked **Em breve** on [screen 10](../design/social/light/10-compartilhar.png)), session summary posts and polls come after WEB4. Implement the share sheet without the image action, or show it disabled with the same label.

## Founder decisions

Answered on 2026-12-20 and recorded in [decisions.md](../design/social/decisions.md#founder-answers--2026-12-20): a DNF with video can be a Solve, a time without video is a standard post with a time card, the default audience follows the profile setting, there is no product limit on video for now, For you takes only public posts, and the inbox icon appears in the frontend now and connects when messaging ships. The remaining four were also answered: image export and session summary posts come after WEB4, only the author sees who reacted, and caption and audience are editable after publishing while the solve snapshot is not.
