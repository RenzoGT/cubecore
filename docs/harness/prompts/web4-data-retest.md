# WEB4-DATA · Independent retest

[Draft PR #36](https://github.com/RenzoGT/cubecore/pull/36) · [Review](https://github.com/RenzoGT/cubecore/blob/f3c38342adeb54b0de97ac4a781f94b50654f053/docs/harness/reviews/web4-data.md) · [Corrections](web4-data-fix.md)

```text
Independently retest WEB4-DATA in https://github.com/RenzoGT/cubecore. Resume the original review of feat/social-client (PR #36), not implementation. Respond in Portuguese. Fetch origin, inspect status and preserve unrelated work. Use isolated checkouts. Compare blocked 393905b37bbb5ab89ef47b567d10f23bb76dfd54 with 5c5af146b5e18dafdb73410da81d2fd22b27be69. Inspect 0b6fe3b and the final documentation delta. Verify the remote head. Review and test any subsequent changes separately. Do not merge or edit product branches.

Read AGENTS.md and its mandatory documents. Use git show f3c38342adeb54b0de97ac4a781f94b50654f053:docs/harness/reviews/web4-data.md and git show 4ed929e:docs/harness/prompts/web4-data-fix.md. Check the original scope, WEB4 interfaces, be4-posts-1, services/api schema and apps/web/review/WEB4-DATA. Keep fixtures synthetic. Do not use external providers or real user data.

R1 (P1). Reproduce the missing page on the prior head. On the corrected head use real local Go and disposable PostgreSQL, at least 23 accepted followers and separate pending requests. Verify profile({handle}) still returns the default page and a usable continuation. Exercise followersFirst and followersAfter independently and together. Walk 10/10/3, verify order, unique identities, no pending accounts, end cursor and denied access including nullable followers. Verify INVALID_CURSOR for another viewer and for a followRequests cursor. Check that regeneration preserves mutation projections. Compare the narrow profileFollowers adapter required by C at 263c302 read-only. Do not start a separate C review.

R2 (P2). Skew only the device clock by ±120 seconds. Verify fresh playback and upload still work, malformed dates remain rejected, server-expired grants cannot start a transfer, and origin, byte length, content type, credential isolation and ownership checks remain intact. Distinguish transport from the deferred integrated feed and composer clock checks. Do not treat a lack of local expiry rejection as proof of server enforcement.
R4 (P3). Verify SELF_FOLLOW and relationship INVALID_INPUT reach SocialError.reason and unrelated unknown reasons still fall back safely.
R3 remains a WEB4-INT measurement. Check for regressions in locking and session isolation without optimizing it here.

Use Node 24, pnpm 9.11.0, frozen install, two generator runs with hash comparison and --check, DATA unit, Chromium transport and local integration suites, pnpm verify and training. Check git diff --check, PR CI, exact head and current main. Simulate the merge without publishing it and repeat affected checks. Document actual environment, commands, exit codes, skips, failures and remaining risks. Do not mark a blocked integration test as passed.

Give APROVADO or BLOQUEADO per finding and for the exact module SHA. Provide file, line, severity, reproduction, observed versus expected and minimal executor prompt for any blocker. Publish only docs/harness/reviews/web4-data-retest.md in English on docs/web4-data-retest from current origin/main. Link the separate review by immutable GitHub URL. Run pnpm check:specs and pnpm test:harness, commit and verify remote SHA. No shared board changes, PR creation, merge or deployment. Coordinator owns integration.
```
