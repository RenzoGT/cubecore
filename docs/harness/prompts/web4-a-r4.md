# WEB4-A-R4 · Isolate media expiry fixtures

[Board](../README.md) · [Review procedure](../review.md)

```text
Work in https://github.com/RenzoGT/cubecore. Read AGENTS.md and the required harness, specs and design references. Fetch origin and check the exact remote revision before editing in an isolated checkout. Preserve unrelated work. Never merge main, planning or sibling branches into the implementation. Use git show for external references. No force push, new PR, merge, board changes or deployment.

Implement WEB4-A-R4 on the existing PR #39. Read git show 74eba02979fa000fc2d64e450cb63ac1046f5b0f:docs/harness/reviews/web4-a-retest-r3.md and git show 1fd0168:docs/harness/prompts/web4-a-r3.md. Only the test fixture is blocked. Restrict edits to apps/web/tests/social/feed/ and apps/web/review/WEB4-A/. Do not change product code, packages/ui, DATA, B or the API.

Include a regression with the same post, purpose and serial in two clients, in addition to the two-card reproduction. Match the issuing client through the complete lifecycle of a held grant. Verify unrelated traffic does not wait for the held request. Show explicit failure if the requested grant never arrives and deterministic cleanup. Test rejection and renewal without relying on sleeps, fixed 1 ms races or retries. Keep tab ownership and all previous accepted scenarios green.

Resume `feat/social-feed` at `e3a4087c1b0785d9c4b8055b2e063dd2417d3085` after confirming the remote head. The product tab-ownership check passed. The remaining blocker is in the server test fixture.

Reproduce with two actual fixture clients sharing the loopback server. Each issues its first grant at serial 1. Hold POSTER for card 1, send the other client's PLAYBACK range for card 4, then check the original at server deadline +1 ms. The original should return 404 and the unrelated range should return 206 through the normal clock. Require the intended post and purpose in every lookup, including pinned lookups. Give the fixture an unambiguous client scope or isolate contexts and their grants. Add a bounded, explicit assertion for missing arrival and preserve rejection, renewal and in-flight byte evidence.

Retain the wrong-equality and missing-expiry negative interpretations of the deadline checks, the 800 ms buffered and paused deadlines, the never-arrived source, denied renewal and manual retry. Keep both media purposes and distinct replacement serials. Rerun twelve fresh media processes, eight fresh contrast processes and the full feed after building. Compare against current main with accepted DATA. Report the exact new SHA and sanitized evidence to the coordinator.

Use Node 24 and pnpm 9.11.0 with frozen install, pnpm verify and targeted regression suites. Test the simulated combination with current main separately. Update the module runbook with sanitized evidence, reproduction, commands, exits, failures, skips, limits and rollback. Check staged paths and git diff --cached --check, commit in English, push to the same branch and confirm remote SHA. Respond in Portuguese for independent retest.
```
