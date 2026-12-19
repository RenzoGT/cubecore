# Training timer, offline history and synchronization

**Proposed design · 18 December 2026** · [Product requirements](../product/prd.md) · [Beta sequence](../engineering/beta.md) · [Lesson integration](cube-3d.md) · [Feasibility evidence](../research/feasibility.md)

A returning member must be able to reopen the installed app in airplane mode, generate a fresh 3×3 scramble, complete five attempts, review an Ao5 and later sync exactly five records. The first build targets this journey. A complete practice timer adds more events, imports, statistics and multiple devices. No timing operation waits for GraphQL.

## Responsibility boundaries

| Component | Owns | Must stay off the timing path |
| --- | --- | --- |
| Next.js client | Keyboard, pointer, visible state, device lifecycle, local account gate | Server actions, background navigation and network requests |
| Pure TypeScript training logic | Input transitions, monotonic clock differences, penalties, statistics and event policies | React state timing, browser globals and animation frame counts |
| Scramble adapter | Generate by event, freeze notation, start the next request and discard stale work | Database or remote scramble service |
| IndexedDB adapter | Session, attempts, change queue, acknowledgements and per-account cursor | Uploading video and blocking on remote availability |
| Go training module | Authenticate, enforce ownership, validate revisions, recheck scoring, synchronize and authorize sharing | Client-supplied ownership, official result claims or trusted PB flags |
| PostgreSQL | Synchronized rows, unique operation receipts, revision history for sync and deletion markers | Long-running locks during an attempt |

Use the same table of test vectors in TypeScript and Go. A native client can implement these rules independently with a monotonic clock and local database. The API sends plain data, independent of a JavaScript puzzle library.

## Timing interactions

