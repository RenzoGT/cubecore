# CubeCore delivery harness

**Current checkpoint · Sprint 0 prepared. Sprint 1 has two ready tasks and no implementation in progress.** The [roadmap](roadmap.md) covers the demo, web beta, full MVP and mobile handoff. The [board](#delivery-board) is the shared record of what is actually underway.

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Codex · coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Opus 5.5 · backend | Open [O1](opus.md#o1--go-service-and-first-contract) | Go, GraphQL schema, PostgreSQL migrations, authorization, durable writes and provider adapters |
| Sol 6.2 · product client | Open [S1](sol.md#s1--web-foundations) | Next.js, design system, bilingual UI, timer, offline persistence, 3D and client tests |

These assignments are the proposed work split. Renzo hands work to each executor. A ready task is available to start. No running agent, new chat or deployment is implied by this document.

Read [working rules](../../AGENTS.md), the assigned packet, [shared boundaries](contracts.md) and the relevant [acceptance cases](../../specs/README.md). The [product specification](../product/prd.md) owns user behavior. The [decisions](../adr/README.md) distinguish chosen directions from trials. If these disagree, send the coordinator the conflict and continue independent work. Never resolve an open product decision silently.

## Delivery board

The coordinator updates this table after receiving a start, block, review or acceptance report. Use Ready, Waiting, Active, Blocked, Review or Accepted. Record the actual branch and commit when work begins and attach the evidence on acceptance. Do not claim a test case solely because its ID appears in a packet.

| ID | Executor | Deliverable | Starts after | State | Revision or evidence |
| --- | --- | --- | --- | --- | --- |
| O1 | Opus | Go service, disposable DB and protected viewer contract | Baseline | Ready | — |
| S1 | Sol | Themes, accessible app shell and closed sign-in gate | Baseline | Ready | — |
| O2 | Opus | Local identity, sessions and private relationships | O1 | Waiting | — |
| S2 | Sol | Login, account switching and privacy screens | S1, O1 contract | Waiting | — |
| S3 | Sol | Local 3×3 engine, offline shell and pending records | S1, training contract agreed | Waiting | — |
| O3 | Opus | Account-scoped sync, revisions and replay | O2 | Waiting | — |
| G1 | Codex | Review integrated login and five offline solves | O2, S2, S3, O3 | Waiting | — |
| O4 | Opus | Authorized media, posts, feeds and revocation | G1 | Waiting | — |
| S4 | Sol | Draft, video composer, Following and interactions | G1, O4 contract | Waiting | — |
| O5 | Opus | Reviewed lesson projection and WCA source adapter | O2, scheduling after O4 for demo | Waiting | — |
| S5 | Sol | Sune lesson, practice return and WCA presentation | S4, O5 contract | Waiting | — |
| G2 | Codex | Review connected demo and identify release blockers | O4, S4, O5, S5 | Waiting | — |

A contract can be reviewed before its implementation. Sol may use explicit test fixtures until the matching service is integrated. The coordinator tracks WCA registration requirements, video limits and identity quotas from day one, without making a live provider a dependency of O1 or S1.

## Handoff messages

Copy one complete prompt per executor. Both start from [RenzoGT/cubecore on codex/sprint-0-harness](https://github.com/RenzoGT/cubecore/tree/codex/sprint-0-harness) in separate checkouts. The original Windows checkout contains local work and stays with the coordinator.

| Copy this prompt | Task branch | First delivery |
| --- | --- | --- |
| [Opus 5.5 · O1](prompts/opus-o1.md) | `codex/o1-go-bootstrap` | Protected viewer contract and independent Go service |
| [Sol 6.2 · S1](prompts/sol-s1.md) | `codex/s1-web-foundations` | Sign-in entry and accessible components in both themes |

Use the [review template](review.md#executor-report) for every handoff. The coordinator releases the next task as soon as its dependencies are satisfied.
