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

**R5 decision.** Keep [#62](https://github.com/RenzoGT/cubecore/pull/62) at 9601171 in draft. [#71](https://github.com/RenzoGT/cubecore/pull/71) at 507cfa1 proposes prior local retirement for each supported session replacement. R5 also closes the local scope when the second read reports session termination. The synthetic unresolved-owner assertion still fails. The stored matrix contains 23 passes and one unmet observation including the separately added unheld switch. Combined tree with f0aca83 is 2616ec5618766af80d1ddab23fab7acede6764f8. [General CI](https://github.com/RenzoGT/cubecore/actions/runs/51603715543) passed. Reconcile supported transitions and the remaining unmet case in a single independent review before a merge decision.

**Current queue.** [Parallel assignments](prompts/parallel-after-r5.md) include BE5-LEARN-A and the review of [DM proposal #72](https://github.com/RenzoGT/cubecore/pull/72). [React Native](../adr/0007-mobile.md) replaces the comparison. Mobile planning only this round.

[WEB4-INT #62](https://github.com/RenzoGT/cubecore/pull/62) was blocked at 133fc9e. The [independent review](https://github.com/RenzoGT/cubecore/blob/e8cccbc116687114d69934173ff16259fb59dd26/docs/harness/reviews/web4-int-review.md) confirmed connected publication with two accounts. Upstream failure can expose live grant URLs in logs. SOCIAL-01 failed because the offline Timer cannot start sharing. An online seed draft masked this gap.

**Historical R4 hold after [R4 retest](https://github.com/RenzoGT/cubecore/pull/70) at 3df9eea.** The original identified-owner P1 and ordinary login passed. The independent reviewer confirmed the outstanding synthetic unresolved-owner display on both trees. The matrix went from 16/17 to 17/17 on a clean repeat in both builds. That score excludes the unresolved-owner assertion. Media passed 18/18. Both [R5 assignments](prompts/web4-int-r5.md) have returned. Reconcile the supported paths before choosing any shared contract change. G2 remains pending.

Coordinator on Windows tested only the combined tree. Frozen install and production build passed with NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2. Integration unit tests passed 9/9, media proxy 18/18 and five selected Drafts scenarios 5/5 using installed Chrome, Go and disposable PostgreSQL 17. Observed one insertion for the authorized owner and zero for B in the product switch and all four mixed-owner checks with an identified member. A retained the draft. Back, connectivity loss and delayed responses passed.

The synthetic unnamedAfterLoss observation was 1 here and in the author evidence. This value is recorded without a zero assertion. No caption appeared while identity was pending. Once every identity response was lost, the old local draft appeared. Do not infer full isolation from the suite totals. Require evidence for every supported transition before merging. Keep G2 separate.

Main at f0aca83259307758ca22a7bf52a93de529a10227 contains both approved revisions. Both merge trees matched the simulated results. The #62 combination produced 4f4709474d1c2353f6175b1db91b627d01070787 without conflicts. Repeat the full matrix on this base and on the pure head.

| Packet | Evidence or scope | Next action |
| --- | --- | --- |
| WEB-LOGIN-R3 | [Approved 139675c](https://github.com/RenzoGT/cubecore/pull/66) | [Merged #54](https://github.com/RenzoGT/cubecore/pull/54) at dfc5d4c. Coordinator Windows suite 33/33. Shared settings on social routes remain integration work. |
| DEV-PREVIEW-R1 | [Review #64](https://github.com/RenzoGT/cubecore/pull/64) at 8e78015 | [R1 retest](https://github.com/RenzoGT/cubecore/blob/9fe81f81cfa7d51443e40572829fd8ad1c9a5fc7/docs/harness/reviews/dev-preview-r1-retest.md) approved 9e43d39. Coordinator repeated 17/17 Windows tests and matched the combined tree. GitHub checks and merge pending. Retest with integrated social routes. |
| BE5-LEARN-CONTRACT | [Approved 78c1d63](https://github.com/RenzoGT/cubecore/pull/67) | [Merged #65](https://github.com/RenzoGT/cubecore/pull/65) at f0aca83. Native Windows PostgreSQL 17.12 tests passed 74/74. Proposal only. No API, migrations or product screens shipped. |
| TRAINING-V2-DRAFT | docs/training-v2-draft | Propose import, replay and conflict examples under docs/harness/proposals/training-v2/ |
| DM-CONTRACT | docs/dm-contract-draft | Coordinator verified e2a3b95 on Windows with LF and CRLF, 28/28 each. Independent contract review pending. |

The contract proposals alone do not ship API changes. The current assignments supersede the earlier queue. Check existing evidence before repeating work.
