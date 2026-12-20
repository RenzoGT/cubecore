# BE4 and WEB-MOTION · Parallel handoff

[Board](README.md) · [Review](review.md) · [Shared boundaries](contracts.md)

Both tasks are ready for assignment from [46aa247](https://github.com/RenzoGT/cubecore/commit/46aa247d876dc956a18589366b4390fdd3afd9d8). This is the common implementation base, including G1, [private drafts](reviews/web4-draft.md), [posts-v1](posts-v1/README.md) and the [accepted design](reviews/social-motion.md). Fetch the planning revision separately to read this handoff and the linked prompts. Use separate checkouts. No dependency between these two starts.

| Task and prompt | Branch | Owns | First evidence |
| --- | --- | --- | --- |
| [BE4](prompts/be4.md) | `feat/social-posts-media` | Go module in services/api | Buildable be4-posts-1 proposal, SHA, typed operations, examples and local provider boundary |
| [WEB-MOTION](prompts/web-motion.md) | `feat/web-motion` | apps/web and packages/ui, only necessary matching lockfile changes | Real cube loader, interruption proof, timer regression and integration map |

## Coordination

1. Renzo assigns the roles. The coordinator tracks one draft PR per active branch, updates the board and returns findings to the owner. Send interim contract evidence in the task chat. No executor changes shared documentation or merges.
2. Review the BE4 SDL independently of backend completion. Compare immutable results, optional fields, duplicate delivery, blocking conditions, visibility, preview, errors, typed progress and expiry against [examples](posts-v1/examples.json), [social acceptance](../../specs/social/README.md), [profiles](../../specs/profiles/README.md) and [API checks](../architecture/backend.md). Reject any silent loss of stacked penalties. Pin an approved SHA and revision. Later wire changes require renewed review.
3. Review [motion decisions](../design/motion/README.md#founder-decisions--2026-12-20) against the real app and a separate fixture inventory. Newer founder choices govern the mini cube, page and pagination loading, slides and PB. Preserve the zero-delay timer and account boundaries. No new backend operation exists solely to animate the client.
4. Full WEB4 stays separate. Once the SDL is approved, assign a dedicated integration base and coordinate overlapping client files with WEB-MOTION. Use accepted primitives where available. Bind real drafts, owned uploads, progress, final preview, explicit publish, Following and interactions. Regenerate types from reviewed SDL. No live social acceptance from fixtures. WEB4 integration must rerun draft, identity, training and motion checks against the actual Go service before sign-off.
5. Keep G2 open for BE5 and WEB5. Live credentials, external video, physical devices and billing require separate evidence. [Video cost and verification plan](../infrastructure/video-beta.md) remains a proposal. No provisioning or deployment.

## Review evidence and rollback

- BE4 supplies reproducible PostgreSQL and API tests, migrations, read counts, crash and retry evidence, signed access expiry and local runbook. Test rollback on disposable data only. Preserve prior identity, training and receipts.
- WEB-MOTION supplies per-state recordings, accessibility, frame and loading measurements, plus a static fallback. Reverting motion must leave training data, service worker upgrades and private drafts intact.
- Merge approved heads individually per [working loop](review.md#working-loop). Check main after each merge. Neither packet authorizes the other team's changes.
