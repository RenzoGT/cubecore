# CubeCore delivery harness

**Next · [WEB4 parallel delivery](web4/README.md).** [DATA merged](https://github.com/RenzoGT/cubecore/pull/36). [B merged](https://github.com/RenzoGT/cubecore/pull/43). [A merged](https://github.com/RenzoGT/cubecore/pull/39). [C merged](https://github.com/RenzoGT/cubecore/pull/46). [Round handoff](round-handoff.md). [Parallel assignments and phone testing](parallel.md). [WEB-MOTION passed R2](reviews/web-motion-retest-2.md). [WEB4-INT #62](https://github.com/RenzoGT/cubecore/pull/62) is held at R5 pending joint review with #71. See [parallel follow-ups](round-handoff.md#web4-int-independent-review). Login #54 and the learn-v1 proposal #65 merged. Start the [parallel assignments](prompts/parallel-after-r5.md). [React Native](../adr/0007-mobile.md) is selected for Android and iOS.

[Atlas R2.1 technical review](reviews/atlas-r21.md) passed. Renzo approved the visual direction. [Atlas #53](https://github.com/RenzoGT/cubecore/pull/53) merged at e7d0f12. [WEB5 learning paths, direct algorithm lookup and motion checks](https://github.com/RenzoGT/cubecore/pull/61).

## Start here

| Role | First action | Responsibility |
| --- | --- | --- |
| Coordinator | Read the [review procedure](review.md) and confirm each executor's base revision | Own planning, scope, contracts, reviews, evidence, Git integration and release decisions with Renzo. Route implementation and fixes to the executors |
| Backend | [BE4 accepted](reviews/be4.md#retest-at-51a9109) | Review contract gaps without changing the wire underneath WEB4 |
| Web | [Choose one WEB4 assignment](web4/README.md) | Follow the [interface and ownership rules](web4/interfaces.md). Only A may merge e8b632c for refresh |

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
| BE4 | Backend | Authorized media, posts, feeds and revocation | G1 | Accepted | [PR #28](https://github.com/RenzoGT/cubecore/pull/28) · [51a9109 retest](reviews/be4.md#retest-at-51a9109) · Contract `be4-posts-1`. Synthetic media provider only |
| WEB-MOTION | Web | Shared motion, loaders and timer-safe integration | DESIGN-SOCIAL, WEB4-DRAFT | Accepted | [PR #30](https://github.com/RenzoGT/cubecore/pull/30) · [R2 at aec2c41](reviews/web-motion-retest-2.md) · Merged a31eb22. Two-tab sync conflict verified with synthetic peer |
| DESIGN-SOCIAL | Design | Social screens and motion references | G1 | Accepted | [PR #22](https://github.com/RenzoGT/cubecore/pull/22) · [Retest](reviews/social-motion.md) |
| WEB4-DATA | Web | GraphQL client, session and media transport | 488cbe3, approved BE4 and design | Accepted | [PR #36](https://github.com/RenzoGT/cubecore/pull/36) merged b65fa17 · [Retest #42](https://github.com/RenzoGT/cubecore/pull/42) · Lock performance deferred to INT |
| WEB4-A | Web | Feed, post detail and playback | 488cbe3, approved BE4 and design | Accepted | [PR #39](https://github.com/RenzoGT/cubecore/pull/39) merged 13ae4f7 · [R4 approval #49](https://github.com/RenzoGT/cubecore/pull/49) |
| WEB4-B | Web | Private drafts, video upload and publication | 488cbe3, approved BE4 and design | Accepted | [PR #43](https://github.com/RenzoGT/cubecore/pull/43) merged 330201e · [Retest #48](https://github.com/RenzoGT/cubecore/pull/48) at 78bdb4a · Mount in INT |
| WEB4-C | Web | Profiles, follows and interactions | 488cbe3, approved BE4 and design | Merged | [PR #46](https://github.com/RenzoGT/cubecore/pull/46) · [Review #47](https://github.com/RenzoGT/cubecore/pull/47) · [Retest #50](https://github.com/RenzoGT/cubecore/pull/50) · [R2 report #51](https://github.com/RenzoGT/cubecore/pull/51) · [R3 · P1 late profile writes](prompts/web4-c-fix-r3.md) |
| WEB4-INT | Web | Authenticated app integration and end-to-end proof | DATA, A, B, C and WEB-MOTION | Blocked | [Packet](prompts/web4-int.md) |
| WEB4 | Coordinator | Integrated social release | WEB4-INT | Waiting | [Acceptance matrix](web4/README.md#acceptance-and-risk) |
| BE5 | Backend | Learning catalog and WCA source adapter | BE2, BE4, #65 | Catalog A ready, WCA under review | [Assignments](prompts/parallel-after-r5.md) |
| WEB5 | Web | Trilhas and Algoritmos tabs, Sune, practice return and WCA presentation | WEB4, BE5 contract | Waiting | — |
| G2 | Coordinator | Review connected demo and identify release blockers | BE4, WEB4, BE5, WEB5 | Waiting | — |

A contract can be reviewed before its implementation. The web team may use explicit test fixtures until the matching service is integrated. The coordinator tracks WCA registration requirements, video limits and identity quotas from day one, without making a live provider a dependency of BE1 or WEB1.

## Handoff messages

Assign [DATA](prompts/web4-data.md), [A](prompts/web4-a.md), [B](prompts/web4-b.md) and [C](prompts/web4-c.md) separately. Hold [INT](prompts/web4-int.md) until the [handoff conditions](web4/README.md) pass. Use the [review template](review.md#executor-report).