Capture the timestamp immediately from the input, before any UI updates. Use the original [event timestamp](https://developer.mozilla.org/en-US/docs/Web/API/Event/timeStamp) when valid relative to this page's time origin. Prefer a consistent monotonic source for each attempt. If the first event lacks a compatible timestamp, use [performance.now()](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now) for both edges. Flag a mismatched origin or negative interval. Store elapsed integer milliseconds with a separately recorded UTC occurrence time. A later wall-clock correction must never change an elapsed result. Render from the elapsed difference on animation frames. Pausing animation or losing frames cannot change the saved time.

| Current state | Input | Transition and effect |
| --- | --- | --- |
| Preparing | Valid scramble or reviewed lesson setup ready | Ready. Bind a unique presentation ID, event, mode and session to this exact sequence |
| Ready | Intentional press and release with inspection enabled | Inspecting. Start inspection on release. Give optional cues after 8 and 12 seconds |
| Ready without inspection, or Inspecting | Press and hold | Arming. After a configurable hold (proposed 300 ms), show a ready indicator. An early release cancels arming and leaves inspection running if active |
| Armed | Release of the same key or pointer | Running. Freeze the scramble, record the start instant and evaluate any inspection penalty |
| Running | Next valid stop press | Saving. Consume that input, compute duration once, commit attempt and outgoing change together, then show the result |
| Saving | Transaction fails | Retain the unsaved attempt in memory, show retry and export, warn on navigation. Never indicate it was saved |
| Review | Stop key lifted and next sequence ready | Permit a fresh start. Edits and deletions append their own change. Keep the last result visible |

- Accept Space and a dedicated touch area. Ignore key repeats, text inputs, modifiers, extra fingers and synthetic clicks following a pointer event. Use [pointer capture and cancellation](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events). Preserve normal scrolling outside the pad. A cancelled hold cannot launch a solve.
- Pause unrelated motion and data-heavy work during a solve. Announce ready, penalties and final time to assistive technology without narrating every frame. Never use color alone to signal readiness.
- If the page hides, freezes or reloads during inspection or a solve, mark the attempt interrupted and ask whether to discard or record a DNF. Record an in-progress marker asynchronously with its presentation ID. Clear it on completion and recover a stale marker on next open. Never reconstruct a PB from wall time. [Sleep behavior differs by browser](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now#ticking_during_sleep).
- Keep timing input separate from the lesson's keyboard shortcuts. When a timer is active the player is paused and detachable.

## Scrambles and event scope

Start with the pinned [cubing.js scramble API](https://js.cubing.net/cubing/scramble/). It supports event IDs, returns a promise for an algorithm and performs generation in a worker with prefetching. The [cube integration](cube-3d.md) covers packaging, licensing, worker dependencies and fallback.

```ts
// Browser adapter sketch. Production code must handle failure and stale responses.
const { randomScrambleForEvent } = await import("cubing/scramble")
const notation = (await randomScrambleForEvent("333")).toString()
```

1. Start initialization as soon as the authenticated training screen opens. Keep one request generation counter per active session. Ignore results from a previous event, session or mode. Let the library handle its own prefetch before introducing another worker.
2. Persist the shown notation, generator name and version with the attempt. Use that exact notation for the diagram, history and optional share. A consumed presentation cannot be assigned to a second normal solve. An explicit repeat is marked as practice on the same setup.
3. A missing generator shows a retry and optional manual scramble entry with its own source. A failed diagram leaves the exact text and timer usable. Never substitute a silent random-move fallback or a stale scramble.
4. Use a capability table keyed by event code with puzzle ID, generation support, scoring kind, inspection policy, diagram support and official date range as distinct fields. For example, `333`, `333oh` and `333bf` share geometry but differ in event behavior. A successful `333mbf` generator call alone does not build a multi-cube attempt. Add an ordered list of setups, solved and attempted counts and elapsed time for Multi-Blind. Fewest Moves needs a move count and an event-specific review flow. Disable unsupported modes explicitly.
5. Keep practice capability separate from WCA status. The [June 24, 2026 WCA announcement](https://www.worldcubeassociation.org/posts?page=1) adds FTO from **January 2, 2027** and retires Clock after the 2027 World Championship. Preserve historical Clock sessions. A [published FTO competition](https://www.worldcubeassociation.org/competitions/NorthStarMN2027/custom-tabs/New%20Event%20-%20FTO%20%28Face%20Turning%20Octahedron%29) illustrates advance scheduling. A puzzle engine can support `fto` before its official start.
6. Label generated sequences as training scrambles. The [library documents differences from mandatory competition generation](https://js.cubing.net/cubing/scramble/), including filtering. No generated scramble or local solve proves an official result.

## Scoring contract for the first 3×3 release

Use [WCA A3b and A4d](https://www.worldcubeassociation.org/regulations/#A4d) as the reference for ordinary inspection and [9f1–9f11](https://www.worldcubeassociation.org/regulations/#9f1) for timed result conventions. Version the practice rules separately. This is a training preset. Specialized events and head-to-head procedures require independent policies.

- Inspection under 15,000 ms adds nothing. At 15,000 ms through 16,999 ms add two seconds. At 17,000 ms or longer mark DNF. Evaluate at the release instant using the measured interval before display rounding.
- Keep raw duration, inspection elapsed, penalty reasons and final override separately. Distinct +2 incidents can accumulate. A manual correction replaces the selected incident instead of adding it twice. DNF wins over time penalties. Unsupported imported penalties require review.
- For short timed results, apply penalties and truncate each valid single to centiseconds. At ten minutes or longer use whole seconds for individual results. Compute means using integer sums and divisors. Round means under ten minutes to the nearest centisecond and longer ones to the nearest second, with ties up as the product convention. Preserve millisecond data even when showing fewer digits.
- Ao5 takes the last five eligible nondeleted attempts in the same event, session and mode. Remove exactly one fastest and one slowest result, even for ties. DNF sorts last. One DNF can be discarded, two give DNF. Insufficient attempts show an empty indicator. A case drill, interrupted attempt awaiting review or repeated setup never silently changes a regular PB.
- Proposed practice-only Ao12, Ao50 and Ao100 trim the fastest and slowest 5% each, rounded up to 1, 3 and 5 respectively. Any DNF remaining yields DNF. Label the session mean as a mean of completed valid solves and show DNF count separately. Recompute affected windows after edits, deletes and imports. Use recorded UTC time and a stable tie break that preserves original session order for equal timestamps.

| Fixture | Expected |
| --- | --- |
| Inspection 14,999 / 15,000 / 16,999 / 17,000 ms | OK / +2 / +2 / DNF |
| 8,429 ms with +2 | Raw 8,429 ms retained, effective single 10.42 s |
| Ao5 of 8, 9, 10, 11, 12 seconds | 10.00 s |
| Ao5 of 8, 8, 9, 10, DNF | 9.00 s |
| Ao5 of 8, 9, 10, DNF, DNF | DNF |
| Ao5 of 8, 9, 10, 11, 12 with +2 on the 8 | 10.33 s |
| Four attempts after deleting the fifth | No Ao5, previous historical windows recomputed |

## Offline packaging and identity

A manifest alone does not enable offline use. Follow the [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps) and [service worker lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers). Serve over HTTPS or localhost. Cache a versioned, user-neutral training shell, translation strings, fonts, training logic, diagrams and all worker/WASM chunks for each downloaded event. A navigation fallback must reach the local account gate when the server cannot respond. Never cache personalized SSR, GraphQL payloads, authentication responses or signed media in a shared shell.

Show **available offline** only after the service worker controls the page, its event assets have been verified and IndexedDB accepts a test transaction. Keep the last complete cache through failed updates. Defer activation and reload while timing or saving. Support a fresh offline launch after every tab has closed. Browser storage is [evictable and quota-limited](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Request persistent storage when appropriate, surface unsynced counts and allow export. Never promise recovery of data the OS has purged.

**Proposed policy pending review.** First use requires successful online login. Store a bounded, server-signed offline training entitlement tied to that account and device installation. Check locally against a bundled public key. Keep time and scope narrow and configurable. An offline entitlement grants no server access. An expired entitlement locks new training until reauthentication while retaining pending changes. Remote revocation can only be learned on reconnect or expiry. Shared-device storage is not a security boundary against someone with browser-profile access. Decide retention and any local encryption or device unlock requirement before public release.

On logout, offer sync or local export before clearing pending work. Require explicit confirmation to discard unsynced data. Always provide a way to lock immediately. Invalidate local unlock state across tabs, stop outstanding requests and clear account-specific UI state. Never load another user's queue on login. Reauthenticate the same account before resuming locked work.

## Local records and sync protocol

The [training-v1 handoff](../harness/training-v1/README.md) fixes the initial 3×3 data shapes, scoring inputs, offline boundary and shared examples for WEB3 and BE3. The following architecture covers later capabilities as well.

Use an [IndexedDB read/write transaction](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB) to commit a solve, consume its presentation and add an outbox item together. Treat completion of the transaction as the UI acknowledgement. Keep network work outside that transaction.

| Record | Minimum information |
| --- | --- |
| Session | Account namespace, client-generated ID, event, mode, name, created time, revision |
| Attempt | Account namespace, ID, session ID, ordering key, UTC start, event, source (timer, manual or import), scoring payload, scramble source and notation, optional lesson ID and revision, revision and deletion marker |
| Outbox item | Stable operation ID, account namespace, entity kind and ID, create/update/delete, expected revision, immutable payload, retry count |
| Sync state | Account, opaque cursor, server change sequence and last successful sync |

1. When online, send a bounded ordered batch through a proposed `syncTraining(operations, after)` GraphQL mutation. Send session creation before its attempts. Serialize changes to each entity. Re-use operation IDs after lost responses. Retry on app foreground, successful sign-in, explicit action and network recovery with capped exponential backoff and jitter. [Background Sync](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API) is optional.
2. The Go module derives the owner from the session. Scope parent lookup, updates and receipt uniqueness by account. In a database transaction per operation, validate the scoring payload and expected revision, apply the change, append its change record and save a receipt keyed by account and operation ID. A replay returns the same result. Reject an ID reused with a different payload. Use a per-account serialized revision sequence to prevent a late commit from falling behind an already issued cursor.
3. Return per-operation outcomes, a bounded page of account changes and a next cursor. Apply each page and its cursor atomically on the device, keeping pending edits intact. A second device uses a read-only paginated pull when it has no writes. On an expired cursor, fetch a fresh snapshot and reconcile local pending work.
4. Remove only acknowledged operations. Distinguish authentication failures, invalid input, temporary errors and stale revisions. Preserve both values on conflict for explicit resolution. Keep server deletion tombstones to prevent silent resurrection from an old device. Purge only with an expiry and full-resync policy.
5. Publishing is independent. Authorize the synced attempt and shared fields, snapshot the chosen values, validate video ownership and readiness, then create a post. Only a video with event and result qualifies for the Solve badge. A private draft can wait offline. Reconnection alone must never publish it. An imported or timed result can never become a WCA result by editing a post.

## csTimer migration

Support local, uncompressed JSON text exports first. The upstream [file writer](https://github.com/cs0x7f/cstimer/blob/master/src/js/export.js), [session storage](https://github.com/cs0x7f/cstimer/blob/master/src/js/lib/storage.js) and [statistics code](https://github.com/cs0x7f/cstimer/blob/master/src/js/stats/stats.js) describe the observed shape. This is an interoperability observation, not a versioned contract. Implement a separate importer and avoid copying [GPL-licensed csTimer source](https://github.com/cs0x7f/cstimer). Cloud backup and proprietary compressed variants are outside this first pass.

```json
{
  "session1": [
    [[0, 8429], "R U R'", "clean", 1700000000],
    [[2000, 9500, 4000], "U F2", "two phases", 1700000012],
    [[-1, 11000], "L2 U", "", 1700000026]
  ]
}
```

- Parse bounded input locally in a worker. Accept `sessionN` arrays and validated JSON-encoded arrays. Read only recognized metadata from `properties.sessionData`, which may be JSON-encoded. Treat session names and notes as untrusted plain text. Never import remote account credentials, cookies or unrelated settings.
- Each row starts with penalty, raw elapsed milliseconds and optional cumulative phase endpoints in reverse order. Preserve 0, 2000 and −1 as OK, +2 and DNF. Read scramble, comment and Unix start time in seconds. Preserve missing dates as unknown. Never apply +2 twice. Preserve supported phase information and report ignored extensions.
- Preview sessions, mappings, date quality, duplicates and invalid rows. Treat session scramble type as a hint. Ask for an event mapping for unknown or mixed sessions. Preserve source order. Accept CSV only through an explicit column, delimiter, decimal, timezone and unit mapping. Escape formula-like text on spreadsheet exports.
- Scope import receipts by account, file digest, session and row ordinal. Replaying an identical import is idempotent. Similar rows across different exports require review. Two genuinely equal solves must survive. Stage chunks, allow cancellation and make confirmed imports traceable to a batch for safe undo. Verify with real user-provided exports before claiming version coverage.

## Acceptance tests before wider release

- On Android Chrome and iOS Safari installed mode, complete the five-attempt airplane-mode journey on a cold start. Check the worker and chunk requests without an open tab or warmed memory.
- Inject key repeat, cancelled touch, a long frame, wall-clock adjustment, backgrounding, storage failure and retry. Confirm exactly one saved attempt per stop and no invented PB.
- Lose the server response after a committed write. Replay it twice and synchronize a second device. Confirm five unique attempts, stable ordering, correct Ao5 and private access under direct API calls.
- Delete on one device and edit offline on another. Confirm the conflict is visible. Switch accounts with old requests in flight and verify no cross-account data appears.
- Import the synthetic file twice. Expect three rows, an 8.42 single, 11.50 after penalty and a DNF. Add malformed, oversized, same-time and unknown-event fixtures. Review the summary before committing.
- Test the complete share path including private video denial, missing video, removed follow and offline draft. Confirm that timer records remain private after the social post is deleted.
