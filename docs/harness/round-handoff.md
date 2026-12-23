# Parallel delivery handoff

[Board](README.md) · [WEB4-INT assignment](prompts/web4-int.md) · [Independent R3 evidence](https://github.com/RenzoGT/cubecore/pull/52)

Community PR #46 merged as 863b4ee24743b43159b566576f37e5b2e66842b7. The coordinator compared the real main tree with the reviewed combination c9497de3b3f80562fd6dbe786552b6965f0e5d2a and repeated the combined community unit and data-binding tests (20 passed) and browser tests (54 passed). Head CI passed. Repeat integrated session invalidation, expired media and PostgreSQL tests before WEB4-INT acceptance. The old feed report concerns #39, already merged.

## Dispatch after Atlas acceptance

Use e7d0f128c81821e735d6e89002507c0cc2cd8503 for WEB4-INT and all disposable review combinations. Atlas #53 merged. The submission list below is historical. Follow the current priority queue under WEB4-INT independent review. Keep authors and reviewers separate. Save full device acceptance for the planned PWA milestone.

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

[WEB4-INT #62](https://github.com/RenzoGT/cubecore/pull/62) was blocked at 133fc9e. The [independent review](https://github.com/RenzoGT/cubecore/blob/e8cccbc116687114d69934173ff16259fb59dd26/docs/harness/reviews/web4-int-review.md) confirmed connected publication with two accounts. Upstream failure can expose live grant URLs in logs. SOCIAL-01 failed because the offline Timer cannot start sharing. An online seed draft masked this gap.

**Hold all three merges.** [INT R1](https://github.com/RenzoGT/cubecore/commit/3ba56a5a7d1d2a8b6ef411be01c508e821abbd4d) reports fixes for both P1s. Coordinator on Windows installed frozen dependencies, built web with NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2 and passed 9/9 integration units. Running node --test apps/web/tests/social/integration/media-proxy.test.mjs returned 12/13 on three runs. The method test at line 339 fails with read ECONNRESET after about 5.9 seconds. A disposable diagnostic copy identified GET /media/upload as the first failing exchange. No upstream forwarding was established by the error. Determine whether this comes from the preceding large upload, connection reuse, test infrastructure or production behavior. Preserve rejection and zero forwarding assertions. Repeat full suites before independent retest of both P1s. Keep DATA performance, launcher upload compatibility and the existing BE3 baseline issue separate. Recheck social settings and the launcher before accepting integrated behavior. No release approval follows from an isolated test pass.

| Packet | Evidence or scope | Next action |
| --- | --- | --- |
| WEB-LOGIN-R2 | [Review #63](https://github.com/RenzoGT/cubecore/pull/63) at 0db4cec | [R1 retest](https://github.com/RenzoGT/cubecore/blob/649b710b36fa91fbaf18cd0959a90de252f55f91/docs/harness/reviews/web-login-r1-retest.md) blocked #54 on concurrent saves. Coordinator built [14a2ec3](https://github.com/RenzoGT/cubecore/commit/14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164) on Windows and repeated login-preferences.test.mjs, 26/26 including delayed requests and responses with 503 and 200. [R2 retest](https://github.com/RenzoGT/cubecore/blob/26069afc13e6de699d26c688ca059cd8413c179c/docs/harness/reviews/web-login-r2-retest.md) cleared theme ordering. R3 required for P3 locale ordering on tied or reversed clocks. Recheck training-app.tsx with #62 before integration |
| DEV-PREVIEW-R1 | [Review #64](https://github.com/RenzoGT/cubecore/pull/64) at 8e78015 | [R1 retest](https://github.com/RenzoGT/cubecore/blob/9fe81f81cfa7d51443e40572829fd8ad1c9a5fc7/docs/harness/reviews/dev-preview-r1-retest.md) approved 9e43d39. Coordinator repeated 17/17 Windows tests and matched the combined tree. GitHub checks and merge pending. Retest with integrated social routes. |
| BE5-LEARN-CONTRACT | docs/learn-contract-draft | [Blocked](https://github.com/RenzoGT/cubecore/blob/4173c7d0be52036e1676d969df7a21f3649dc97e/docs/harness/reviews/learn-contract-review.md) at ee0b9dd. Coordinator ran the proposal tests at [22505eb](https://github.com/RenzoGT/cubecore/commit/22505eb1ccf02c0ba5342ab0bc591267247a69f1) on Windows. 46 passed and 12 skipped without LEARN_PSQL. [R1 retest](https://github.com/RenzoGT/cubecore/blob/106c989b86fae92d568356fe5447285e0d83fef2/docs/harness/reviews/learn-contract-r1-retest.md) blocked R2 and R4. Fix online-only transitions, path immutability, trusted SQL resolution and native CRLF handling. Native 56/58, normalized 58/58. |
| TRAINING-V2-DRAFT | docs/training-v2-draft | Propose import, replay and conflict examples under docs/harness/proposals/training-v2/ |
| DM-CONTRACT | docs/dm-contract-draft | Coordinator verified e2a3b95 on Windows with LF and CRLF, 28/28 each. Independent contract review pending. |

The last three are isolated proposals based on e7d0f12 with no live API changes. Reconcile with pending reviews before implementation. Retrieve the existing reports for #55, #56, #57, #59 and #60 from the original reviewers before assigning more work on those PRs.
