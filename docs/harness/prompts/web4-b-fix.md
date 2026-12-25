# WEB4-B · Recover deleted publication outcomes

[Board](../README.md) · [Review procedure](../review.md)

```text
Work in https://github.com/RenzoGT/cubecore. Read AGENTS.md and the required harness, specs and design references. Fetch origin and check the exact remote revision before editing in an isolated checkout. Preserve unrelated work. Never merge main, planning or sibling branches into the implementation. Use git show for external references. No force push, new PR, merge, board changes or deployment.

Implement WEB4-B correction round 1 on existing PR #43. Read git show ffc6a05547d5218c153a22838d08154e8b7cd2fa:docs/harness/reviews/web4-b.md and git show 4ed929e:docs/harness/prompts/web4-b.md. R1 is the merge blocker. R2 and R3 are non-blocking polish requested in this round.

Check the actual API and DATA error path at b65fa17 read-only. Apply deleted-post handling only to an authoritative matching publication outcome, never to transport failures, expired sessions, unavailable media or unverified responses. Keep the account, session generation, key and revision guards. Do not delete a newer draft or a training attempt. On a definitive idempotency conflict offer a safe, confirmed way out without resubmitting. Verify cancellation preserves the draft. Never automatically re-publish. Demonstrate the exact before/after, including a cold restart, an older receipt racing another tab, a deleted post after lost confirmation and a separate ambiguous network failure. Measure both locales and themes at 320 px and 200% text. Keep a single accessible announcement.

Correct WEB4-B on feat/social-composer in https://github.com/RenzoGT/cubecore, starting from 1e9030e809dd08845ce41e847362f24a2e1b4182 in an isolated checkout. Fetch origin, preserve existing work, keep the base 488cbe3 lineage and do not merge main or sibling branches. Read docs/harness/reviews/web4-b.md on docs/web4-b-review.

Fix WEB4-B-R1 (P2). BE4 answers a create or edit replay with UNAVAILABLE once the committed post was deleted (services/api/internal/app/social_test.go:293), forever. In apps/web/features/social/composer/controller.ts send(), treat a definitive UNAVAILABLE on a journaled create or edit as the deleted-receipt outcome: settle only the matching journal entry with settlePublication(draftId, key, true), keep any newer revision, show the deleted copy, never navigate and never create. Keep unknown outcomes pending. For IDEMPOTENCY_CONFLICT add an explicit, confirmed "discard private draft" action that clears only the matching entry. Make the test fixture match BE4: a create or edit replay after deletion throws UNAVAILABLE; the tombstone receipt belongs to deletePost. Add browser cases for create, edit and Timer attemptId re-entry after deletion, including a newer revision written in another tab.

Fix WEB4-B-R2 and R3 (P3) if cheap: keep the result time on one line (no split of 10.00) and wrap words at boundaries at 320 px with 200% text instead of overflow-wrap: anywhere; do not announce the pending sentence twice.

Stay in apps/web/features/social/composer/, apps/web/features/post-drafts/ (minimal), apps/web/tests/social/composer/ and apps/web/review/WEB4-B/. With Node 24 and pnpm 9.11.0 run pnpm install --frozen-lockfile, pnpm verify, pnpm --filter web test:training, the composer and post-drafts browser suites and the training regression suites with esbuild@0.25.12, playwright@1.58.2 and axe-core@4.11.1. Update the review README with the new head, commands and exit codes. Check staged paths and git diff --cached --check, commit in English, push only feat/social-composer, verify the remote head and report to Renzo in Portuguese. No force push, merge, PR, board edit or deployment.

Use Node 24 and pnpm 9.11.0 with frozen install, pnpm verify and targeted regression suites. Test the simulated combination with current main separately. Update the module runbook with sanitized evidence, reproduction, commands, exits, failures, skips, limits and rollback. Check staged paths and git diff --cached --check, commit in English, push to the same branch and confirm remote SHA. Respond in Portuguese for independent retest.
```
