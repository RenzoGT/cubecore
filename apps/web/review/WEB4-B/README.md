# WEB4-B · Private composer review

| Item | Revision |
| --- | --- |
| Branch | `feat/social-composer` |
| Accepted BE4 code base | `488cbe3bce7ba502245e564cc97547424740cbe2` |
| Planning reference | `4d255f1843ba77c17bbe47ab2ce6672fd457e5f7` |
| Initial implementation | `560608380c5fc4dda10eac56a838d817adb24f8a` |
| PR #43 before R1 | `1e9030e809dd08845ce41e847362f24a2e1b4182` |
| Tested R1 fix | `38d53865e717f9a29c9fd00ae22e4146abb87773` |

The evidence commit follows the implementation. Resolve the checked-out handoff head with `git rev-parse HEAD`. The branch descends directly from the accepted BE4 code baseline.

- `apps/web/features/social/composer/` exports the controller, screens, injected contracts and locally scoped bilingual UI.
- `apps/web/features/post-drafts/` extends the existing owner-scoped store and projection with verified attachment status and a durable, revision-bound publication entry.
- `apps/web/tests/social/composer/` serves the production components in an isolated loopback harness. The existing post-draft test harness exports its reusable test-only training setup.
- `apps/web/review/WEB4-B/` contains this runbook and the paired recordings.

## Correction round 1

The test harness now uses BE4's create/edit replay error after deletion. The browser harness runs the production composer, authenticates with synthetic accounts and uses real IndexedDB and Web Locks. It keeps synthetic service receipts across browser processes so the cold restart replays the exact saved request. The separate backend retest uses the real BE4 GraphQL router with disposable PostgreSQL 17.12 and fixture identity and media services. [Independent review](https://github.com/RenzoGT/cubecore/blob/ffc6a05547d5218c153a22838d08154e8b7cd2fa/docs/harness/reviews/web4-b.md)

| Probe | Before at `1e9030e`, with corrected fixtures | After at `38d5386` |
| --- | --- | --- |
| R1 · Timer create with lost response, deletion, cold Chrome restart and another tab editing while replay was held | `RECEIPT_UNAVAILABLE` kept both the newer draft and the stuck journal | The first explicit check replayed the original request, settled the old journal and preserved the newer revision. Timer re-entry returned that draft and its time. Zero new previews, publications or navigation after restart. |
| R1 · Edit with lost response and deletion, then reload | The draft and its pending edit stayed in IndexedDB | The original edit arguments were replayed once. The deleted outcome consumed the matching revision. Zero create requests or navigation. |
| R1 · Ambiguous network, authentication, media and invalid responses | The exact journal stayed pending | Same outcome with the same arguments. An unknown UNAVAILABLE, a reason field resembling UNAVAILABLE and an invalid receipt were also insufficient to settle. |
| R1 · Definitive idempotency conflict | The pending draft had no discard action | The explicit discard asks for confirmation. Cancelling preserves the exact draft and journal. Confirming clears that journal using the same revision fence. The Timer record remains available and the write count stays at one. |
| R2/R3 · 320 × 700 at 200% root text, both themes and locales | The time and check-button word used two line fragments in all four combinations. The Portuguese prose probe also used two. Both an alert and a status repeated the pending sentence. | Each measured token occupies one line fragment. The pending sentence has one live region. The preview and pending views both measured 320 px scroll width in all four combinations. Axe found zero WCAG A/AA violations. |

The before probe exited 1 with four expected failures and the ambiguous-response case passing. To reproduce it, apply only the `apps/web/tests/social/composer/` diff between the pre-R1 and R1 revisions in a disposable checkout at the pre-R1 revision. Run the focused browser command after the build.

```powershell
node '--test-name-pattern=WEB4-B-R' apps/web/tests/social/composer/browser.test.mjs $tools
```

### Verified contract and recovery

