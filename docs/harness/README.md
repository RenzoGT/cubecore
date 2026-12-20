# CubeCore delivery harness

**Next · BE4 contract review and motion planning.** [WEB4-DRAFT](reviews/web4-draft.md) is accepted. Review [posts-v1](posts-v1/README.md) and the [video comparison](../infrastructure/video-beta.md) before binding WEB4. [G1](reviews/be3-web3-int.md) live providers and physical devices remain open.

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Backend | Review [BE4](backend.md#be4--private-media-and-posts) | Propose SDL and private media lifecycle |
| Web | [WEB4](web.md#web4--from-timer-to-feed) | Use the [social](design-social.md) and [motion](design-motion.md) references. Await BE4 SDL for integration |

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
| WEB3 | Web | Local 3×3 engine, offline shell and pending records | WEB1, training-v1 | Accepted | [PR #11](https://github.com/RenzoGT/cubecore/pull/11) · [5d0ad94 retest](reviews/web3.md#retest) · Fixture identity and sync peer. Real BE2 adapter, BE3 sync and G1 pending |
| BE3 | Backend | Account-scoped sync, revisions and replay | BE2 | Accepted | [PR #17](https://github.com/RenzoGT/cubecore/pull/17) · [3c11b8e retest](reviews/be3-web3-int.md#be3-retest-at-3c11b8e) · Contract `be3-training-2` |
| WEB3-INT | Web | Connect sessions, grants and training, apply UI-01–04 | BE2, WEB3 | Accepted | [PR #18](https://github.com/RenzoGT/cubecore/pull/18) · [96c89d5 retest](reviews/be3-web3-int.md#web3-int-retest-at-96c89d5) · Writes need the `be3-training-2` build setting |
| G1 | Coordinator | Review integrated login and five offline solves | BE3, WEB3-INT | Accepted | [G1 record](reviews/be3-web3-int.md#g1) on main `79e6e4f` · Real Go and PostgreSQL with synthetic providers. Physical devices and live providers pending |
| WEB4-DRAFT | Web | Private draft storage and preview projection | G1 | Accepted | [PR #24](https://github.com/RenzoGT/cubecore/pull/24) · [Review](reviews/web4-draft.md) |
| BE4 | Backend | Authorized media, posts, feeds and revocation | G1 | Waiting | — |
| DESIGN-SOCIAL | Design | Social screens and motion references | G1 | Accepted | [PR #22](https://github.com/RenzoGT/cubecore/pull/22) · [Retest](reviews/social-motion.md) |
| WEB4 | Web | Draft, video composer, Following and interactions | WEB4-DRAFT, reviewed BE4 contract and visual handoff | Waiting | — |
| BE5 | Backend | Reviewed lesson projection and WCA source adapter | BE2, scheduling after BE4 for demo | Waiting | — |
| WEB5 | Web | Sune lesson, practice return and WCA presentation | WEB4, BE5 contract | Waiting | — |
| G2 | Coordinator | Review connected demo and identify release blockers | BE4, WEB4, BE5, WEB5 | Waiting | — |

A contract can be reviewed before its implementation. The web team may use explicit test fixtures until the matching service is integrated. The coordinator tracks WCA registration requirements, video limits and identity quotas from day one, without making a live provider a dependency of BE1 or WEB1.

## Handoff messages

[WEB4-DRAFT](prompts/web4-draft.md) is archived. [Design retest](reviews/social-motion.md) passed. Motion prototypes are references for implementation. Full WEB4 consumes the reviewed draft library, approved social design and BE4 SDL. The [roadmap](roadmap.md) tracks later work. Use the [review template](review.md#executor-report).
