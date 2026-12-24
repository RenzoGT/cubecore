# DM-CONTRACT-R2-RETEST-R4

**Accept the R4 correction as proposal evidence at [`34c4b0192cdecded4b95c61cdb8c7e6af59a976c`](https://github.com/RenzoGT/cubecore/commit/34c4b0192cdecded4b95c61cdb8c7e6af59a976c).** The P2 from [#111 at `2aee8ab0856df173de33df26140395e049e52e6e`](https://github.com/RenzoGT/cubecore/blob/2aee8ab0856df173de33df26140395e049e52e6e/docs/harness/reviews/herdr-16-retest-r3.md) is closed at R4. The SQL at [`2bc8d31bdf6ec57708452a109c009bd1d78c8ab6`](https://github.com/RenzoGT/cubecore/commit/2bc8d31bdf6ec57708452a109c009bd1d78c8ab6) still warrants changes. No new finding within this retest. Product acceptance for [SOCIAL-06 and SOCIAL-07](../../../specs/social/README.md#acceptance-tests) remains open.

## Scope and Git evidence

The assigned base is `f8316be6cbeb3c932c2150735a961a1407b70810`. The planning packet, board and round handoff were read at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. Git ancestry confirmed that the planning revision is outside the proposal head. The report branch is `docs/herdr-16-retest-r4` and the only deliverable is this file. The four-file R4 delta is confined to `docs/harness/proposals/dm-v1/` and covers the README, model test, SQL test and fixture JSON. The model, proposed SDL and SQL schema blobs are identical to R3. The remote `docs/dm-contract-r2` ref matched the reviewed SHA when checked.

`git merge-base <base> <head>` returned the assigned base. `git merge-tree --write-tree <base> <head>` with disposable object storage and `git rev-parse '<head>^{tree}'` both returned `49d75be38aa4014605a82435ec392d41df19e0c5`. The combined tree shares the head's acceptance verdict. Separate LF and CRLF sparse checkouts used a disposable index. One run of each variant covers both identical trees. A separate LF checkout of R3 supplied the historical control.

## P2 retest

The R3 SQL probe selected a counterpart if either side's view changed. In the R4 probe, the member row is locked, each counterpart's own pair view is captured and compared after the status write, and the status change adds the member to the update set. Mailbox updates remain deduplicated and ordered. Notice cancellation remains in the same transaction. [Status probe](https://github.com/RenzoGT/cubecore/blob/34c4b0192cdecded4b95c61cdb8c7e6af59a976c/docs/harness/proposals/dm-v1/database.test.mjs#L239-L263)

The independent cases use the submitted model and SQL helpers with separate assertions and synthetic members. For the primary case, create a request from A to B, let B decline, and verify that there is no conversation. Read A's Sent list and B's Received list in the model, or call `probe_view` in both directions in SQL. Record `dm_mailboxes.revision` for each SQL member or read the model snapshot. Suspend A, repeat suspension, reactivate A, then repeat reactivation. Read both views and revisions after each step. The sender's view is restored upon reactivation. The decliner's list stays empty at every step. In the model a suspended viewer's session receives `UNAUTHENTICATED`.

| Observation | Model at R3 and R4 | SQL at R3 | SQL at R4 |
| --- | --- | --- | --- |
| A/B revisions from decline through the four status calls | `[1,2] → [2,2] → [2,2] → [3,2] → [3,2]` | `[1,2] → [2,3] → [2,3] → [3,4] → [3,4]` | `[1,2] → [2,2] → [2,2] → [3,2] → [3,2]` |
| Suspend and reactivate B after A is active again | `[3,2] → [4,3] → [5,4]`. A loses and regains the Sent entry. B loses and regains mailbox access. | Outside the failing control | Same revisions. A's pair view disappears and returns. B's pair view stays empty. |
| A changes status with a declined request to B and a pending request to C | `[1,0,1]` per transition. An unrelated member stays unchanged. | The SQL mixed case below also includes an accepted conversation. | The delivered matrix expects `[1,0,1]` per transition. |
| Add an accepted conversation with D to the SQL mixed case | SQL-only case | `[1,1,1,1]` per transition | `[1,0,1,1]` per transition. C's and D's views disappear and return. B's stays empty. A advances once. C's old notice stays cancelled after reactivation. |

R4 adds eight status vectors covering each actor in waiting, declined, withdrawn and accepted cases. The existing suites retain controls for sender-side block and mailbox changes, revoked received-list rows and report evidence, acceptance replay and read-position eligibility, and reverse consent after a withdrawal or decline. The SQL suite retains notice cancellation, revocation versus send, withdrawal versus listing, cross-counterpart suspension, budget serialization and eight-connection contention. The R3 negative control uses the exact historical SQL and fails both revision assertions after checking the views, including both status transitions. It reproduces an invalidation with no change in the recipient's view.

## Commands and results

Windows, Node `v24.13.0`, pnpm `9.11.0` and PostgreSQL server and client `17.12`. PostgreSQL used the existing server tools in `../be4-tools/postgres17/bin` and the client in `../learn-r1-scratch/client`, with the server bin on PATH for client DLLs. The cluster bound only to `127.0.0.1:55516`. Each SQL run created and dropped its own database, applying migration Up sections 1–6, the sketch and the test functions. No install was needed. Verified line endings and Git content across eight proposal files, six service SDL files and six SQL migrations for each variant. The specs check used tracked link targets in the sparse checkout.

| Check | Observed result |
| --- | --- |
| `git ls-remote origin refs/heads/docs/dm-contract-r2 refs/heads/docs/herdr-16-retest-r4` | Sandbox SSH denied port 22. Authorized retry exited 0 and confirmed the pinned proposal SHA. The report ref was absent at that check. |
| `git diff --check 2bc8d31 34c4b01` | Exit 0. |
| `node --test --test-timeout=25000 docs/harness/proposals/dm-v1/contract.test.mjs` | R4 LF and CRLF each 50/50, exit 0. |
| `node --test --test-timeout=25000 docs/harness/proposals/dm-v1/database.test.mjs` | R4 LF and CRLF each 13/13, zero skipped, exit 0. |
| `node --test --test-timeout=25000 docs/harness/proposals/dm-v1/independent-model.test.mjs` | R4 LF and CRLF and R3 LF each 1/1, exit 0. The scratch script reused the shipped model fixture and added the case above. |
| `node --test --test-timeout=90000 docs/harness/proposals/dm-v1/independent-sql.test.mjs` | R4 LF and CRLF each 2/2, exit 0. R3 LF 0/2, expected exit 1. The scratch script reused the SQL fixture and added the two independent cases above. |
| `pnpm check:specs` and `pnpm test:harness` in the R4 checkout | Specs exit 0 in both variants, 123 files and 43 acceptance IDs. Harness LF 4/4, exit 0. |
| `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` on the report branch | Specs 122 files and 43 acceptance IDs, harness 4/4, staged whitespace clean. All exit 0. |

The initial sparse checkout needed tracked link targets before the specs checker passed. `initdb` logged restricted-token errors 87 and 3 and completed successfully. Direct server startup succeeded. After the tests, the disposable cluster was stopped and the scratch copies were removed.

## Limits, rollback and author follow-up

SOCIAL-06 has proposal-level evidence for participant access and revocation. SOCIAL-07 has proposal-level coverage for private report deduplication and reviewer access. The R4 verdict covers the declined-request status regression, with the existing suites as controls. Live sessions, selection-aware GraphQL marking for requests and messages, actual cache invalidation, the production notice worker, time-driven eligibility, devices and sustained load remain unverified. Post moderation, media revocation and orphaned comments are outside dm-v1. The current Go Block transaction still needs the proposed ascending lock order before integration. Keep messaging disabled and the open contact and moderation policies with their owners.

The author can carry the per-view revision rule and regression vectors into the eventual transaction and resolver tests. Verify the same asymmetric and mixed cases against the real session, mailbox and client invalidation paths before product acceptance. If the proposal is integrated and needs rollback, revert R4 evidence `34c4b0192cdecded4b95c61cdb8c7e6af59a976c` and then R4 fix `b53ed860a8b0d75dca0a3cac7b89534df0a109e6`. That restores R3 and reopens the P2. The report can be reverted independently. These are repository-only changes with no database recovery step.
