# CubeCore delivery harness

**BE2 accepted · WEB3 changes requested.** [BE2](reviews/be2.md) merged in [PR #10](https://github.com/RenzoGT/cubecore/pull/10). [WEB3](reviews/web3.md) passed its functional suites and returns to the web executor for the approved Timer layout in [PR #11](https://github.com/RenzoGT/cubecore/pull/11). BE3 can be released next. The first live five-attempt check requires BE3 and G1. See the [roadmap](roadmap.md).

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Backend | Open [BE2](prompts/be2.md) | Go, GraphQL schema, PostgreSQL migrations, authorization, durable writes and provider adapters |
| Web | Open [WEB3](prompts/web3.md) | Next.js, design system, bilingual UI, timer, offline persistence, 3D and client tests |

Task IDs follow the work. BE identifies backend tasks, WEB identifies client tasks and G identifies integration reviews. Renzo can reassign a role without changing the task, its branch or its acceptance criteria.

Read [working rules](../../AGENTS.md), the assigned packet, [shared boundaries](contracts.md) and the relevant [acceptance cases](../../specs/README.md). The [product specification](../product/prd.md) owns user behavior. The [decisions](../adr/README.md) distinguish chosen directions from trials. If these disagree, send the coordinator the conflict and continue independent work. Never resolve an open product decision silently.

## Delivery board

The coordinator updates this table after receiving a start, block, review or acceptance report. Use Ready, Waiting, Active, Blocked, Review or Accepted. Record the actual branch and commit when work begins and attach the evidence on acceptance. Do not claim a test case solely because its ID appears in a packet.

| ID | Executor | Deliverable | Starts after | State | Revision or evidence |
| --- | --- | --- | --- | --- | --- |
| BE1 | Backend | Go service, disposable DB and protected viewer contract | Baseline | Accepted | [PR #2](https://github.com/RenzoGT/cubecore/pull/2) · [fab4665 retest](reviews/be1-retest.md#acceptance) · Protected viewer contract `be1-viewer-1` |
| WEB1 | Web | Themes, accessible app shell and closed sign-in gate | Baseline | Accepted | [feat/web-foundations · a758388](reviews/be1-web1.md#web-retest) · All five browser groups passed on Windows |
| BE2 | Backend | Local identity, sessions and private relationships | BE1 | Accepted | [PR #10](https://github.com/RenzoGT/cubecore/pull/10) · [8aa9900 review](reviews/be2.md) · Contract `be2-identity-1`. AUTH-09 and live provider pending |
| WEB2 | Web | Fixture-backed login, account switching and privacy screens | WEB1, BE1 contract | Accepted | [PR #1](https://github.com/RenzoGT/cubecore/pull/1) · [714f262 retest](reviews/web2.md) · Live checks remain with BE2 and G1 |
| WEB2-UI | Web | Apply approved Three faces screens to existing client and previews | WEB2 preview | Accepted | [PR #4](https://github.com/RenzoGT/cubecore/pull/4) · [14ee865 retest](reviews/web2-ui.md#retest) · All four regressions passed. Live features remain with WEB3–WEB5 |
| WEB3 | Web | Local 3×3 engine, offline shell and pending records | WEB1, training-v1 | Blocked | [PR #11](https://github.com/RenzoGT/cubecore/pull/11) · [bc66417 review](reviews/web3.md#finding-v1--major--timer-screen-does-not-follow-the-approved-frame) · Functional suites passed. Correction V1 restores the approved Timer layout |
| BE3 | Backend | Account-scoped sync, revisions and replay | BE2 | Waiting | BE2 accepted. Packet not yet released. Implement [training-v1](training-v1/README.md) |
| G1 | Coordinator | Review integrated login and five offline solves | BE2, WEB2, WEB3, BE3 | Waiting | — |
| BE4 | Backend | Authorized media, posts, feeds and revocation | G1 | Waiting | — |
| WEB4 | Web | Draft, video composer, Following and interactions | G1, BE4 contract | Waiting | — |
| BE5 | Backend | Reviewed lesson projection and WCA source adapter | BE2, scheduling after BE4 for demo | Waiting | — |
| WEB5 | Web | Sune lesson, practice return and WCA presentation | WEB4, BE5 contract | Waiting | — |
| G2 | Coordinator | Review connected demo and identify release blockers | BE4, WEB4, BE5, WEB5 | Waiting | — |

A contract can be reviewed before its implementation. The web team may use explicit test fixtures until the matching service is integrated. The coordinator tracks WCA registration requirements, video limits and identity quotas from day one, without making a live provider a dependency of BE1 or WEB1.

## Handoff messages

Start both chats from the same fetched `origin/main` in separate checkouts. Record the base SHA. Neither branch depends on the other's work in progress. BE2 owns `services/api/`. WEB3 owns `apps/web/`, `packages/ui/` and only necessary matching web dependency changes in the pnpm lockfile. Review each PR independently. Verify the session and grant adapter against the accepted BE2 contract before connecting the real client. BE3 supplies server sync. G1 remains pending until the integrated journey passes.

| Work packet | Suggested branch | First delivery |
| --- | --- | --- |
| [Backend · BE2](prompts/be2.md) | `feat/identity-sessions` | Document session and enrollment examples, then implement identity and relationships |
| [Web · WEB3](prompts/web3.md) | `feat/offline-training` | Implement local timing, account isolation and the durable queue with test adapters |


Use the [review template](review.md#executor-report) for every handoff. The coordinator releases the next task as soon as its dependencies are satisfied.
