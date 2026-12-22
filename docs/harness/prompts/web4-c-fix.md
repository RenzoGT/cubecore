# WEB4-C · Access and unblock corrections

[Board](../README.md) · [Review procedure](../review.md)

```text
Correct WEB4-C on feat/social-community in https://github.com/RenzoGT/cubecore at 263c3021cc63bb7fb145003993c8f65e65ac8445. Use the existing PR #46. Fetch origin, inspect status and preserve unrelated work in an isolated checkout. Read AGENTS.md, required specs and design references, git show eb1c43dcebd5c4a39a253008b5128262bd6a4250:docs/harness/reviews/web4-c.md and git show e7bbe4e:docs/harness/prompts/web4-c.md. Keep the existing branch history, no main or sibling merge. Only edit apps/web/features/social/community/, apps/web/tests/social/community/ and apps/web/review/WEB4-C/.

C1 (P1). Withdraw restricted profile and follower projections immediately upon relevant access invalidation or unavailable continuation, before awaiting revalidation. Abort obsolete work. Prevent late initial and paginated responses from restoring revoked content across viewer, session generation or profile changes. Preserve neutral discovery fields only where authorized. Test delayed, denied and failed revalidation, stale continuation, same-member rotation, navigation and successful recovery. Check rendered and accessibility trees while the new response is still held. Keep first-page fallback and test pagination with accepted DATA in an isolated combination.

C2 (P2). Serialize unblock per intent, viewer and member, retain the same operation ID and arguments after ambiguous failure, reuse them on retry and prevent duplicates. Test rapid activation, delayed acknowledgement, lost acknowledgement, retries and rotation. Keep confirmation and focus behavior.

Show before/after regressions. Run Node 24, pnpm 9.11.0, frozen install, pnpm verify, community unit/browser and documented regressions against the exact head and a clean simulation with current main. Use synthetic evidence only. Update the module runbook with commands, exits, limitations and rollback. Check staged paths and git diff --cached --check. Commit in English, push only the existing branch, confirm remote SHA and report in Portuguese. No force push, PR changes, merge, deployment or harness edits.
```
