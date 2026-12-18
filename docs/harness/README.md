# CubeCore delivery harness

**Current checkpoint · BE1 and WEB1 require corrections on their existing branches.** Read the [first review and retest instructions](reviews/be1-web1.md) before starting more work. The [board](#delivery-board) records task status and the [roadmap](roadmap.md) covers the demo, web beta, full MVP and mobile handoff.

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Backend | Open [BE1](backend.md#be1--go-service-and-first-contract) | Go, GraphQL schema, PostgreSQL migrations, authorization, durable writes and provider adapters |
| Web | Open [WEB1](web.md#web1--web-foundations) | Next.js, design system, bilingual UI, timer, offline persistence, 3D and client tests |

Task IDs follow the work. BE identifies backend tasks, WEB identifies client tasks and G identifies integration reviews. Renzo can reassign a role without changing the task, its branch or its acceptance criteria.

Read [working rules](../../AGENTS.md), the assigned packet, [shared boundaries](contracts.md) and the relevant [acceptance cases](../../specs/README.md). The [product specification](../product/prd.md) owns user behavior. The [decisions](../adr/README.md) distinguish chosen directions from trials. If these disagree, send the coordinator the conflict and continue independent work. Never resolve an open product decision silently.

## Delivery board

The coordinator updates this table after receiving a start, block, review or acceptance report. Use Ready, Waiting, Active, Blocked, Review or Accepted. Record the actual branch and commit when work begins and attach the evidence on acceptance. Do not claim a test case solely because its ID appears in a packet.

| ID | Executor | Deliverable | Starts after | State | Revision or evidence |
| --- | --- | --- | --- | --- | --- |
| BE1 | Backend | Go service, disposable DB and protected viewer contract | Baseline | Review | [feat/go-bootstrap · bcd5842](reviews/be1-web1.md#backend-corrections) · Fix database ownership and readiness. Viewer contract `be1-viewer-1` reviewed |
| WEB1 | Web | Themes, accessible app shell and closed sign-in gate | Baseline | Review | [feat/web-foundations · 079fb6c](reviews/be1-web1.md#web-correction) · Fix the Windows gallery runner |
| BE2 | Backend | Local identity, sessions and private relationships | BE1 | Waiting | — |
| WEB2 | Web | Login, account switching and privacy screens | WEB1, BE1 contract | Waiting | — |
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

Copy one complete prompt per executor. Both start from [RenzoGT/cubecore on planning/sprint-0-harness](https://github.com/RenzoGT/cubecore/tree/planning/sprint-0-harness) in separate checkouts. The original Windows checkout contains local work and stays with the coordinator.

| Copy this prompt | Task branch | First delivery |
| --- | --- | --- |
| [Backend · BE1](prompts/backend.md) | `feat/go-bootstrap` | Protected viewer contract and independent Go service |
| [Web · WEB1](prompts/web.md) | `feat/web-foundations` | Sign-in entry and accessible components in both themes |

Use the [review template](review.md#executor-report) for every handoff. The coordinator releases the next task as soon as its dependencies are satisfied.
