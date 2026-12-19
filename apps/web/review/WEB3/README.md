# WEB3 offline training review

Planning base `b9ef67a1ee3462732eb1b285d4902c781005409c` · branch `feat/offline-training` · [training-v1 contract](../../../../docs/harness/training-v1/README.md) · [timer acceptance](../../../../specs/timer/README.md) · [AUTH-08](../../../../specs/authentication/README.md#acceptance-tests)

## V1 timer layout correction

The [coordinator review](https://github.com/RenzoGT/cubecore/pull/11) assessed
`bc66417d84c6ddd9c4b2d497e829864d84f87d43`. The correction follows the center
Timer frame in the [light](../../../../docs/design/studio/product.png) and
[dark](../../../../docs/design/studio/product-dark.png) boards. The first view
centers the 3×3 session selector and scramble, places the personal best under
the large unboxed time and groups the chart, Ao5, Ao12 and best in one card.
Local save and sync feedback appears below the card. Training tools and
history open from secondary disclosures. The card's See all action takes
keyboard focus to history. Each attempt row keeps its result, raw time and
labeled edit and delete actions on one line. The correction stays within web
presentation and its browser harness.

The browser suite checked the component order, collapsed tools, chart fit
and single-line rows at 320, 390 and 430 CSS px and 1440 px in both locales
and themes. It also exercised keyboard and touch access to history, scramble
replacement with the timer idle, protection of the active scramble, reduced
motion, system appearance and 200% text at 320 px. The captures use twelve
synthetic training times, with a best of 8.42 s. They crop to the product
component so the fixture controls stay outside the comparison. The card stacks
its metrics at 200% text when the columns cannot fit.

The V1 retest ran on Windows with Node 24.13.0, pnpm 9.11.0 and Chrome
159.0.8154.108. The final exit codes were 0 for `pnpm verify`, contract vectors
(4/4), training unit tests (17/17), training Chrome tests (6/6), WEB1 (5/5),
WEB2 (11/11) and WEB2-UI with captures (9/9). WEB1 first timed out while
waiting for the entry locale to change. The isolated rerun with the final
build passed.

## Run from the repository root

Use Node 24, pnpm 9.11.0 and an installed Google Chrome. Install the browser tools in a disposable directory. The suite starts Next and the training harness on separate IPv4 loopback ports. Use a disposable browser profile for manual offline checks.

```sh
pnpm install --frozen-lockfile
pnpm verify
node --test docs/harness/training-v1/contract.test.mjs
pnpm --filter web test:training
WEB_TOOLS="$(mktemp -d)"
npm install --prefix "$WEB_TOOLS" --no-package-lock --no-audit --no-fund \
  esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/web1.test.mjs "$WEB_TOOLS"
node apps/web/tests/web2.test.mjs "$WEB_TOOLS"
node apps/web/tests/web2-ui.test.mjs "$WEB_TOOLS" "$(mktemp -d)"
node apps/web/tests/training/browser.test.mjs "$WEB_TOOLS" apps/web/review/WEB3/captures
```

On Windows PowerShell, use the same pnpm and contract commands, then run:

```powershell
$webTools = Join-Path $env:TEMP ("cubecore-web-tools-" + [guid]::NewGuid())
npm install --prefix $webTools --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/web1.test.mjs $webTools
node apps/web/tests/web2.test.mjs $webTools
$web2UiCaptures = Join-Path $env:TEMP ("cubecore-web2-ui-" + [guid]::NewGuid())
node apps/web/tests/web2-ui.test.mjs $webTools $web2UiCaptures
node apps/web/tests/training/browser.test.mjs $webTools apps/web/review/WEB3/captures
```

Omit the final captures argument to avoid writing screenshots. To inspect the training UI interactively, run `node apps/web/tests/training/server.mjs` and open `http://127.0.0.1:4173/training`. Select English or Portuguese, enroll fixture A, and create a regular session. Hold Space or the timer pad to measure. The first press and release starts inspection when enabled. When **Available offline** appears, close the browser and launch the same origin with the same profile and networking disabled. Reconnect and explicitly enroll A to resume fixture sync. Sign in as B to inspect the empty account, then return to A to recover A's queue. The fake peer starts empty on page reload. IndexedDB and the verified asset cache survive the reload.

## Observed contract cases

| Case | Observed result |
| --- | --- |
| `access-expired-local-valid`, `last-valid-second` | Local access at 900 s and 604,799 s. Both grants have zero API authority. |
| `seven-day-limit`, `family-limit` | Locked at 604,800 s and 172,800 s respectively. |
| `different-account`, `copied-grant` | Locked when either member or installation differs. |
| `invalid-signature`, `wrong-audience`, `logout` | Locked in each case. Unknown key, missing proof and backward clock checks also rejected. Verification outcomes are synthetic adapter inputs. |
| `REPLAY_TWICE` | Lost the first response after commit. Two complete replays returned the same six receipts. One session and five attempts at head 6 with Ao5 10.00. |
| Two pages | Sequences 1–3 and 4–6. The cursors were `a3` and `a6`, with `hasMore` true then false. A client queue run sent the parent ahead of the five children. |
| `CHANGED_REPLAY` | `ID_REUSED`, with head unchanged at 6. |
| `B_NO_PARENT`, `B_CURSOR` | `PARENT_MISSING` and `INVALID_CURSOR`, with B's head 0. |
| `EDIT`, `STALE` | The +2 edit advanced the revision to 2 at head 7 and preserved raw 8,000 ms. Ao5 became 10.33. The older revision returned `STALE_REVISION` and current revision 2. The client held dependent edits until an explicit rebase with a new ID. |
| `DELETE`, `STALE_AFTER_DELETE` | Tombstone at head 8 with revision 2. Four active attempts and no Ao5. The delayed edit returned `DELETED`. |
| `EXPIRED` | Expired cursor rejected. The client staged the snapshot through watermark `a8`, replaced the acknowledged base and synced its retained pending entry. The new ID retained the second 8,000 ms attempt alongside the first, advancing head to 9. |

## Observed browser cases

| Acceptance | Evidence |
| --- | --- |
| TIMER-01 | The Next build served pinned cubing.js 0.66.1 and its same-origin module worker. Next sent anonymous `/timer` and fixture asset paths to sign-in. The loopback shell required enrollment, refused first enrollment offline, and reopened from the service worker after every browser window closed. It loaded a fresh 3×3 scramble offline. |
| TIMER-02 | Space hold, repeat events and stop release committed one attempt. Chrome touch emulation exercised pointer cancellation and a fresh hold, release and stop. The unit test retained 8,000 ms through delayed handler processing and a wall-clock correction. |
| TIMER-03 | Inspection releases at 14,999, 15,000, 16,999 and 17,000 ms produced OK, +2, +2 and DNF in deterministic input tests. Early release and cancellation did not start another timer. |
| TIMER-04 | Five manual times produced 10.00. A finish incident changed the average to 10.33. Two DNFs produced DNF and deleting the fifth left an incomplete window. Equal times in repeat practice used different IDs and consumed presentations. Regular PB remained independent. |
| TIMER-05 | After a cold offline launch, Chrome accepted five timed attempts from synthetic monotonic input timestamps and local cubing.js scrambles. A second offline browser restart preserved five attempts and the 10.00 Ao5. A failed offline sync kept six operations including the session. Same-account online enrollment let the fixture peer acknowledge all six. |
| TIMER-06 | A deliberately aborted IndexedDB transaction simulated quota exhaustion. The UI kept the scramble and candidate, showed no PB, and exported the unsaved record. Retry used the same attempt and operation IDs. Reload during inspection recovered the interruption and saved a DNF with null raw time. Generator failure surfaced separately and retry generated a new scramble. |
| TIMER-07 and AUTH-08 | A delayed acknowledgement was held after the peer committed. Switching to B locked A's other tab and kept B's history and queue empty. Returning to A preserved the queued operations until acknowledgement. Local expiry locked the shell, and re-enrollment recovered A's pending work. A synthetic private fetch was absent from the service-worker cache. |
| Visual and input | Checked 320, 390 and 430 CSS px and 1440 px desktop in PT-BR and English with light and dark themes. Checked system appearance, 200% root text at 320 px, reduced motion, keyboard controls and CDP touch. These are desktop Chrome checks on Windows with emulated phone sizes and touch. |

Sanitized captures from the loopback harness:

- [English light](captures/training-en-light.png) · [English dark](captures/training-en-dark.png)
- [Português claro](captures/training-pt-BR-light.png) · [Português escuro](captures/training-pt-BR-dark.png)
- [320 px](captures/training-320-pt-BR-dark.png) · [430 px](captures/training-430-pt-BR-dark.png) · [1440 px desktop](captures/training-1440-pt-BR-dark.png) · [History at 320 px](captures/history-320-pt-BR-dark.png)
- [200% text](captures/text-200-pt-BR-dark.png) · [Cold offline launch](captures/cold-offline-en.png) · [Simulated quota failure](captures/quota-failure-en.png)

## Commands and exit codes

Recorded on Windows with Node 24.13.0, pnpm 9.11.0 and Chrome 159.0.8154.108.

| Command | Exit code | Result |
| --- | --- | --- |
| `git fetch origin` and `git merge-base --is-ancestor b9ef67a1ee3462732eb1b285d4902c781005409c origin/main` | 0 | Fetched main was the planning SHA. The assigned worktree started clean. |
| `pnpm install --frozen-lockfile` | 0 | Clean baseline and matching WEB3 lockfile both installed. |
| `pnpm verify` | 0 | Specs, harness, lint, types, Nest tests and builds. |
| `node --test docs/harness/training-v1/contract.test.mjs` | 0 | 4/4. |
| `pnpm --filter web test:training` | 0 | 17/17. |
| `node apps/web/tests/web1.test.mjs <tools>` | 0 on serial rerun | 5/5 on WEB3 and 5/5 on a clean export of the planning base. The initial concurrent run exited 1 with an axe title assertion and a demo video timeout. |
| `node apps/web/tests/web2.test.mjs <tools>` | 0 | 11/11. |
| `node apps/web/tests/web2-ui.test.mjs <tools> <captures>` | 0 | 9/9 including all approved reference captures. The run without a captures directory skipped only the capture case. |
| `node apps/web/tests/training/browser.test.mjs <tools> <captures>` | 0 | 6/6. The first iteration expected a 404 for fixture URLs on Next and was corrected to assert the sign-in redirect. |

## Integration and rollback

Training v1 keeps measured duration and inspection evidence separate from scoring and synchronization. IndexedDB stores one aggregate per opaque member and uses the identity generation in the same transaction as updates. Receipts and changes advance independently. The cache installs only a build manifest of neutral HTML and verified static assets. The service worker waits for existing clients to close before activation. A failed installation discards its own cache. Local saves never publish.

The web manifest pins cubing.js 0.66.1 and esbuild 0.25.12. The build keeps cubing.js's worker basename and chunks together. esbuild preserves bundled legal comments. See the pinned [package metadata and distribution](https://www.npmjs.com/package/cubing/v/0.66.1) and [upstream source and license information](https://github.com/cubing/cubing.js). Next builds and local dev commands generate the public assets. Re-run the asset script if restoring a build artifact without its public files.

G1 owns real BE2 session and grant verification, revocation and renewal, the BE3 transport, authenticated snapshot behavior across devices and physical Android and iOS installed-mode tests. The harness uses simulated grant verification and a deterministic in-memory sync peer. Production and ordinary development keep the existing sign-in gate. The harness uses an isolated origin and has no real credential or provider path. Physical storage pressure, OS eviction, browser-profile access and assistive technology still need device verification. Import and social publication are deferred.

Before integration, rollback by leaving this branch unmerged. To undo the change after a future merge, revert its commit and rebuild the web assets. Preserve the browser profile and its IndexedDB if pending work needs to be inspected or exported.
