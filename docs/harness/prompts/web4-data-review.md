# WEB4-DATA · Independent review

```text
Independently review WEB4-DATA for https://github.com/RenzoGT/cubecore on feat/social-client at 393905b37bbb5ab89ef47b567d10f23bb76dfd54 against 488cbe3bce7ba502245e564cc97547424740cbe2. Fetch origin, verify the SHA, use isolated checkouts and preserve existing work. Read AGENTS.md, docs/harness/README.md, contracts.md, review.md, web4/README.md, web4/interfaces.md and prompts/web4-data.md from origin/main. Inspect the implementation and apps/web/review/WEB4-DATA on the task branch. No implementation changes or merge.

Verify generated bindings and reproducibility against be4-posts-1. Compare public methods with WEB4-A at 3efcabbb8488105939d74c93fef2586ed8eb2ac4 and B/C requirements. Exercise session changes, concurrent 401 renewal, cancellation, stale results, idempotent replay after ambiguous writes, GraphQL partial errors, cursor handling, nullability, media ticket expiry, origin and credential isolation. Verify logs contain no private content. Rerun frozen install, pnpm verify, generator checks, data unit and browser suites, and documented local Go plus disposable PostgreSQL integration with synthetic providers. Simulate merge against current main including WEB-MOTION and verify the combined build. Report any missing infrastructure or skipped test honestly.

Give an explicit approve/block verdict tied to the exact SHA, severity, paths, reproduction and evidence. Write docs/harness/reviews/web4-data.md in English on docs/web4-data-review from current main. Run pnpm check:specs and pnpm test:harness, commit and push only the review branch. Return results in Portuguese including a targeted correction prompt if needed. Coordinator owns board, PRs and merges.
```
