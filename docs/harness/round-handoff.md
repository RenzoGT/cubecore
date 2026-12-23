# Parallel delivery handoff

[Board](README.md) · [WEB4-INT assignment](prompts/web4-int.md) · [Independent R3 evidence](https://github.com/RenzoGT/cubecore/pull/52)

Community PR #46 merged as 863b4ee24743b43159b566576f37e5b2e66842b7. The coordinator compared the real main tree with the reviewed combination c9497de3b3f80562fd6dbe786552b6965f0e5d2a and repeated the combined community unit and data-binding tests (20 passed) and browser tests (54 passed). Head CI passed. Repeat integrated session invalidation, expired media and PostgreSQL tests before WEB4-INT acceptance. The old feed report concerns #39, already merged.

## Dispatch after Atlas acceptance

Use e7d0f128c81821e735d6e89002507c0cc2cd8503 for WEB4-INT and all disposable review combinations. Atlas #53 merged. The seven submitted revisions below still need independent review. Prioritize the connected publication path, #54 login and #58 preview. Recheck integration with both after acceptance, particularly Timer settings, account isolation and launcher compatibility. Neither is an implementation dependency. Review #55, #56, #57, #59 and #60 in parallel as capacity allows. Keep the author and reviewer separate. Save full device acceptance for the planned PWA milestone.

## Independent review queue

These drafts are submissions. Author test reports do not establish integration readiness.

- [#53 design/product-atlas](https://github.com/RenzoGT/cubecore/pull/53) at 8ff3926. Draft previews for 354 destinations and states. Verify editable batches 2–4 and founder decisions before acceptance.
- [#54 feat/login-preferences](https://github.com/RenzoGT/cubecore/pull/54) at fd40b29. Author reports Chrome suites passed. Retest offline theme, locale preservation, timer and session isolation.
- [#55 feat/sune-player](https://github.com/RenzoGT/cubecore/pull/55) at 4ea4192. Isolated demo. Author reports 20 unit and 27 browser passes. Review case correctness, revocation and fallback.
- [#56 spike/google-apple](https://github.com/RenzoGT/cubecore/pull/56) at 12c302a. Synthetic providers only. Retest the nested Go module and parent at final revision. No provider rollout or dependency adoption.
- [#57 feat/timer-import-preview](https://github.com/RenzoGT/cubecore/pull/57) at e0c922e. In-memory only. Verify event mappings and replay against representative fixtures before integration.
- [#58 chore/local-preview](https://github.com/RenzoGT/cubecore/pull/58) at 3a3aa7f. Windows smoke reported. Review isolation, lifecycle, POSIX and the Go line ending discrepancy.
- [#59 spike/video-capacity](https://github.com/RenzoGT/cubecore/pull/59) at 43df81e. Author reports 18 encoder runs. Inspect lease duration, PostgreSQL regressions and assumptions. No provisioning.
- [#60 feat/wca-fixture-import](https://github.com/RenzoGT/cubecore/pull/60) at 7e261ad. Synthetic input and storage only. Verify format compatibility and idempotency. No OAuth or live import.

## Proposals awaiting founder confirmation

- Preserve the atlas source and inspect reopened editable files before acceptance. The current coverage report lists 354 destinations and states, 47 extra checks, 60 rows requiring decisions and 43 mapped acceptance IDs. Review related rows together. Defer unresolved age, retention, contact and moderation policies. Keep profiles and training private by default as a proposal.
- Evaluate direct Google and Apple sign-in, one identity per provider per member. Require verified proof, explicit linking with fresh authentication of the current member and the new identity, no silent account merging or automatic replacement of a changed email. Do not approve shared dependencies or paid services in this round.
- Use a stable UUID for the lesson reference and a separate human-readable slug. Require access revalidation for restricted content. Review the lesson text before publication.
- Offer continuation only for a reliably matched import session. Confirm penalty changes individually and preserve conflicting local edits. Review new training contract requirements before writing any data.
- Compare processing duration against the actual lease boundary. Keep local encoding measurements separate from provider submission and completion. Do not select a vendor on the estimate alone.

## WEB4-INT independent review

[WEB4-INT #62](https://github.com/RenzoGT/cubecore/pull/62) submitted 133fc9e for independent review. Verify the connected publish path, account isolation, media lifetime and offline limitations. Diagnose the BE3 conflict expectation and measure DATA serialization in separate worktrees. The other branches can proceed independently.

| Packet | Evidence or scope | Next action |
| --- | --- | --- |
| WEB-LOGIN-R1 | [Review #63](https://github.com/RenzoGT/cubecore/pull/63) at 0db4cec | [R1 retest](https://github.com/RenzoGT/cubecore/blob/649b710b36fa91fbaf18cd0959a90de252f55f91/docs/harness/reviews/web-login-r1-retest.md) blocked #54 on concurrent saves. Return to author for R2. Recheck training-app.tsx with #62 before integration |
| DEV-PREVIEW-R1 | [Review #64](https://github.com/RenzoGT/cubecore/pull/64) at 8e78015 | [R1 retest](https://github.com/RenzoGT/cubecore/blob/9fe81f81cfa7d51443e40572829fd8ad1c9a5fc7/docs/harness/reviews/dev-preview-r1-retest.md) approved 9e43d39. Coordinator repeated 17/17 Windows tests and matched the combined tree. GitHub checks and merge pending. Retest with integrated social routes. |
| BE5-LEARN-CONTRACT | docs/learn-contract-draft | [Blocked](https://github.com/RenzoGT/cubecore/blob/4173c7d0be52036e1676d969df7a21f3649dc97e/docs/harness/reviews/learn-contract-review.md) at ee0b9dd. Resolve LEARN-R1–R5 and document R6 before implementation. |
| TRAINING-V2-DRAFT | docs/training-v2-draft | Propose import, replay and conflict examples under docs/harness/proposals/training-v2/ |
| DM-CONTRACT | docs/dm-contract-draft | Coordinator verified e2a3b95 on Windows with LF and CRLF, 28/28 each. Independent contract review pending. |

The last three are isolated proposals based on e7d0f12 with no live API changes. Reconcile with pending reviews before implementation. Retrieve the existing reports for #55, #56, #57, #59 and #60 from the original reviewers before assigning more work on those PRs.