At `b65fa17`, BE4's create/edit mutations check the receipt by actor, operation and exact arguments before reading the committed post. The author read returns UNAVAILABLE after deletion. On the fresh-write path, changes to the candidate, attached media and post revision invalidate the preview. DATA binds the current session and maps the mutation's verified rejection to `code: "UNAVAILABLE", outcome: "rejected"`. Transport failures and ambiguous responses keep the journal. B handles the definitive code only from the journaled mutation, settles by its exact key under the per-draft lock and uses the existing IndexedDB revision guard. The deleted outcome has no receipt ID. Only `deletePost` returns a tombstone. The discard option for a definitive conflict is local and becomes available after observing that rejection in the current controller. [BE4 publication service](https://github.com/RenzoGT/cubecore/blob/b65fa177ed63e0c37ea1cfa5695f28746bdb1e44/services/api/internal/social/publication.go) · [DATA error mapping](https://github.com/RenzoGT/cubecore/blob/b65fa177ed63e0c37ea1cfa5695f28746bdb1e44/apps/web/features/social/data/error.ts)

### Reproduce the separate main simulation

Use the tool pins in the runbook below. The simulation materializes a tree in a disposable detached worktree. Its HEAD stays at the fetched main revision. The tested tree was `47317a083be4a61b68af707bedb79009e971f740`.

```powershell
$mainRevision = 'b65fa177ed63e0c37ea1cfa5695f28746bdb1e44'
$fixRevision = '38d53865e717f9a29c9fd00ae22e4146abb87773'
$combined = Join-Path (Get-Location) '.worktrees/web4-b-r1-reproduce'
$tree = git merge-tree --write-tree $mainRevision $fixRevision
if ($LASTEXITCODE -ne 0) { throw 'Simulation produced conflicts' }
git worktree add --detach $combined $mainRevision
if ($LASTEXITCODE -ne 0) { throw 'Choose a new disposable worktree path' }
git -C $combined read-tree --reset -u $tree
```

From the combined directory, run the frozen install, production build and targeted suites below. Add `node --test apps/web/tests/social/data/unit.test.mjs` and `node apps/web/tests/social/data/browser.test.mjs $tools` for the DATA regression.

### R1 commands and exits

Windows 10 build 19045, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.113, esbuild 0.25.12, Playwright 1.58.2 and axe-core 4.11.1.

| Command | PR code | Combined tree |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | 0 |
| `pnpm verify` | 0 | 0 |
| `pnpm --filter web test:training` | 0 · 54 cases | 0 · 59 cases |
| Composer browser suite | 0 · 18 cases | 0 · 18 cases |
| Post-drafts browser suite | 0 · 5 cases | 0 · 5 cases |
| Training browser suite | 0 · 7 cases | 0 · 7 cases |
| BE2 browser suite | 0 · 2 cases | 0 · 2 cases |
| DATA unit and browser suites | DATA ships through main | 0 · 14 unit and 1 browser case |

The first R1 verification exited 1 on two unused test bindings. The corrected run passed above. The real BE4 test on fetched main ran `go test -count=1 -v -run '^(TestSocialPublishAndRevoke|TestSocialPreviewExpiryAndConcurrentDelete)$' ./internal/app` with Go 1.27.5 and required PostgreSQL tests (exit 0, two cases). The command `go test -overlay=<overlay.json> -count=1 -v -run '^TestSocialPublishAndRevoke$' ./internal/app` added edit replay and advanced the synthetic clock by 11 minutes before retrying the unchanged create and edit arguments. It logged UNAVAILABLE for both operations before and after expiry (exit 0). The overlay stayed in the disposable worktree's ignored tooling directory.

The R1 measurements come from desktop Chrome. Manual screen-reader and physical-device checks remain unverified. The browser composer and real GraphQL were exercised separately. The initial recordings below predate the R1 correction. For rollback of R1 alone, preserve IndexedDB and revert only the fix through review. A revert restores the old recovery behavior for deleted posts.

## Initial delivery evidence

Each recording shows a time card, an interrupted transfer, an explicit retry, processing, the Solve preview and a confirmed publication. All accounts, responses and clips in these recordings are synthetic. Storage, Web Locks, online/offline transitions, file selection, Blob metadata, object URLs, keyboard and touch events are browser features.

- [Light · Brazilian Portuguese](light-composer.webm)
- [Dark · English](dark-composer.webm)

| Check | Observed in Windows Chrome 159.0.8154.108 |
| --- | --- |
| SOCIAL-01 | Cold restart of a disposable Chrome profile offline restored the caption, time and attachment marker through IndexedDB. Video bytes disappeared at restart. Reconnect sent zero create operations. Account B's draft list was empty. An unacknowledged Timer attempt blocked preview. Acknowledging and explicitly refreshing the attempt allowed a time-card-only publication. |
| SOCIAL-02 | MP4 and WebM fixtures use real browser metadata. Selection rejected an unsupported MIME type. The UI displayed the exact transferred byte counts reported by the synthetic transport. Transfer completion left the draft in processing. Eight status polls exhausted the backoff budget, and explicit recheck recovered without another PUT. A denied status blocked preview. Replacement aborted the old transfer, ignored its late callback and used a fresh attachment ID. Cancelling kept a blocking attachment. The UI displayed server-confirmed abandonment only after an EXPIRED response. FAILED used a fresh upload operation. An interrupted PUT retried the original upload operation. Ordinary video and time-only previews omitted the Solve badge. |
| SOCIAL-03 | DNF with ready media rendered Timer and Solve, with no WCA label. Optional fields began unchecked, private profile preview narrowed a requested members audience to approved followers and only the selected scramble was sent. A lost create and a lost edit acknowledgement each replayed the original arguments after restart. The create replay succeeded after simulated expiry with no new preview. Two tabs confirmed against one draft while the first response was held. The second sent no mutation, and an intervening newer draft revision survived settlement. Delayed upload and create replies during A/B switches produced no B draft or navigation. A deleted fixture receipt produced no navigation. Local preview expiry and server stale responses required renewed review. A stale edit kept its caption. Simulated IndexedDB quota rejected the claim before any edit write reached the fixture. |
| UI-01, UI-04 | The production-mode component bundle fit the composer, preview and list at 320, 390 and 430 px, 844 × 390 landscape and 1440 × 900 desktop at 100% and 200% text in both locales and themes. The test used a real keyboard focus event, emulated touch and the system reduced-motion preference. Axe checked the preview against WCAG A/AA rules. |

**Evidence boundary.** The harness compiles with production React and serves the real components, real draft store and real browser IndexedDB on a disposable loopback port. Its local service worker caches only the fixture shell for the cold restart. Upload transfer, GraphQL results, receipt replay, profile settings, expiry, stale responses and the test-only identity are fixture behavior. The isolated BE2 regression exercises the existing production web route against its local test service. Provider processing, cookie renewal coupled to social and the composed Timer → real social post route remain for INT. Physical iOS/Android, Safari, Firefox and display cutouts were untested. Lesson binding belongs to BE5/WEB5. The legacy stacked non-DNF +2 restriction remains covered by the post-draft suite.

## Reproduce from the repository root

Observed on Node 24.13.0, pnpm 9.11.0 and system Google Chrome 159.0.8154.108. The harness and production regression servers choose a loopback port dynamically. Recording uses the FFmpeg build managed by the pinned Playwright package.

```powershell
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter web test:training
$tools = Join-Path (Get-Location) 'node_modules/.web4-b-tools'
$captures = Join-Path (Get-Location) 'node_modules/.web4-b-evidence'
npm install --prefix $tools --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node "$tools/node_modules/playwright/cli.js" install ffmpeg
node apps/web/tests/social/composer/browser.test.mjs $tools
node apps/web/tests/post-drafts/browser.test.mjs $tools
node apps/web/tests/training/browser.test.mjs $tools
node apps/web/tests/training/be2-browser.test.mjs $tools
node apps/web/tests/web1.test.mjs $tools
node apps/web/tests/web2.test.mjs $tools
node apps/web/tests/web2-ui.test.mjs $tools
node apps/web/tests/social/composer/record.mjs $tools $captures
```

| Observed command | Exit | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | Existing workspace lockfile, 801 packages |
| `pnpm verify` | 0 | Specs, harness, lint, types, Nest tests and production build |
| `pnpm --filter web test:training` | 0 | 54 cases |
| Composer browser suite | 0 | 13 cases |
| Existing post-drafts browser suite | 0 | 5 cases |
| Existing training browser suite | 0 | 7 cases |
| Existing BE2 browser suite | 0 | 2 cases |
| Existing WEB1, WEB2 and WEB2-UI browser suites | 0 | 6, 11 and 8 passed. WEB2-UI skipped its optional capture of all 16 views. |
| Recording script | 0 | Two 390 × 844 WebM recordings and six reproducible stills |

The initial sandboxed build exited 1 when Windows denied esbuild access to an ancestor directory. The complete check passed with the worktree's read access available. The final suite ran after a successful production build.

## Integration map for WEB4-INT

Create one controller per mounted entry, keyed by the session generation and the destination. Bind `getSession` to the current viewer plus the same generation and AbortSignal used for DATA. Abort the previous signal on any transition, including same-member rotation. Pass a `privateDraftStore(trainingDb, verifiedAccess)` for that viewer from the established training gate. The controller and the store check the owner independently. Close the controller on route teardown. Call `setOnline` from the integrated connectivity state. An authorized local enrollment permits private drafts while offline. Online status only enables explicit review and recovery.

| Entry | Contract |
| --- | --- |
| Timer share | After saving the Timer result, open `{ kind: "composer", attemptId }` with the assigned local attempt UUID. The controller resumes the existing draft for that attempt, preferring an unresolved publication. The revision must be acknowledged before preview. |
| Ordinary create and drafts | Use `{ kind: "composer" }` for a blank draft. DraftList emits `{ kind: "composer", draftId }` to resume. Supply the known profile visibility as the initial audience default. Unknown visibility defaults to approved followers. |
| Author edit | Use `{ kind: "edit", postId }`. An authorized author read seeds caption and audience and pins the post revision. Resume an existing private edit draft before reading a replacement revision. |
| Receipt navigation | Forward `onInvalidate({ kind: "post", postId })` to refresh authorized projections and `onNavigate({ kind: "post", postId })` to detail. A must fetch the authorized Post for that ID. The composer returns no published card and makes no Following membership decision. |
| Motion | `renderUpload` receives a serializable display state and `reducedMotion`. Map upload bytes, processing, ready and errors to the accepted UploadCube API. Accessible status text and byte progress are owned by B. `renderTimeCard` wraps the supplied result card and receives the same system preference for the Timer transition. Without slots, the content is static. `renderPreview` may supply the body of the preview card. B still renders the effective audience and sharing summary. |

### DATA binding

All GraphQL methods take the named argument object followed by `signal?: AbortSignal`. B consumes the unwrapped field and preserves its nullability. Bind DATA's methods directly and structurally typecheck them against `ComposerClient` in INT. Transport, renewal, CSRF and upload URL validation stay with DATA. [BE4 contract](../../../../services/api/docs/posts-contract.md)

| Method | Arguments and consumed result |
| --- | --- |
| `beginUpload` | `{ input: { operationId, bytes, mediaType, durationMs } }` → `{ upload, capability }`. Capability may be null. B checks size and metadata before issuing a grant request. |
| `putUpload` | `{ capability, file: Blob, onProgress(loaded, total) }` → `void`. Pass the exact capability object issued by DATA. It binds the grant by object identity. B uses byte values from the callback. |
| `uploadStatus` | `{ mediaId }` → authorized `UploadStatus`. B requires a matching ID and READY before supplying proof to the draft store. The schema has no owner field. B combines the authenticated DATA call, verified draft owner and current attachment ID. |
| `abandonUpload` | `{ mediaId, operationId }` → `UploadStatus`. Confirmed abandonment requires EXPIRED on the same ID. Local stop and failed abandonment leave server status unconfirmed. |
| `post` | `{ id }` → authorized Post or null. B consumes the author's opaque ID, post ID and revision, caption and audience. |
| `previewPost` | `{ candidate }` → effective preview, with expiry, shared and excluded fields, optional result and media, and server-owned Solve. |
| `createPost` | `{ candidate, previewId, idempotencyKey }` → `{ postId, revision, deleted }`. |
| `previewPostEdit` | `{ postId, expectedRevision, candidate: { caption, audience } }` → effective preview with the same nullable projections. |
| `editPost` | `{ postId, expectedRevision, candidate: { caption, audience }, previewId, operationId }` → receipt. |

The adapter's `code`, optional `reason`, optional `retryAfterSeconds` and `outcome: "rejected" | "unknown"` are the integration error shape. B uses reason/code for localized feedback and the definitive rejection code for the R1 settlement described above. Recovery is an explicit action. The original DATA revision reported 0 then the final byte count because its transport was fetch-based. A 204 only finishes transfer. The original binding notes use read-only inspection of DATA `393905b`, A `b3323ae` and Motion `e8b632c`. [Integration interfaces](../../../../docs/harness/web4/interfaces.md)

## Storage, responsiveness and rollback

The database remains `cubecore-post-drafts` version 1 with the `[ownerId, draftId]` key and owner index. Old v1 records remain readable without migration. The optional `pending` entry contains only the exact mutation fields and the source draft revision. `editRevision` pins an author edit. Browser tests write and reopen pending create and edit data through real IndexedDB. Keep the rendered draft stale check and journal claim separate from the transport. The IndexedDB claim runs under the existing access fence. A per-draft Web Lock serializes confirmation across tabs. A receipt consumes only the matching journal entry and deletes the draft only if its revision still matches. Captions and selected publication fields stay privately partitioned. Upload capability URLs, credentials and video bytes stay outside the draft database.

The centered column uses safe-area insets on all four sides, wrapped controls, a natural scrolling footer and visible focus outlines. Preview and recovery phases promote the screen heading to focus. The video is constrained to the column. The browser size checks observed zero horizontal overflow on the tested emulator configurations.

Roll back an unmounted branch through the coordinator's review workflow. After integration, remove entry points first and preserve both IndexedDB databases. A recovery-capable reader of the v1 extension must remain available until pending receipts and local edit drafts are resolved. Older readers strictly validate the previous record shape and can reject extended records. Clearing IndexedDB would also remove unrelated private and offline work.
