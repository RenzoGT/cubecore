# CubeCore · Specification index

18 December 2026 · Brazilian web and PWA beta · Working language: English

**Start with the [product specification](product/prd.md) for decisions and the [first experience](architecture/overview.md) for the proposed implementation.** The research suggests testing whether a video can help another cuber practice a specific case, then return to the conversation. This is a hypothesis until members try it.

| Question | Read | Status |
| --- | --- | --- |
| Who implements each task? | [Delivery harness](harness/README.md) · [Roadmap and backlog](harness/roadmap.md) · [Review and versioning](harness/review.md) | Separate coordinator, backend and web roles |
| Where does development start? | [Delivery board](harness/README.md) · [Feature contracts](../specs/README.md) · [Decisions](adr/README.md) | [BE3](harness/backend.md#be3--durable-training-sync) and [WEB3-INT](harness/web.md#web3-int--connect-identity-and-training) can proceed in parallel |
| How will the API and database work? | [Go modules and GraphQL](architecture/backend.md) · [PostgreSQL model](database/domain.md) · [Authentication](../specs/authentication/README.md) | Architecture direction set, libraries and identity provider proposed |
| How much could hosting cost? | [Operations and recovery](infrastructure/hosting.md) · [Monthly costs](infrastructure/costs.md) | Three options, no purchase |
| What has the founder decided? | [Product v2](product/prd.md) | Agreed direction and labeled proposals |
| What exists already? | [11 products and a Brazilian study plan](research/product-landscape.md) | Public research, no interviews |
| What worked locally? | [Experiments, screenshots and WCA probes](research/feasibility.md) | Measured on one Windows environment |
| How do the parts fit? | [Feed → Learn → practice → share](architecture/overview.md) | Proposed ownership and acceptance criteria |
| How will training work offline? | [Timer, scoring, imports and sync](architecture/timer.md) | Spec and test vectors |
| How do we teach a case? | [3D player and state validation](architecture/cube-3d.md) · [Interactive Sune study](design/cube-3d/index.html) | Rounded 3×3 prototype and [eight reference states](architecture/fixtures/sune-facelets.json) |
| What counts as official? | [WCA identity, results, attribution and calendar](architecture/wca.md) | Public reads checked. OAuth pending |
| Which screens guide the frontend? | [Visual standard](design/studio/frontend.md) · [Interactive screens](design/studio/README.md) · [OpenPencil](design/studio/CubeCore-Mobile.fig) | Approved Three faces layouts, 16 screens in both themes |
| Which components are ready to review? | [Design system](design/system/README.md) · [Editable boards](design/system/CubeCore-System.fig) | Light and dark masters, tokens and examples |
| What ships first? | [Beta delivery proposal](engineering/beta.md) | Flexible sequence, separate from full MVP |

## Design review

[Approved light screens](design/studio/product.png) · [Approved dark screens](design/studio/product-dark.png) · [Interactive cube](design/cube-3d/index.html)

Earlier explorations remain available for reference. [Original comparison](design/identity.png) · [Open C](design/mobile-open-c.png)

The design studies illustrate a beginner right trigger. The engine experiment uses Sune, a different case with a verifiable end state. Select one reviewed lesson for the end-to-end beta. The drawings are placeholders for an interactive player and real user video.

## Implementation order

1. Reproduce the isolated worker fix in the actual Next workspace. Keep a phone test and a fresh browser restart in the release checks.
2. Build a signed-in training slice with local persistence, account isolation and idempotent Go sync. Verify privacy before exposing any member data.
3. Attach one reviewed lesson to a video, preserve its revision and test the return to the feed. Validate import and export with safe fixtures.
4. In parallel with product work, test WCA ownership in staging and measure one complete export import. Verify calendar cancellation behavior and refresh policy before enabling competitive notifications.

The proposed two-week demonstration prioritizes the connected experience. Native mobile and production hosting remain later decisions. The [repository checks](engineering/sprint-0.md#reading-validation-results) cover documentation, reference states and the starter apps. Product behavior requires separate evidence.
