# WEB4-B independent retest · correction round 1

[Draft PR #43](https://github.com/RenzoGT/cubecore/pull/43) · [Original review at ffc6a05](https://github.com/RenzoGT/cubecore/blob/ffc6a05547d5218c153a22838d08154e8b7cd2fa/docs/harness/reviews/web4-b.md) · [Correction packet at 5f73616](https://github.com/RenzoGT/cubecore/blob/5f736160fb78eafcb432b2f0d9df92f28bf48386/docs/harness/prompts/web4-b-fix.md) · [Retest packet at 58e7f9c](https://github.com/RenzoGT/cubecore/blob/58e7f9cf2b82612e45bc2d3672c86162958acaea/docs/harness/prompts/web4-b-retest.md) · [Executor runbook at the tested head](https://github.com/RenzoGT/cubecore/blob/78bdb4a12e09025a797952866f5a00d246c9c777/apps/web/review/WEB4-B/README.md)

**APPROVED for `78bdb4a12e09025a797952866f5a00d246c9c777`.** R1, R2 and R3 are corrected. The executor's new cases fail on the blocked head and pass on the corrected head. The settlement fires only on the exact envelope real BE4 returns after a deletion, decoded by the accepted DATA code. Unknown outcomes, unrelated errors, invalid receipts, session changes and account switches keep the recoverable journal. No blocker remains. The original integration risks still belong to WEB4-INT. The coordinator owns the board, the PR and the merge.

| Finding | Severity | Verdict | Evidence at `78bdb4a` |
| --- | --- | --- | --- |
| WEB4-B-R1 deleted receipt left an unresolvable pending draft | P2 | APPROVED | `controller.ts:782-811` settles only a `rejected` `UNAVAILABLE` by the journal key. Conflicts get a confirmed local discard (`controller.ts:845-868`). Create, edit, cold restart, Timer re-entry, newer revision in another tab, two-tab recovery, rotation and A/B switch verified |
| WEB4-B-R2 time and words split at 320 px with 200% text | P3 | APPROVED | `composer.module.css:16`, `:152` and `:155`. 0 of 120 layout rows split a time or a word (12 before) |
| WEB4-B-R3 pending sentence announced twice | P3 | APPROVED | `ComposerScreen.tsx:435` hides the alert while pending, and `:482` holds one status. One live region measured |

## Revisions

| Reference | Full SHA |
| --- | --- |
| Tested head, `origin/feat/social-composer` and PR #43 head at review start and end | `78bdb4a12e09025a797952866f5a00d246c9c777` |
| Fix commit | `38d53865e717f9a29c9fd00ae22e4146abb87773` |
| Blocked head | `1e9030e809dd08845ce41e847362f24a2e1b4182` |
| Assigned base | `488cbe3bce7ba502245e564cc97547424740cbe2` |
| Fetched main, base of this report | `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44` |
| Simulated merge tree with main (clean) | `1e74792ec141244029c26b63d3b52804dc99b48f` |

- `38d5386` changes `ComposerScreen.tsx`, `composer.module.css`, `contracts.ts`, `controller.ts`, `copy.ts`, the composer harness and the composer browser suite. `78bdb4a` changes only `apps/web/review/WEB4-B/README.md`. No root, lockfile, post-drafts, Go, DATA or shared paths changed. The branch has no merge commits.
- `git diff --check` exited 0 for `1e9030e..78bdb4a` and `488cbe3..78bdb4a`. PR #43 is open, in draft, with merge state `clean`. [Verify CubeCore passed](https://github.com/RenzoGT/cubecore/actions/runs/50945612157/job/157272179090) on `78bdb4a`.
- `contracts.ts` replaces `definitive()` with `rejectionCode()`, which returns `error.code` only for `outcome: "rejected"`. Display still uses `issueCode()`. The `ComposerClient` shape is unchanged. A receipt is now accepted only with `deleted: false` and the expected revision: 1 for a create, `expectedRevision + 1` for an edit (`controller.ts:812-819`). These match BE4's create and edit receipts and replays.
- The executor's runbook delta is accurate against what this retest observed. Its combined tree `47317a0` used `38d5386`; this report's tree uses `78bdb4a`. The two differ only in the runbook.

## R1 · Deleted publication outcome

### Real BE4, separate from the browser

Go 1.27.5 with PostgreSQL 17.12 under a separate Compose project from `services/api/compose.yaml`, on the merge tree (Go is identical on `b65fa17`).

| Command | Exit | Observed |
| --- | --- | --- |
| `go test ./internal/app -run 'TestSocialPublishAndRevoke\|TestSocialPreviewExpiryAndConcurrentDelete' -count=1 -v` with `CUBECORE_API_REQUIRE_DB_TESTS=1` | 0 | Accepted assertions, including a create replay after deletion returning `UNAVAILABLE` (`services/api/internal/app/social_test.go:293`) |
| Scratch `TestZZReviewDeletedReceiptReplay` (committed create, committed edit, delete, replay both, advance 11 minutes, replay both) | 0 | Both replays answered HTTP 200 with `{"errors":[{"message":"resource unavailable","path":["createPost"],"extensions":{"code":"UNAVAILABLE"}}],"data":null}` (same for `editPost`), before and after preview expiry |

`publication.go` checks the receipt by member, operation and payload digest before calling `readPost`. Social code maps database failures to `RETRY_LATER`, and every fresh-write failure becomes `STALE_PREVIEW` (`staleOnChanged`). An authentication-time database outage returns HTTP 503. On these two mutations, a 200 `UNAVAILABLE` therefore means a matching committed operation whose post is gone. A different account replaying the same key finds no receipt and gets `STALE_PREVIEW`.

### DATA decoding reaches the controller

A scratch harness passed envelopes through the accepted `graphqlError` from `b65fa17` and threw the resulting `SocialError` from the fixture's create replay.

| Envelope | Decoded | Outcome in B |
| --- | --- | --- |
| Real BE4 200 `UNAVAILABLE`, `data: null` | `UNAVAILABLE`, `rejected` | Journal and draft removed, heading "The confirmed post was deleted.", 0 navigations |
| HTTP 503 `UNAVAILABLE` (authenticator outage) | `TRANSPORT`, `unknown` | Pending kept |
| 200 `UNAVAILABLE` with non-null data | `UNAVAILABLE`, `unknown` | Pending kept |
| `INVALID_INPUT` with reason `UNAVAILABLE` | `INVALID_INPUT`, `rejected` (unknown reason dropped) | Pending kept |
| `RETRY_LATER`, `UNAUTHENTICATED` | `unknown` | Pending kept |
| `MEDIA_FAILED` | `rejected` | Pending kept (BE4 returns `STALE_PREVIEW` here instead) |

### Browser probes

These ran on the production composer with real IndexedDB and Web Locks in Chrome for Testing 159.0.8154.112. The fixture services are synthetic. The fixture was audited against BE4. A replay compares the full arguments and answers `IDEMPOTENCY_CONFLICT` on a mismatch. It answers `UNAVAILABLE` after deletion regardless of expiry. A fresh edit of a deleted post is `STALE_PREVIEW`. Only `deleteFixturePost` returns a tombstone. One difference is harmless: the fixture's `post()` returns null for a deleted post where BE4 raises `UNAVAILABLE`. Both reach B's `ownedPost` as `UNAVAILABLE`.

| Probe | Result |
| --- | --- |
| Executor cases on the blocked head (corrected tests and harness overlaid on `1e9030e`) | Exit 1. The deleted create, the deleted edit and the conflict case failed (`RECEIPT_UNAVAILABLE`, no discard). The R2/R3 case failed (time 2 fragments, button 2, announcements 2). The ambiguous-reply case passed, as expected |
| Same cases at `78bdb4a` | All 5 pass inside the 18-case suite |
| Invalid receipts: tombstone for a create, revision 2 for a create, empty post ID | Pending kept, 0 navigations |
| Held deleted replay, then same-member rotation (old signal aborted), rotation without abort, switch to B | A's journal kept in all three. Controller closed. B had 0 drafts. 0 navigations |
| Two tabs recover after deletion | The second tab got `PUBLICATION_BUSY` while the first held the lock. The first settled and showed the deleted heading. The second then got `DRAFT_NOT_FOUND`. No new create, 0 navigations |
| Timer create deleted with no newer revision, reload, recover, reopen by `attemptId` | Completion `deleted`. Re-entry opened a fresh draft linked to the same attempt with its time (8.00). Review enabled. Only the original replay was sent |
| `IDEMPOTENCY_CONFLICT` | Only "Discard private draft" is offered. It opens a confirmation focused on its heading. "Keep draft" returns focus to the page heading and keeps the exact journal key. Confirming clears that entry. Another pending draft of the same owner kept its key. B's draft was untouched. A newer revision written in another tab before confirmation survived without the journal, and the Timer attempt reopened it. A stale discard after another tab had already resolved the journal removed nothing else |

The executor's suite also covers the deleted create after a cold Chrome restart with a newer revision written during a held replay, the deleted edit after reload, and the ambiguous network, authentication, media and invalid-receipt cases with byte-identical journals.

## R2 · 320 px at 200% text

The capture used the probe harness with reduced motion and touch, in both locales and both themes. It covered the draft, preview and pending states at 320 × 700, 390 × 844, 430 × 932, 844 × 390 and 1440 × 900, at 100% and 200% root text, for 120 rows. Each row measured line fragments per time token and per word with DOM ranges.

| Head | Split times or words | Horizontal overflow or clipping | Axe WCAG 2.0/2.1 A/AA |
| --- | --- | --- | --- |
| `1e9030e` | 12 rows: `10.00` in every 320 px preview, `publication`/`publicação` in the pending button, `razoavelmente`, `Embaralhamento` at 320 and 390 px | 0 | 0 violations |
| `78bdb4a` | 0 | 0 | 0 violations |

The executor's case independently measured one fragment for the time and the button word, with 320 px scroll width, in all four combinations.

## R3 · Single announcement

In the pending state at `78bdb4a` there is exactly one live region (`role="status"`) with the pending sentence. Focus lands on the page heading, and one Tab reaches "Check publication". An issue during recovery replaces the status text rather than adding an alert. The completed and deleted states move focus to the new heading.

## Commands and exit codes

Linux, Node 24.24.0, pnpm 9.11.0 and Chrome for Testing 159.0.8154.112. External tools came from `npm install --prefix <tools> --no-package-lock esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1`. Versioned suites ran unchanged. Diagnostic probes ran in separate checkouts.

| Command | Head `78bdb4a` | Merge tree `1e74792` |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | 0 |
| `pnpm verify` | 0 | 0 |
| `pnpm --filter web build` | 0 | 0 |
| `pnpm --filter web test:training` | 0, 54 | 0, 59 |
| `node apps/web/tests/social/composer/browser.test.mjs <tools>` | 0, 18 of 18 | 0, 18 of 18 |
| `node --test-name-pattern=WEB4-B-R …composer/browser.test.mjs <tools>` on `1e9030e` with corrected tests | 1, 1 of 5 (expected) | |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0, 5 of 5 | 0, 5 of 5 |
| `node apps/web/tests/training/browser.test.mjs <tools>` | 0, 7 of 7 | 0, 7 of 7 |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>` | 0, 2 of 2 | 0, 2 of 2 |
| `node apps/web/tests/web1.test.mjs`, `web2.test.mjs`, `web2-ui.test.mjs` | 0: 6, 11, 8 (+1 optional capture skipped) | Same |
| `node --test apps/web/tests/social/data/unit.test.mjs`, `node apps/web/tests/social/data/browser.test.mjs <tools>` | Not on branch | 0: 14, 1 |
| `node --test apps/web/tests/motion/unit.test.mjs`, `node apps/web/tests/motion/browser.test.mjs <tools> <out>` | Not on branch | 0: 10, 22 |
| Scratch `zz-r1.test.mjs` Q1 to Q8 | | 0, all pass (Q3 and Q5 rerun after a probe fix for re-enrolling A) |
| Scratch `zz-r1-capture.mjs` | `78bdb4a` code: 0 split rows. `1e9030e`: 12 split rows | |
| Real Go and PostgreSQL commands above | 0 | Same Go tree |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` on this report | 0 (102 files, 43 IDs), 0 (4 of 4), 0 | |

A type probe in the first review found `ComposerClient` assignable to the accepted `SocialClient`. No client type changed in this round. A's receipt contract is unchanged at `ba0ecc4` in `feed/links.ts` and `feed/types.ts`. `receiptDestination` returns `{ kind: "post", postId }` only for a non-deleted receipt, and B now never produces a published completion from a tombstone. Probes, JSON results, sanitized logs and before/after stills are in the project files under `web4-b-retest/`. They use only synthetic accounts and fixture IDs.

## Remaining risks and boundaries

- The conflict discard is offered only after the current controller observes the rejection. After a restart, the member presses "Check publication" once and BE4 repeats the conflict.
- A definitive `MEDIA_FAILED` or `INVALID_INPUT` on a journaled create keeps the journal. BE4 converts those to `STALE_PREVIEW` after the preview check, so this is fixture-only today. A future backend change must preserve that ordering or extend B.
- The original WEB4-INT risks remain: fetch-only upload progress, the 120 s and 150 s upload budgets, preview expiry by device clock, the rollback reader for extended draft records and DATA's serialized session lock.
- Not exercised: the integrated Timer route, real provider processing, the mounted API transport with live cookies, physical iOS and Android, Safari, Firefox, display cutouts and screen readers. The executor's WebM recordings predate this round and were not re-reviewed.

## Rollback

B is unmerged. Rejecting needs no action. After a merge, revert `38d5386` through review to restore the previous recovery behavior, unmount the composer entries first, preserve IndexedDB and keep a reader for `pending` and `editRevision` until journals drain. A revert brings back the deleted-post dead end, so prefer a forward fix.
