# WEB4-A-R3 · Deterministic media expiry and tab ownership

[Implementation #39](https://github.com/RenzoGT/cubecore/pull/39) · [Independent R2 retest](https://github.com/RenzoGT/cubecore/blob/d10e4b0200a2e569a87d4d9faad30c9d8aa2e757/docs/harness/reviews/web4-a-retest.md)

```text
Implement WEB4-A-R3 for https://github.com/RenzoGT/cubecore in the existing feature branch and draft PR #39. Fetch origin and preserve all work in an isolated checkout. Follow AGENTS.md and required harness, spec and design references. Read the full R2 retest and previous packet separately:
git show d10e4b0200a2e569a87d4d9faad30c9d8aa2e757:docs/harness/reviews/web4-a-retest.md
git show f1eb97b:docs/harness/prompts/web4-a-r2.md

Only change apps/web/features/social/feed/, apps/web/tests/social/feed/ and apps/web/review/WEB4-A/. Prefer the feed boundary for tab ownership. If cancellation requires a shared fix, the sole exception is PullToRefresh internals in packages/ui/src/motion-gestures.tsx and the corresponding tests in apps/web/tests/motion/browser.test.mjs and fixture.tsx. Preserve shared public props, unrelated gestures and the single cube. No sibling merges, main merge, rebase, force push, shared board, API, DATA, B, C or routing changes.

Resume `feat/social-feed` from `798f3e1550752cf2e69375115bfd327ce74d2fca` after confirming the remote tip. The merge gate is blocked by an intermittent media test and an uncommitted pull that can refresh a hidden tab. Use the two reproductions above.

For the media test, add purpose- and post-specific fixture synchronization. Control the fixture's server deadline relative to the original request and identify the grant by serial. Cover both PLAYBACK and POSTER at or before the deadline and afterward. Demand 404 for the original request checked after expiry and success for the distinct authorized replacement. Exercise deadline detachment and replacement separately with a buffered and paused client source. Keep the assertions and the in-flight server contract. Use deterministic signals or an injected clock in place of sleeps or retries.

Prevent a gesture that still owns an old panel's capture from committing after selecting another feed tab. Cancel or ignore the uncommitted pull on deactivation. Keep the already-released held refresh in its original list and preserve the shared props. Cover keyboard tab navigation before pointerup, post-release tab navigation, real loss of capture, secondary touch, reduced motion and 71/72/90 px outcomes.

Repeat the isolated sheet and media cases in fresh Chrome processes and rerun the complete feed and Motion suites after the build. Keep all earlier privacy and training regressions. Return the new remote SHA, exit codes and sanitized timing and capture evidence. Align DATA and feed server-relative time in the planned integration scope.

Prove R2-F1 and R2-F2 before and after. Run at least twelve isolated media and eight sheet runs in fresh browsers without retry masking. During a real 180 CSS px drag in Following, wait for capture, activate For You with ArrowRight before release and assert no new Following request or success announcement. Prove the reverse direction and the existing post-release case separately. Do not cancel work already committed. Use synthetic data only.

DATA advanced to 5c5af14 after the report. The feed clock-offset finding remains separately tracked for INT. Avoid extending access or assuming client time is authoritative. Preserve the five prior fixes. Use frozen install, Node 24, pnpm 9.11.0 and pnpm verify. Include reproduction, commands, skipped checks, rollback and browser evidence in the feed runbook. Commit in English, push the same branch, verify the remote SHA and report in Portuguese. Coordinator owns PRs, merge and independent retest.
```
