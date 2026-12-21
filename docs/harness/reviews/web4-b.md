# WEB4-B independent review

[Review packet at 4ed929e](https://github.com/RenzoGT/cubecore/blob/4ed929e7f2f5d54e2ca0a4986a22959accef73e7/docs/harness/prompts/web4-b-review.md) · [Assignment at 4d255f1](https://github.com/RenzoGT/cubecore/blob/4d255f1843ba77c17bbe47ab2ce6672fd457e5f7/docs/harness/prompts/web4-b.md) · [Executor report at the tested head](https://github.com/RenzoGT/cubecore/blob/1e9030e809dd08845ce41e847362f24a2e1b4182/apps/web/review/WEB4-B/README.md) · [Integration interfaces](../web4/interfaces.md) · [BE4 contract](../../../services/api/docs/posts-contract.md)

**BLOCKED for `1e9030e809dd08845ce41e847362f24a2e1b4182`.** The composer, the IndexedDB extension and the recovery journal hold up under every concurrency, session, quota, clock and replay probe, with one exception. With the real BE4 semantics, a pending create or edit whose post was later deleted can never be resolved: BE4 answers every replay with `UNAVAILABLE`, B keeps the journal entry, and the private draft can be neither edited nor discarded. The Timer re-entry for that attempt lands on the same dead end. The fixture never produces this case because it returns a tombstone receipt that BE4 does not send for a create replay. One P2 blocker, two P3 findings and six integration risks follow. The coordinator owns the board, the PR and the merge.

| Finding | Severity | Verdict |
| --- | --- | --- |
| WEB4-B-R1 deleted receipt leaves an unresolvable pending draft | P2 | Blocking |
| WEB4-B-R2 time value and words split mid-token at 320 px with 200% text | P3 | Non-blocking |
| WEB4-B-R3 pending state repeats the same sentence as alert and status | P3 | Non-blocking |

## Revisions

| Reference | Full SHA |
| --- | --- |
| Tested head, `origin/feat/social-composer` at review start and end | `1e9030e809dd08845ce41e847362f24a2e1b4182` |
| Implementation commit | `560608380c5fc4dda10eac56a838d817adb24f8a` |
| Assigned base and merge-base | `488cbe3bce7ba502245e564cc97547424740cbe2` |
| Fetched main, base of this report | `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44` |
| Simulated merge tree with main (clean, no conflicts) | `09ce2c551a9e1e906fd5ba6d34901c5c7c3932ce` |
| DATA reviewed binding, read-only | `393905b37bbb5ab89ef47b567d10f23bb76dfd54` |
| DATA on main (newer, accepted) | `5c5af146b5e18dafdb73410da81d2fd22b27be69` |
| A receipt navigation, read-only | `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` |
| A newer head, read-only | `e3a4087c1b0785d9c4b8055b2e063dd2417d3085` |

- The branch has two commits on the base: `5606083` (implementation) and `1e9030e` (review README and two WebM clips). No merge commits. Changed paths stay inside `apps/web/features/social/composer/`, `apps/web/tests/social/composer/`, `apps/web/review/WEB4-B/` and the allowed `apps/web/features/post-drafts/` and `apps/web/tests/post-drafts/harness.ts` extensions. No root, lockfile, route, `packages/ui`, Go or harness edits.
- The branch did not move during the review, so no delta needed retesting.
- Newer heads and affected contracts: DATA moved to `5c5af14` on main (`0b6fe3b` changed `client.ts`, `error.ts`, `upload.ts`, `social.graphql`). `ComposerClient` stays structurally assignable to the merged `SocialClient`, method by method and as a whole object, with no casts (scratch type probe on the merge tree, `tsc --noEmit` exit 0, removed). A moved to `e3a4087`; `feed/links.ts` and `feed/types.ts` are unchanged since `b3323ae`. A's `receiptDestination` returns `{ kind: "post", postId }` only for a non-deleted receipt, which matches B's `onNavigate` shape and A's `Destination` accepts B's `composer` entries with `draftId` or `attemptId`.

## WEB4-B-R1 · Deleted receipt leaves an unresolvable pending draft (P2, blocking)

**Files.** `apps/web/features/social/composer/controller.ts:772-777` maps a definitive `UNAVAILABLE` (and `IDEMPOTENCY_CONFLICT`) to `RECEIPT_UNAVAILABLE` and keeps the journal entry. `apps/web/features/post-drafts/store.ts:294` refuses `discard` while `pending` exists. `apps/web/features/social/composer/ComposerScreen.tsx:431-442` renders only "Check publication" in the pending state, and `controller.ts:306` and `:330` refuse every edit. `controller.ts:258` reopens the pending draft for a Timer `attemptId`. The fixture `apps/web/tests/social/composer/harness.tsx:223` answers a deleted replay with `{ ...receipt, deleted: true }`, a shape BE4 never returns for a create replay.

**Backend behaviour, measured.** BE4 checks the stored receipt first and then calls `readPost`, which filters `deleted_at IS NULL` (`services/api/internal/social/publication.go:314-322` and `:477-485`). The accepted suite already asserts it (`services/api/internal/app/social_test.go:293`). A scratch Go test against PostgreSQL 17 committed a create and an edit, deleted the post, then replayed both with the original arguments: both returned `UNAVAILABLE`, and again after the clock advanced 11 minutes. The replay can never become `STALE_PREVIEW`, so the journal never clears.

**Reproduction.** Scratch probe `zz-probe.test.mjs` P1 and P11 on a copy of the production harness whose create replay throws `UNAVAILABLE` when the receipt exists:

1. Create a text or Timer post, review, publish with a lost acknowledgement. The draft shows "Publication is unconfirmed".
2. Delete the post elsewhere (fixture flag `replayUnavailable`).
3. Press "Check publication", then try `discard()`, close to the draft list and reopen the Timer attempt.

| Expected | Observed at `1e9030e` and on the merge tree |
| --- | --- |
| A replay that proves the committed post no longer exists settles the matching journal entry like a deleted receipt: no navigation, the deleted copy, and the draft removed only if its revision still matches. Or the member gets an explicit way to discard the private draft. No new create is sent | `issue: RECEIPT_UNAVAILABLE`, `pending: true`, the only buttons are "×" and "Check publication", `discard()` fails with `PUBLICATION_PENDING`, one stored draft keeps `pending`, the draft list shows it as unconfirmed forever, and reopening the same `attemptId` returns the same pending draft (P11 `sameDraft: true`). The caption and selections stay in IndexedDB with no supported way to remove them short of clearing site data |

**Minimum correction.** In `send()`, treat a definitive `UNAVAILABLE` on a journaled create or edit as the deleted-receipt outcome: call `settlePublication(draftId, key, true)` (which already keeps a newer revision), set the deleted state, and never navigate or create. Keep `PUBLICATION_PENDING` for `unknown` outcomes. For `IDEMPOTENCY_CONFLICT`, which also never self-heals, offer an explicit "discard private draft" action that clears only the matching journal entry after a confirmation. Change the fixture so a create or edit replay after deletion throws `UNAVAILABLE` like BE4, keep the tombstone case only for `deletePost`, and add browser cases for create, edit and Timer re-entry.

**Retest.** Rerun probe P1 and P11 against the fixed head with the BE4-shaped fixture: no pending entry remains, no navigation, no second create, a newer revision written in another tab survives, and the Timer attempt opens a usable draft. Rerun the composer suite, post-drafts, `pnpm verify`, and the scratch Go test above.

## WEB4-B-R2 · Time and words split mid-token at 320 px with 200% text (P3)

**File.** `apps/web/features/social/composer/composer.module.css:16` sets `overflow-wrap: anywhere` on the whole screen. **Reproduction.** Preview at 320 × 700 with root font size 200%, either locale (`stills/preview-pt-BR-light-320x700-200.png`). **Observed.** The result renders as `10.` on one line and `00` on the next, and words break without hyphens (`razoavelment` / `e`, `publicaç` / `ão` in the pending button). No horizontal overflow was measured. **Expected.** The time stays one token; words wrap at word boundaries. **Minimum correction.** `white-space: nowrap` on `.resultValue strong`, and `overflow-wrap: break-word` instead of `anywhere` for prose and buttons. **Retest.** The same 320 px 200% stills in both locales, plus the overflow check.

## WEB4-B-R3 · Pending state repeats one sentence twice (P3)

**File.** `ComposerScreen.tsx:382-386` and `:431-433`. After a lost acknowledgement the screen shows the `PUBLICATION_PENDING` error as `role="alert"` and the same sentence again as `role="status"` (`stills/pending-pt-BR-dark-320x700-200.png`). Screen readers announce it twice. **Minimum correction.** Suppress the alert when `issue === "PUBLICATION_PENDING"` and the pending notice is visible. **Retest.** One announcement in the pending state, axe clean.

## What was verified

Probes ran in a separate checkout at `1e9030e` with scratch files (`zz-probe-harness.tsx`, `zz-probe-server.mjs`, `zz-probe.test.mjs`, `zz-capture.mjs`). The probe harness is the executor's harness plus a server clock (`performance.timeOrigin + performance.now()`) that ignores device `Date` shifts, a configurable preview TTL, a held preview, an injectable create error, a BE4-shaped deleted replay and a same-member `rotate()`. Production components, the real draft store and real browser IndexedDB were used throughout. The same probes passed with identical outcomes on the simulated merge tree.

| Area | Result |
| --- | --- |
| Same-member session rotation | During a held PUT, rotation closed the controller, the late progress and completion were ignored, no status call followed and the stored draft revision and `mediaId` were unchanged. During a held preview, rotating without aborting the old signal still closed the controller at the next await, with no review and no journal |
| A/B during deferred preview and create | Switching to B while A's preview was held left B with no drafts and no review. The executor's case covers held upload and create |
| Lost acknowledgement, offline restart | After reload and reconnect, zero creates were sent until "Check publication". The replay arguments were byte-identical to the original (`candidate`, `previewId`, `idempotencyKey`) and equal to the stored journal entry. The executor's case covers the edit journal (`postId`, `expectedRevision`, `candidate`, `previewId`, `operationId`) |
| Simultaneous tabs | While tab A's create was held, tab B saw the pending draft and its recovery got `PUBLICATION_BUSY` from the Web Lock. After A lost the acknowledgement, B's explicit recovery sent the same key and settled one receipt. One effect in total |
| Newer edits before an older receipt | The executor's case keeps the newer revision. `settlePublication` deletes only when the revision matches |
| Storage quota | Quota on the video marker write left no attachment and a visible error. Quota during settlement after a committed create kept the journal; explicit recovery replayed the same key, settled once and navigated once |
| Replacement during processing | Replacing while a status poll for the first upload was held ignored the late READY, abandoned the first upload and published with the second `mediaId` only |
| Upload lifecycle | Bounded poll (8 checks, about 17 s), explicit recheck without a new PUT, interrupted PUT retried with the same operation, FAILED and EXPIRED with a fresh operation, cancel keeps the attachment as blocking, revocation (`UNAVAILABLE` status) blocks preview, missing bytes after restart ask for reselection and never silently drop the video. BE4 `beginUpload` replays return a fresh grant while UPLOADING (`media.go:81-121`), so the paused retry path is valid |
| Preview expiry and device clock | Server TTL fixed at 3 s, device clock 0, +120 s and −120 s. At 0 and +120 s the local check refused the stale preview (no create). At −120 s the client sent one create after server expiry; the server answered `STALE_PREVIEW`, the journal was cleared, the draft kept its revision, no post. With the BE4 10-minute TTL all three offsets published once. Measured behaviour is safe; skew reconciliation is an INT concern |
| Private storage | During an active upload, all IndexedDB stores contained no capability URL, `grant`, `blob:` URL, Blob or byte array. `sessionStorage` and cookies were empty |
| Contract fields | DNF, `+2`, selected averages, optional fields unchecked by default, server-narrowed audience, METHOD and EQUIPMENT never sent, `lesson: null`, Solve only from the server card, time card alone without video. Covered by the executor's suite and spot-checked in captures |
| Terminal rejections while pending (fixture) | `MEDIA_FAILED` and `INVALID_INPUT` keep the journal; real BE4 maps those to `STALE_PREVIEW` after the preview check, so they clear on the next explicit recheck. `IDEMPOTENCY_CONFLICT` stays pending, see R1 |
| UI-01/04 | 120 layout measurements (two locales × two themes × draft, preview and pending × 320 × 700, 390 × 844, 430 × 932, 844 × 390, 1440 × 900 × 100% and 200% root text): zero horizontal overflow, zero clipped controls. Axe WCAG 2.0/2.1 A/AA on draft, preview and pending: zero violations in all four combinations. Preview focuses its heading; keyboard Tab reaches Publish with a 2 px solid outline; reduced motion and touch emulated |

## Commands and exit codes

Node 24.24.0, pnpm 9.11.0, Chrome for Testing 159.0.8154.112 on Linux, Go 1.27.5 toolchain, PostgreSQL 17 from `services/api/compose.yaml` under a separate Compose project. Tools: `npm install --prefix <tools> --no-package-lock esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1`. All harnesses use dynamic loopback ports.

| Command | Head `1e9030e` | Merge tree `09ce2c5` |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | 0 |
| `pnpm verify` | 0 | 0 |
| `pnpm --filter web test:training` | 0, 54 tests | 0, 59 tests |
| `node apps/web/tests/social/composer/browser.test.mjs <tools>` | 0, 13 of 13 | 0, 13 of 13 |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0, 5 of 5 | 0, 5 of 5 |
| `node apps/web/tests/training/browser.test.mjs <tools>` | 0, 7 of 7 | 0, 7 of 7 |
| `node apps/web/tests/training/be2-browser.test.mjs <tools>` | 0, 2 of 2 | 0, 2 of 2 |
| `node apps/web/tests/web1.test.mjs`, `web2.test.mjs`, `web2-ui.test.mjs` | 0 each: 6, 11, 8 passed (WEB2-UI skips its optional 16-view capture) | Not rerun, no shared path changed |
| `node --test apps/web/tests/motion/unit.test.mjs` | Not on base | 0, 10 of 10 |
| `node apps/web/tests/motion/browser.test.mjs <tools> <out>` | Not on base | 0, 22 of 22 |
| `node --test apps/web/tests/social/data/unit.test.mjs` | Not on base | 0, 14 of 14 |
| `node apps/web/tests/social/data/browser.test.mjs <tools>` | Not on base | 0, 1 of 1 |
| `zz-probe.test.mjs` P1 to P11 (scratch) | 0, 11 of 11 (P5 and P10 rerun after a probe fix) | 0, 10 of 10 (P11 run on head only) |
| `zz-capture.mjs` (scratch) | 0, 120 rows, 0 overflow, 0 axe violations | Not rerun |
| `go test ./internal/app -run 'TestSocialPublishAndRevoke\|TestSocialPreviewExpiryAndConcurrentDelete'` with `CUBECORE_API_REQUIRE_DB_TESTS=1` | 0 (main `b65fa17`, Go unchanged by B) | Same tree |
| Scratch `TestZZReviewDeletedReceiptReplay` | 0, logs `UNAVAILABLE` for both replays | Same tree |
| `pnpm check:specs`, `pnpm test:harness` on this report (branch from `b65fa17`) | 0 (102 files, 43 IDs), 0 (4 of 4) | |

A type-binding probe on the merge tree assigned every DATA method and the whole `SocialClient` to `ComposerClient` (`npx tsc --noEmit -p apps/web`, exit 0) and was removed. Scratch probes, JSON results, sanitized logs and stills are kept outside the repository in the project files under `web4-b-review/`. They contain only synthetic accounts and fixture IDs.

## Integration risks for WEB4-INT

1. **Upload progress.** DATA's `putUpload` uses `fetch` and reports `0` and the final total only. B shows only reported bytes, so a real transfer reads `0 / N B` until processing. Intermediate progress needs an XHR or streaming transport in DATA.
2. **Upload time budget.** DATA aborts a PUT after 120 s and B aborts the whole upload task after 150 s (`controller.ts:403-407`). A 32 MiB file needs about 2.2 Mbit/s sustained; slower links never finish, although each explicit retry reuses the same operation and a fresh grant until the 15-minute upload lifetime ends.
3. **Clock skew.** Preview expiry is checked against the device clock (`controller.ts:839`). At −120 s the client sends a create the server must reject; at large positive skew the member can never confirm. Reconcile with the feed lease and DATA grant handling in INT.
4. **Rollback.** Older v1 readers validate exact keys and `list()` maps every record through that validation, so one record with `pending` or `editRevision` makes the whole draft list fail for that owner after a rollback. Keep a reader for the extension until journals and edit drafts drain.
5. **Session lock.** DATA serializes every call behind the identity lock (DATA R3). Upload polling, preview and create share that queue.
6. **Not exercised here.** Integrated Timer route, real provider processing, mounted API transport, cookie renewal during upload, physical iOS and Android, Safari, Firefox, display cutouts and screen readers. The executor's WebM clips were inspected only by name; this review captured stills, not recordings.

## Rollback

B is unmerged and unmounted, so rejection needs no action. After a later merge, unmount the composer entries first, keep both IndexedDB databases, and keep a reader that understands `pending` and `editRevision` until every journal entry and edit draft resolves. Never clear IndexedDB to roll back, because it also holds unrelated private training work.

## Correction prompt for the executor

```text
Correct WEB4-B on feat/social-composer in https://github.com/RenzoGT/cubecore, starting from 1e9030e809dd08845ce41e847362f24a2e1b4182 in an isolated checkout. Fetch origin, preserve existing work, keep the base 488cbe3 lineage and do not merge main or sibling branches. Read docs/harness/reviews/web4-b.md on docs/web4-b-review.

Fix WEB4-B-R1 (P2). BE4 answers a create or edit replay with UNAVAILABLE once the committed post was deleted (services/api/internal/app/social_test.go:293), forever. In apps/web/features/social/composer/controller.ts send(), treat a definitive UNAVAILABLE on a journaled create or edit as the deleted-receipt outcome: settle only the matching journal entry with settlePublication(draftId, key, true), keep any newer revision, show the deleted copy, never navigate and never create. Keep unknown outcomes pending. For IDEMPOTENCY_CONFLICT add an explicit, confirmed "discard private draft" action that clears only the matching entry. Make the test fixture match BE4: a create or edit replay after deletion throws UNAVAILABLE; the tombstone receipt belongs to deletePost. Add browser cases for create, edit and Timer attemptId re-entry after deletion, including a newer revision written in another tab.

Fix WEB4-B-R2 and R3 (P3) if cheap: keep the result time on one line (no split of 10.00) and wrap words at boundaries at 320 px with 200% text instead of overflow-wrap: anywhere; do not announce the pending sentence twice.

Stay in apps/web/features/social/composer/, apps/web/features/post-drafts/ (minimal), apps/web/tests/social/composer/ and apps/web/review/WEB4-B/. With Node 24 and pnpm 9.11.0 run pnpm install --frozen-lockfile, pnpm verify, pnpm --filter web test:training, the composer and post-drafts browser suites and the training regression suites with esbuild@0.25.12, playwright@1.58.2 and axe-core@4.11.1. Update the review README with the new head, commands and exit codes. Check staged paths and git diff --cached --check, commit in English, push only feat/social-composer, verify the remote head and report to Renzo in Portuguese. No force push, merge, PR, board edit or deployment.
```
