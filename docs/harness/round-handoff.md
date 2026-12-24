# Parallel delivery handoff

[Board](README.md) · [WEB4-INT assignment](prompts/web4-int.md) · [Independent R3 evidence](https://github.com/RenzoGT/cubecore/pull/52)

Community PR #46 merged as 863b4ee24743b43159b566576f37e5b2e66842b7. The coordinator compared the real main tree with the reviewed combination c9497de3b3f80562fd6dbe786552b6965f0e5d2a and repeated the combined community unit and data-binding tests (20 passed) and browser tests (54 passed). Head CI passed. Repeat integrated session invalidation, expired media and PostgreSQL tests before WEB4-INT acceptance. The old feed report concerns #39, already merged.

## Dispatch after Atlas acceptance

Original base e7d0f128c81821e735d6e89002507c0cc2cd8503. Use current main for disposable combinations. Atlas #53 merged. The submission list below is historical. Follow the current priority queue under WEB4-INT independent review. Keep authors and reviewers separate. Save full device acceptance for the planned PWA milestone.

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

**Hold #62 for WEB4-INT R4.** [Independent R3 retest](https://github.com/RenzoGT/cubecore/blob/114c639ba2f84bbd2a278e1d36e8e1bb208df12e/docs/harness/reviews/web4-int-r3-retest.md) cleared connectivity and media at eb11a17. Both trees briefly rendered a previous member’s private draft caption in the synthetic mixed-owner control. The server recognized B while local access still belonged to A. Standard product sign-in retired the previous local access and passed. No publication or server-side cross-owner read was observed.

The [R3 test](https://github.com/RenzoGT/cubecore/blob/eb11a17d6ca6281140e746372969ba6e5ef61a3b/apps/web/tests/social/integration/matrix.mjs#L1429-L1450) waits for the old caption to appear before checking eventual closure. Return to the author. Require zero transient rendering across the entire transition, a failing R3 control and passing R4 regression, separate normal login coverage, same-owner offline recovery, preserved drafts and full independent retest on both trees. G2 remains pending. Track unmatched media route P3, shared settings, DATA and launcher separately.

Coordinator on Windows tested the combined tree only. Frozen install, production web build with NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2 and integration unit tests passed (9/9). Ran matrix.mjs with installed Chrome selected through a temporary Playwright launcher, Go 1.27.5 integration server, disposable PostgreSQL 17 and synthetic accounts. All three targeted scenarios passed. drafts-lost-connection observed two viewer reads, no failure gate and Back to /training. drafts-late-answers kept local drafts and completed renewal once. drafts-access-fences passed its original assertions, which missed transient rendering. See the independent finding above.

Main at f0aca83259307758ca22a7bf52a93de529a10227 contains both approved revisions. Both merge trees matched the simulated results. The #62 combination produced cd257901798479861dcd1016eb4558f6e579126d without conflicts. Repeat the full matrix on this base and on the pure head.

| Packet | Evidence or scope | Next action |
| --- | --- | --- |
| WEB-LOGIN-R3 | [Approved 139675c](https://github.com/RenzoGT/cubecore/pull/66) | [Merged #54](https://github.com/RenzoGT/cubecore/pull/54) at dfc5d4c. Coordinator Windows suite 33/33. Shared settings on social routes remain integration work. |
| DEV-PREVIEW-R1 | [Review #64](https://github.com/RenzoGT/cubecore/pull/64) at 8e78015 | [R1 retest](https://github.com/RenzoGT/cubecore/blob/9fe81f81cfa7d51443e40572829fd8ad1c9a5fc7/docs/harness/reviews/dev-preview-r1-retest.md) approved 9e43d39. Coordinator repeated 17/17 Windows tests and matched the combined tree. GitHub checks and merge pending. Retest with integrated social routes. |
| BE5-LEARN-CONTRACT | [Approved 78c1d63](https://github.com/RenzoGT/cubecore/pull/67) | [Merged #65](https://github.com/RenzoGT/cubecore/pull/65) at f0aca83. Native Windows PostgreSQL 17.12 tests passed 74/74. Proposal only. No API, migrations or product screens shipped. |
| TRAINING-V2-DRAFT | docs/training-v2-draft | Propose import, replay and conflict examples under docs/harness/proposals/training-v2/ |
| DM-CONTRACT | docs/dm-contract-draft | Coordinator verified e2a3b95 on Windows with LF and CRLF, 28/28 each. Independent contract review pending. |

The last three are isolated proposals based on e7d0f12 with no live API changes. Reconcile with pending reviews before implementation. Retrieve the existing reports for #55, #56, #57, #59 and #60 from the original reviewers before assigning more work on those PRs.
