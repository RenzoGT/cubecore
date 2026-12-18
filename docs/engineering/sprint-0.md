# Sprint 0 · Development handoff

Use the [delivery harness](../harness/README.md) for current assignments, task dependencies and review status. This page records the starting baseline.

18 December 2026 · [Feature contracts](../../specs/README.md) · [Decision log](../adr/README.md) · [Two-week proposal](beta.md)

**Ready to start local development.** The first visible milestone is a member who signs in, practices offline and chooses whether to share a video. A separate member must lose access after the author removes them. Keep one reviewed 3×3 lesson throughout the demonstration.

## What existed at the start of Sprint 0

| Area | Available | Evidence still needed |
| --- | --- | --- |
| Repository | [Setup and commands](../../README.md), JS workspaces, local Compose file, [CI definition](../../.github/workflows/ci.yml) | First hosted CI run, Go module and migration checks |
| Design | [Light and dark components, tokens and editable file](../design/system/README.md), [interactive rounded cube](../design/cube-3d/index.html) | Responsive app screens, device input and accessibility checks |
| Application | Next.js starter and NestJS starter. [Six feature specs](../../specs/README.md) describe intended behavior | Every product flow still needs implementation and end-to-end testing |
| Backend | [Go boundaries and transition](../architecture/backend.md), [PostgreSQL model](../database/domain.md), [login options](../../specs/authentication/README.md) | Schema, migrations, permission tests and credential trial |
| Operations | [Three hosting options](../infrastructure/hosting.md) and [costs across nine scenarios](../infrastructure/costs.md) | Capacity test, private playback, restore drill and actual vendor selection |

## First implementation sequence

1. **Bootstrap API and persistence.** Create the separate Go module and disposable database. Start with one migration and a protected current-member query. Keep Nest running independently. Test clean schema generation, readiness, rollback and denied anonymous access against API-01, API-02 and API-08 in the [backend plan](../architecture/backend.md).
2. **Prove the identity boundary.** Start with a local mailbox and deterministic credential adapter. Exercise [AUTH-01 through AUTH-08](../../specs/authentication/README.md) and [PROFILE-01 through PROFILE-06](../../specs/profiles/README.md) with two members and an unrelated viewer. Require AUTH-09 before selecting a live provider.
3. **Make training durable.** Reproduce the [worker experiment](../research/feasibility.md) in Next.js. Run [timer cases](../../specs/timer/README.md) on desktop and phone, including a cold offline restart, five attempts, lost acknowledgement and account switch.
4. **Connect sharing and learning.** Apply the [social privacy rules](../../specs/social/README.md) to the draft, upload, feed, comments and revocation. Open one [reviewed lesson](../../specs/learning/README.md) from the post and return to practice. Private messaging remains in MVP scope with contact and moderation checks.
5. **Prove WCA attribution.** Start [WCA access and import checks](../../specs/wca/README.md) alongside the first step. Test provider failure and a corrected result. Keep development fixtures labeled until a real account link and dated import work.

Provider setup can proceed independently of local development. Before inviting external testers, verify credential recovery, device privacy, media access, moderation, age policy, backup recovery and spend limits. No paid service is selected.

## Reading validation results

Run `pnpm verify` from the root and `docker compose config --quiet` for Compose. The [checker](../../scripts/check-specs.mjs) inspects Markdown and JSON, including acceptance IDs in feature tables. It skips external URLs and anchor validation. The [Sune test](../../scripts/sune.test.mjs) checks 54 facelets across eight reference states independently of the renderer. The current HTTP tests cover the Nest starter. None of these checks demonstrates a working product journey, a running database or live WCA OAuth.

For each implemented case, record its ID, test command, environment, observed result and any remaining device or provider gap in the change review.
