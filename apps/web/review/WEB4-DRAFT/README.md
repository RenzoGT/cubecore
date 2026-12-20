# WEB4-DRAFT · Private device drafts

Implementation base `164d4ef5465e9870edebbea697dd810da7816edf` (G1). Branch `feat/private-post-drafts`. Local contract `posts-v1` at `585aff3e4aab96c5884cabe83f9e4d452495a1ed`. [Execution packet](https://github.com/RenzoGT/cubecore/blob/585aff3e4aab96c5884cabe83f9e4d452495a1ed/docs/harness/prompts/web4-draft.md) · [Contract](https://github.com/RenzoGT/cubecore/blob/585aff3e4aab96c5884cabe83f9e4d452495a1ed/docs/harness/posts-v1/README.md) · [Cases](https://github.com/RenzoGT/cubecore/blob/585aff3e4aab96c5884cabe83f9e4d452495a1ed/docs/harness/posts-v1/examples.json)

## Integration

Use [privateDraftStore](../../features/post-drafts/store.ts) with the same training database connection and verified access returned by the existing training session flow. Bind composer state and pending callbacks to that access generation and clear the displayed draft and preview when the existing [access watcher](../../features/training/browser-access.ts) locks. Reopen the store with newly verified access after a switch, expiry or sign-out. Browser-profile access and same-origin script execution are outside this account boundary.

- `create()` creates an empty text draft. `create({ attemptId })` opens a draft linked to the current member's training record. Pass a known profile visibility to default to members where appropriate. The default otherwise is approved followers. The draft retains its selected audience across reconnects.
- `list()` sorts newest update first and breaks ties by draft UUID ascending. `resume(draftId)` reads the durable record. `edit(draftId, revision, patch)` and `discard(draftId, revision)` compare revisions in the transaction. After a conflict, reload before retrying. Keep unsaved input in the same-generation caller after a failed save. If access was lost while a commit was finishing, reopen as the same owner and inspect the durable revision before retrying.
- Revisit the current training result and explicitly pass `attemptId` in an edit to adopt a new acknowledged revision. A null `attemptId` unlinks the attempt. Changing the link resets previous shares unless the edit supplies a new selection. An initial pending create uses a null revision until the member reviews the acknowledged result.
- Call `preview(draftId)` after edits and on reopening the preview. Recompute on relevant training or draft changes. It returns local scoring and opt-in display values separately from the allowlisted `candidate`. A blocked preview has a null candidate. Never serialize the draft or the local scoring projection as an API request. A pending or conflicted attempt or average window needs sync or review. Method and equipment need authoritative records. A time alone is an ordinary card. Stacked +2 results remain in training until a publication mapping supports them.
- A draft may retain only attachment and media IDs. Every attached video blocks the local candidate pending BE4 ownership and readiness. Lesson references block pending BE5 revision verification. This package provides no browser entry point or mechanism for publication.

Draft storage uses `cubecore-post-drafts` version 1, keyed by owner and draft UUID. The current training gate authorizes every operation and is rechecked on return. Gate transitions and admitted draft writes serialize with a same-origin Web Lock. An admitted write commits or aborts under its original owner before a queued gate transition. The write checks expiry before changing the record. The library fails closed for mutations without Web Locks. Training schema, queues and service-worker assets require no migration for this package. An unsupported stored schema or database version fails closed. A quota error or aborted write preserves the last durable revision.

## Run the evidence

Use Node 24, pnpm 9.11.0 and installed Google Chrome. Run from the isolated checkout root. Browser tooling lives outside the source tree or under ignored `node_modules`.

```powershell
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter web test:training
$webTools = Join-Path $env:TEMP ("cubecore-draft-tools-" + [guid]::NewGuid())
npm install --prefix $webTools --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2
node apps/web/tests/training/browser.test.mjs $webTools
node apps/web/tests/training/be2-browser.test.mjs $webTools
node apps/web/tests/post-drafts/browser.test.mjs $webTools
```

The [draft suite](../../tests/post-drafts/browser.test.mjs) runs against a loopback origin with a disposable Chrome profile. It uses the real browser IndexedDB, access gate, training store, Web Locks and offline worker. The fixture supplies two synthetic enrollments and acknowledges training in local storage. It serves inert assets for offline relaunch. It has no account-provider or post endpoints.

## Observed evidence

Windows, Chrome 159.0.8154.108, Node 24.13.0 and pnpm 9.11.0.

| Acceptance | Action and observed result |
| --- | --- |
| SOCIAL-01 (local) | Created and edited a timer-linked draft. Closed Chrome, relaunched offline on the same profile and recovered the exact draft and pending result as A. B's list was empty and direct access returned `DRAFT_NOT_FOUND`. Sign-out locked the store. A recovered its pending work after returning. No server requests during those operations or after reconnect and fixture acknowledgement. |
| SOCIAL-01 (local) | Held a materialized read and a write waiting to start. Switched to B and released them. Both rejected with `ACCESS_LOCKED`. The old durable draft remained intact. |
| SOCIAL-01 (local) | Two tabs edited the same revision. One persisted and one received `DRAFT_CONFLICT`. Stale discard failed. Injected quota exhaustion preserved the saved revision and retry succeeded. An abort after issuing the IndexedDB write also preserved it. Expiry locked reads and writes. Future record and database versions were rejected. |
| SOCIAL-02/03 (local prerequisites) | A blank draft, pending timer attempt, stale or conflicted revision, deleted attempt and unresolved video all withheld the candidate. A regular 8,000 ms result matched the allowlist. +2 yielded 10,000 ms and DNF retained a result with null effective time. No local Solve badge was awarded. |
| SOCIAL-03 (local privacy) | Only selected scramble, Ao5 and Ao12 values appeared. A pending deletion in the Ao12 window required sync and the resulting incomplete average required reselection. Removing shares removed their values. Method was unavailable. Invalid, duplicate or extra fields and local media paths were rejected. |

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | Workspace dependencies installed from the pinned lockfile. |
| `pnpm verify` | 0 | Specs, harness, lint, type checks, API unit and end-to-end tests and builds. |
| `pnpm --filter web test:training` | 0 | 54 passed, 0 skipped. |
| `node apps/web/tests/training/browser.test.mjs $webTools` | 0 | 7 passed, 0 skipped. |
| `node apps/web/tests/training/be2-browser.test.mjs $webTools` | 0 | 2 passed, 0 skipped. |
| `node apps/web/tests/post-drafts/browser.test.mjs $webTools` | 0 | 5 passed, 0 skipped. |

The sandboxed training browser run exited 1 because esbuild could not traverse an ancestor directory. The rerun and final build used the normal Windows account. An exploratory Chrome quota override did not reproduce actual quota exhaustion. The committed suite injects `QuotaExceededError` on a draft write to test handling and separately tests a real transaction abort.

## Remaining WEB4 dependencies

Connect the composer entry point and generation-bound UI once the visual work is integrated. BE4 must supply approved upload limits, owned media resolution and cancellation, server preview, explicit confirmation, idempotent publication, and feed and revocation contracts. BE5 must supply reviewed lesson references. Run integrated SOCIAL-01 through SOCIAL-05 with two real accounts and measure old media grant expiry. Repeat offline recovery on physical Android and iOS devices. Browser storage eviction and recovery of local video bytes remain unverified.

## Rollback

Before integration, leave this branch unmerged. After integration, revert the implementation and its entry point, then rebuild the web assets. Keep both IndexedDB databases and the browser profile. Do not clear storage as part of rollback. Restore a compatible library before recovering retained drafts.
