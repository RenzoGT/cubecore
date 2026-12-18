# CubeCore delivery harness

**Current checkpoint · WEB1 and the WEB2 client preview are on main.** [WEB2-UI PR #4](https://github.com/RenzoGT/cubecore/pull/4) awaits [four preview corrections](reviews/web2-ui.md#handoff). [BE1 PR #2](https://github.com/RenzoGT/cubecore/pull/2) awaits [database corrections](reviews/be1-web1.md#backend-corrections). Live identity and authorization still require BE2. See the [roadmap](roadmap.md).

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Backend | Open [BE1](backend.md#be1--go-service-and-first-contract) | Go, GraphQL schema, PostgreSQL migrations, authorization, durable writes and provider adapters |
| Web | Open [WEB2-UI corrections](reviews/web2-ui.md#handoff) | Next.js, design system, bilingual UI, timer, offline persistence, 3D and client tests |

Task IDs follow the work. BE identifies backend tasks, WEB identifies client tasks and G identifies integration reviews. Renzo can reassign a role without changing the task, its branch or its acceptance criteria.

Read [working rules](../../AGENTS.md), the assigned packet, [shared boundaries](contracts.md) and the relevant [acceptance cases](../../specs/README.md). The [product specification](../product/prd.md) owns user behavior. The [decisions](../adr/README.md) distinguish chosen directions from trials. If these disagree, send the coordinator the conflict and continue independent work. Never resolve an open product decision silently.

## Delivery board

The coordinator updates this table after receiving a start, block, review or acceptance report. Use Ready, Waiting, Active, Blocked, Review or Accepted. Record the actual branch and commit when work begins and attach the evidence on acceptance. Do not claim a test case solely because its ID appears in a packet.

| ID | Executor | Deliverable | Starts after | State | Revision or evidence |
| --- | --- | --- | --- | --- | --- |
| BE1 | Backend | Go service, disposable DB and protected viewer contract | Baseline | Review | [PR #2](https://github.com/RenzoGT/cubecore/pull/2) · [feat/go-bootstrap · bcd5842](reviews/be1-web1.md#backend-corrections) · Fix database ownership and readiness. Viewer contract `be1-viewer-1` reviewed |
| WEB1 | Web | Themes, accessible app shell and closed sign-in gate | Baseline | Accepted | [feat/web-foundations · a758388](reviews/be1-web1.md#web-retest) · All five browser groups passed on Windows |
| BE2 | Backend | Local identity, sessions and private relationships | BE1 | Waiting | — |
| WEB2 | Web | Fixture-backed login, account switching and privacy screens | WEB1, BE1 contract | Accepted | [PR #1](https://github.com/RenzoGT/cubecore/pull/1) · [714f262 retest](reviews/web2.md) · Live checks remain with BE2 and G1 |
| WEB2-UI | Web | Apply approved Three faces screens to existing client and previews | WEB2 preview | Review | [PR #4](https://github.com/RenzoGT/cubecore/pull/4) · [feat/web-visual-refresh · a24d67a](reviews/web2-ui.md) · Correct feed access, draft identity, cube keyboard input and scroll position |
| WEB3 | Web | Local 3×3 engine, offline shell and pending records | WEB1, training contract agreed | Waiting | — |
| BE3 | Backend | Account-scoped sync, revisions and replay | BE2 | Waiting | — |
| G1 | Coordinator | Review integrated login and five offline solves | BE2, WEB2, WEB3, BE3 | Waiting | — |
| BE4 | Backend | Authorized media, posts, feeds and revocation | G1 | Waiting | — |
| WEB4 | Web | Draft, video composer, Following and interactions | G1, BE4 contract | Waiting | — |
| BE5 | Backend | Reviewed lesson projection and WCA source adapter | BE2, scheduling after BE4 for demo | Waiting | — |
| WEB5 | Web | Sune lesson, practice return and WCA presentation | WEB4, BE5 contract | Waiting | — |
| G2 | Coordinator | Review connected demo and identify release blockers | BE4, WEB4, BE5, WEB5 | Waiting | — |

A contract can be reviewed before its implementation. The web team may use explicit test fixtures until the matching service is integrated. The coordinator tracks WCA registration requirements, video limits and identity quotas from day one, without making a live provider a dependency of BE1 or WEB1.

## Handoff messages

Use separate checkouts. Read the current instructions on `origin/main`. Resume BE1 and WEB2-UI on their respective existing branches. The coordinator opens a draft PR for each submitted branch, verifies the current revision and merges after approval.

| Copy this prompt | Task branch | First delivery |
| --- | --- | --- |
| [Backend · BE1 corrections](reviews/be1-web1.md#backend-corrections) | `feat/go-bootstrap` | Reject foreign schemas and verify readiness |
| [Web · WEB2-UI corrections](reviews/web2-ui.md#handoff) | `feat/web-visual-refresh` | Reproduce and fix the four issues in draft PR #4 |

Use the [review template](review.md#executor-report) for every handoff. The coordinator releases the next task as soon as its dependencies are satisfied.
