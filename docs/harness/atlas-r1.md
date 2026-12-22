# Atlas R1 · Founder decisions and design review

[Product](../product/prd.md) · [Inventory brief](design-atlas.md) · [Design PR #53](https://github.com/RenzoGT/cubecore/pull/53) · [Coverage at review](https://github.com/RenzoGT/cubecore/blob/202a6294bfe3b062cfdc5f48687b45ec0371a058/docs/design/atlas/coverage.md)

## Confirmed direction

- O04, S19–20. New profiles start private with a visibility choice in onboarding, subject to youth safeguards. Public means visible to signed-in members. Training visibility stays separate. The current database defaults to public. Change new-account behavior in a separate implementation without rewriting existing choices.
- K02–04, K07–08. Any eligible member may create a community without prior staff approval. Keep creation rights separate from moderation and official attribution.
- I04, I16–17, S22. Any eligible member may request a conversation, including a non-follower. Requests are separate from accepted chats. Blocking, preferences and protections for minors take precedence.
- S13–15. Allow 30 days to cancel account deletion. Design immediate deactivation and explicit recovery. This window does not define legal retention, backups or removal deadlines for every data class.
- C05. Target 500 MB and 10 minutes per video, both inclusive. Current BE4 still enforces 32 MiB and 600,000 ms. Review upload architecture, processing, storage and costs before changing enforcement. Do not advertise increased capacity in the live app yet.

## Minimal login and onboarding

Prioritize Google and Apple. Reuse valid session and onboarding state. Ask only for missing required information. Avoid routine email codes and duplicate data collection. Email verification alone does not establish age or a legal guardian relationship. Separate the conditional protection flow from ordinary login. Leave assurance methods and legal review open.

## Proposed safeguards and polish

Use 13 as the design threshold for individual social accounts, following the [Instagram minimum](https://about.fb.com/br/news/2026/05/novas-medidas-para-garantir-que-adolescentes-tenham-experiencias-adequadas-a-faixa-etaria/). This is a product recommendation. For Brazil design guardian linking through age 16 inclusive, private defaults and restricted contacts for teenagers. See [Law 15,211, articles 7, 16 and 24](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm). Obtain legal review before launch. A supervised under-13 learning and practice concept is separate from MVP approval.

Founder update for R2. Defer community manager and administrator roles, local sanctions, moderator assignment and management dashboards. Keep self-service creation, participation, exit, report and block. Route reports to a platform safety process. Do not assume local approval queues in the MVP. Keep prior management concepts outside the active flow.

Show 44 px minimum hit targets for notice actions, toast actions, Reply and audience picker. Compare 12 px bottom navigation labels, test cover contrast numerically in both themes, recheck keyboard and large type, reconcile the 53 settings and preserve editable originals. Reclassify every coverage row as confirmed, proposed, technically pending or open. No implementation or blanket design acceptance.
