# CubeCore delivery harness

**Current checkpoint · WEB1 is on main.** WEB2 needs [privacy and verification corrections](reviews/web2.md). BE1 still needs its [database corrections](reviews/be1-web1.md#backend-corrections). Live integration waits for BE2. See the [board](#delivery-board) and [roadmap](roadmap.md).

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Backend | Open [BE1](backend.md#be1--go-service-and-first-contract) | Go, GraphQL schema, PostgreSQL migrations, authorization, durable writes and provider adapters |
| Web | Open [WEB2 corrections](reviews/web2.md#handoff) | Next.js, design system, bilingual UI, timer, offline persistence, 3D and client tests |

Task IDs follow the work. BE identifies backend tasks, WEB identifies client tasks and G identifies integration reviews. Renzo can reassign a role without changing the task, its branch or its acceptance criteria.

Read [working rules](../../AGENTS.md), the assigned packet, [shared boundaries](contracts.md) and the relevant [acceptance cases](../../specs/README.md). The [product specification](../product/prd.md) owns user behavior. The [decisions](../adr/README.md) distinguish chosen directions from trials. If these disagree, send the coordinator the conflict and continue independent work. Never resolve an open product decision silently.

## Delivery board

The coordinator updates this table after receiving a start, block, review or acceptance report. Use Ready, Waiting, Active, Blocked, Review or Accepted. Record the actual branch and commit when work begins and attach the evidence on acceptance. Do not claim a test case solely because its ID appears in a packet.

| ID | Executor | Deliverable | Starts after | State | Revision or evidence |
| --- | --- | --- | --- | --- | --- |
| BE1 | Backend | Go service, disposable DB and protected viewer contract | Baseline | Review | [feat/go-bootstrap · bcd5842](reviews/be1-web1.md#backend-corrections) · Fix database ownership and readiness. Viewer contract `be1-viewer-1` reviewed |
| WEB1 | Web | Themes, accessible app shell and closed sign-in gate | Baseline | Accepted | [feat/web-foundations · a758388](reviews/be1-web1.md#web-retest) · All five browser groups passed on Windows |
| BE2 | Backend | Local identity, sessions and private relationships | BE1 | Waiting | — |
| WEB2 | Web | Login, account switching and privacy screens | WEB1, BE1 contract | Review | [feat/web-auth-profiles · b5fda76](reviews/web2.md) · Fix stale privacy confirmation, challenge lock and keyboard focus. Live checks require BE2 |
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

Use separate checkouts. Read the current instructions on `origin/main` and resume each existing task branch. Keep unrelated local changes untouched.

| Copy this prompt | Task branch | First delivery |
| --- | --- | --- |
| [Backend · BE1 corrections](reviews/be1-web1.md#backend-corrections) | `feat/go-bootstrap` | Reject foreign schemas and verify readiness |
| [Web · WEB2 corrections](reviews/web2.md#handoff) | `feat/web-auth-profiles` | Cover edits after save and both resend outcomes |

Use the [review template](review.md#executor-report) for every handoff. The coordinator releases the next task as soon as its dependencies are satisfied.
