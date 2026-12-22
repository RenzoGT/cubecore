# WEB4-C · Independent retest

[PR #46](https://github.com/RenzoGT/cubecore/pull/46) · [Review #47](https://github.com/RenzoGT/cubecore/pull/47) · [Correction scope](web4-c-fix.md)

```text
Independently retest WEB4-C for https://github.com/RenzoGT/cubecore, PR #46 feat/social-community. Compare blocked 263c3021cc63bb7fb145003993c8f65e65ac8445 with corrected c642d110c87cf08f1a7eeab776d224ae43007b70. Current main 13ae4f7dbd5b3f1107df2aeb222c8816a28593da includes DATA, composer and feed. Fetch origin, inspect status, preserve existing work and use isolated checkouts. Review and test any subsequent delta explicitly.

Read AGENTS.md and the required harness, product, design and spec references. Read the original independent review via git show eb1c43dcebd5c4a39a253008b5128262bd6a4250:docs/harness/reviews/web4-c.md and the correction packet via git show 58e7f9c:docs/harness/prompts/web4-c-fix.md. Inspect the implementation runbook, profiles.graphql and DATA bindings. No product edits. Reproduce both findings on the previous head, compare the corrected head and repeat on a clean simulated integration with latest origin/main. Use independent probes in addition to committed tests.

C1 (P1). Open previously authorized followers, hold revalidation, revoke access and observe the DOM and accessibility tree before resolving the request. Restricted rows, counts, controls and sections must disappear immediately. Verify delayed denial, failed recheck and retry, nullable or NOT_FOUND continuation, pagination races, out-of-order responses, navigating to a different profile, same-member rotation and A/B account changes. A late response must never restore revoked rows. Verify recovery of authorized content, partial-list fallback, dialog focus and no private invalidation payload.

C2 (P2). Rapidly activate unblock with keyboard and pointer. Hold the reply, lose the acknowledgement after commit and explicitly retry. Verify a single in-flight mutation, exact original operation ID and arguments for the same intent, correct failure recovery and no duplicate effect. Exercise different members, session rotation, stale acknowledgement, cancellation, focus and a subsequent distinct intent.

Check the combined tree against accepted feed slots and the merged DATA client. Run node --test apps/web/tests/social/community/data-binding.test.mjs there. The expected skip on the original isolated branch does not count as a pass. Verify default 20 plus 3 and 10/10/3, nullable access, stale cursor, no duplicates or pending users. Distinguish synthetic fetch tests from live Go integration. Recheck profiles, interactions, saves, comments, keyboard, reduced motion, narrow widths, 200% text and both themes.

Use Node 24 and pnpm 9.11.0, frozen install, pnpm verify, community unit/browser, DATA binding and relevant training, feed, WEB2, WEB2-UI and draft regressions. Build before production browser tests. Check exact SHA, CI, diff scope, git diff --check and combined build. Record commands, exit codes, all failures, skips, synthetic evidence, limits and rollback. Return APROVADO or BLOQUEADO in Portuguese for each finding and the exact full module SHA. If blocked, supply severity, file and line, reproduction, impact and a portable correction prompt.

Publish only docs/harness/reviews/web4-c-retest.md in English on docs/web4-c-retest from latest origin/main. Link historical documents by immutable GitHub URL. Run pnpm check:specs, pnpm test:harness and git diff --cached --check, commit and verify the remote SHA. No force push, PR edits, board changes, merge, deployment or WEB4-INT implementation. Coordinator owns integration.
```
