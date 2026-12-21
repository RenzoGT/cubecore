# WEB4-DATA independent retest

[Draft PR #36](https://github.com/RenzoGT/cubecore/pull/36) · [Original review at f3c3834](https://github.com/RenzoGT/cubecore/blob/f3c38342adeb54b0de97ac4a781f94b50654f053/docs/harness/reviews/web4-data.md) · [Correction packet at 4ed929e](https://github.com/RenzoGT/cubecore/blob/4ed929e7f2f5d54e2ca0a4986a22959accef73e7/docs/harness/prompts/web4-data-fix.md) · [Retest packet at 34ecfcd](https://github.com/RenzoGT/cubecore/blob/34ecfcd09b3b6bf8b3bc740e15d74e14eebadd6d/docs/harness/prompts/web4-data-retest.md) · [Executor report at the tested head](https://github.com/RenzoGT/cubecore/blob/5c5af146b5e18dafdb73410da81d2fd22b27be69/apps/web/review/WEB4-DATA/README.md)

**APPROVED for `5c5af146b5e18dafdb73410da81d2fd22b27be69`.** R1, R2 and R4 are corrected and pass on the corrected head with real local Go and disposable PostgreSQL. The prior head still reproduces the R1 and R2 defects. R3 is unchanged by design and stays a WEB4-INT measurement. No blocker remains. The coordinator owns the board, the PR and the merge.

| Finding | Severity | Verdict | Evidence at `5c5af14` |
| --- | --- | --- | --- |
| WEB4-DATA-R1 follower pagination | P1 | APPROVED | `social.graphql:262` and `:275` bind `$followersFirst` and `$followersAfter` to `followers(first:, after:)`. Default page, continuation, the 10/10/3 walk, order, unique identities, excluded pending requesters, end cursor, nullable followers and both `INVALID_CURSOR` cases passed against real Go |
| WEB4-DATA-R2 device clock | P2 | APPROVED | `client.ts:191` returns the decoded grant unchanged. `upload.ts:57` relies on server enforcement. The whole live journey passed with the device clock at +120 s and −120 s. A real server-expired upload capability was refused before any bytes were stored |
| WEB4-DATA-R3 lock serialization | P2 | Unchanged, INT measurement | Lock and `me` preflight are as reviewed. Ten concurrent reads still run one at a time (max in flight 1). No regression in session isolation |
| WEB4-DATA-R4 relationship reasons | P3 | APPROVED | `error.ts:28` and `:38`. `SELF_FOLLOW` reached `SocialError.reason` from real Go. Unknown reasons and codes still fall back safely |

## Revisions

| Reference | Full SHA |
| --- | --- |
| Blocked head | `393905b37bbb5ab89ef47b567d10f23bb76dfd54` |
| Correction commit | `0b6fe3b3bfaa1190fa19389a62bbda86d17331bc` |
| Tested head, `origin/feat/social-client` and `refs/pull/36/head` | `5c5af146b5e18dafdb73410da81d2fd22b27be69` |
| Assigned base and merge-base with main | `488cbe3bce7ba502245e564cc97547424740cbe2` |
| Fetched main, base of this report | `e8b632c22632d3a301ac470be0c10bedadfaa82b` |
| Simulated merge tree with main | `46950718427c04dcb91c866b70ac3b02a482f593` |
| Generated `social.ts` blob | `be4d52f5081d655cda066c29158c599a37f32ecf` |
| WEB4-C revision used for the adapter check, read-only | `263c302` |

- `0b6fe3b` changes the data module (`client.ts`, `error.ts`, `social.graphql`, generated `social.ts`, `upload.ts`), the unit and local suites and `bindings.md`. All paths stay inside DATA's exclusive folders.
- `5c5af14` changes only `apps/web/review/WEB4-DATA/README.md` and `bindings.md`. It records the new head, the typed signature for C and the expiry contract. It states that the server keeps the 60-second view and 15-minute upload lifetimes, and that INT must reconcile the feed's local-clock leases and the composer's preview-expiry check.
- No later commit exists. Both refs pointed at `5c5af14` at review time. `git diff --check` passed for `393905b..5c5af14` and `488cbe3..5c5af14`. PR #36 was open, in draft, with merge state `clean`. [Verify CubeCore passed](https://github.com/RenzoGT/cubecore/actions/runs/50851460704/job/156949321789) for the head.

## R1 · Follower pagination

The same review probe ran against both heads on one real `TestLocalIntegrationServer` with PostgreSQL 17.12. It created an owner, 23 accepted followers, 3 pending requesters and an outsider. Each group of five actors used its own loopback source address because of the BE2 sign-in throttle.

| Check | `393905b` | `5c5af14` |
| --- | --- | --- |
| `profile({ handle })` | 20 nodes, `hasNextPage`, cursor | Same |
| Continue with the default cursor | Impossible. The encoder drops the key and the same first page returns. 3 followers unreachable | `followersAfter` alone returns the remaining 3 in order. `hasNextPage` is false and the end cursor is non-null |
| `followersFirst` alone | Not available | `5` returns the first 5 of the default order with `hasNextPage` |
| Both variables, walk of 10 | Not available | Pages of 10, 10 and 3. 23 unique accepted followers in the default order. No pending requester |
| Another viewer's cursor, `followRequests` cursor on followers, `followersFirst: 51` | Not reachable | `BAD_USER_INPUT` with `INVALID_CURSOR`, `INVALID_CURSOR` and `INVALID_PAGE` |
| Outsider of the private profile | `followers: null`, count null | Same |
| `followRequests` | Pages of 2 and 1, owner only, followers cursor rejected | Same |

The executor's new local case independently walked 10/10/3 over a private profile with 23 approved and 3 pending requests, matched the default page plus continuation, rejected both foreign cursors and returned null followers to a pending requester. It passed on the head and on the merged tree.

Regeneration keeps `ProfileFields` for `updateProfile`, `requestFollow` and `unfollow`. Their decoders still point at `ProfileFieldsDecoder` and their documents are byte-identical to `393905b`. Only the `Profile` document and its variables changed. The `ProfileData["profile"]` type is structurally the same as before.

C at `263c302` declares `ProfileFollowers = ({ handle, first?, after? }, signal?) => Promise<MemberConnection | null>`. The scratch adapter `async ({ handle, first, after }, signal) => (await client.profile({ handle, followersFirst: first, followersAfter: after }, signal))?.followers ?? null` type-checked against `SocialClient` without casts. A's `FeedClient` from `b3323ae` stayed assignable. The scratch file was removed. This was not a C review.

## R2 · Device clock

Only the wall clock was shifted. A Node preload replaced `Date` with a ±120 000 ms offset. Timers, `AbortSignal.timeout` and `performance.now` stayed real.

| Run | Exit | Observed |
| --- | --- | --- |
| Live journey at `5c5af14`, +120 s and −120 s | 0 each, 2 of 2 | Fresh POSTER and PLAYBACK grants, `206` range read, upload, processing, READY gate, publish, replay and deletion all passed. Old playback grant returned `404` after its real 60-second lifetime. Abandoned capability gave `GRANT_EXPIRED`. B using A's capability gave `INVALID_GRANT` |
| Same journey at `393905b`, +120 s | 1 | `SocialError: GRANT_EXPIRED` on B's fresh POSTER grant (`local.test.mjs:416`). This reproduces the original R2 defect |
| Real upload expiry at `5c5af14`, −120 s | 0 | After the real 15 minutes plus 10 seconds, the device still believed time remained. The server answered the PUT with `404`, the client raised `GRANT_EXPIRED` with `outcome: "rejected"`, and `uploadStatus` reported `EXPIRED` with 0 bytes received |

The unmodified `local.test.mjs` exits 1 under a skewed clock for a harness reason. Its final wait before the expiry assertion is computed from `Date.now()` (line 563). At +120 s it waited 0 ms and got `206` inside the real lifetime. At −120 s it exceeded the 135-second test timeout. Both runs had passed every client step before that wait. For the skewed runs only, a scratch copy computed that one wait from the real clock (diff kept with the evidence). This is a test fixture limit, not a client defect.

Malformed dates are still rejected. The generated decoders type `expiresAt` as `timestamp`, so `beginUpload` with an invalid date fails as `INVALID_RESPONSE` with `outcome: "unknown"` and no PUT. A malformed playback grant fails as `INVALID_RESPONSE`. The transfer checks are unchanged. Only a capability pinned in this client's `WeakMap` (`client.ts:248`) is accepted. Exact origin, `/media/upload`, grant parameter, MIME type and byte length are checked, and the PUT uses `credentials: "omit"`, no referrer and `redirect: "error"` (`upload.ts:84`). The Chromium transport suite passed on the head and on the merged tree.

The absence of a client-side expiry rejection is not treated as server proof. Server enforcement was observed directly in the playback `404` and the expired-upload `404` above. The feed's local-clock lease handling and the composer's preview-expiry check remain separate INT reconciliation items, as the executor recorded.

## R4 · Relationship reasons

- Real Go: `requestFollow` on oneself returned `BAD_USER_INPUT`, `SELF_FOLLOW`, `outcome: "rejected"`. A blank display name returned `DISPLAY_NAME_INVALID`.
- The relationships `INVALID_INPUT` reason applies only to invalid enum values, which the GraphQL layer rejects first. It is covered by the executor's unit case.
- Review fixtures: an unknown reason with a known code keeps the code and leaves `reason` undefined. An unknown code with a known reason still fails closed as `INVALID_RESPONSE`.

## R3 and isolation

The review fixture suite (`data-edge.test.mjs`, 8 cases) ran on both heads. On `5c5af14`, the three cases that asserted the old R1, R2 and R4 defects fail as expected. The serialization, partial-error and null-argument cases behaved identically on both heads: 10 concurrent reads, 20 fetches, 1 in flight. Session-generation, renewal, ambiguous-write and stale-response unit cases all pass.

## Verification

Linux x64, Node 24.22.3, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12 in `postgres:17-alpine` (Compose project `cubecore-web4data-retest`, tmpfs), headless Chrome for Testing 158 with Playwright 1.58.2 in a separate tools directory. Synthetic providers and accounts only.

| Command at `5c5af14` | Exit | Observation |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | |
| `node apps/web/scripts/generate-social.mjs` twice with `git diff --exit-code` and `git hash-object`, then `--check` | 0 each | Blob `be4d52f…` both times, equal to the committed file |
| `node --test apps/web/tests/social/data/unit.test.mjs` | 0 | 14 of 14 |
| `node apps/web/tests/social/data/local.test.mjs <api> <control>` | 0 | 2 of 2 (journey and follower pages) |
| `pnpm verify` | 0 | Includes production build |
| `pnpm --filter web test:training` | 0 | 54 of 54 |
| Social data, post-drafts and training browser suites | 0 each | 1, 5 and 7 |

| Command on the simulated merge with main | Exit | Observation |
| --- | --- | --- |
| `git merge-tree --write-tree origin/main 5c5af14` and a detached local merge | 0 | Clean, tree `4695071…` |
| Frozen install, generator `--check`, data unit | 0 each | 14 of 14 |
| `pnpm verify` | 0 | Combined production build |
| `pnpm --filter web test:training` | 0 | 59 of 59 |
| Social data, post-drafts and training browser suites | 0 each | 1, 5 and 7 |
| Local Go journey and follower pages | 0 | 2 of 2 |

Server logs listed method, path without query, status and duration only. No handle, caption, cookie or grant appeared in any server or client log of these runs.

## Skipped and remaining risks

- The motion, WEB1, WEB2, WEB2-UI and BE2 browser suites were not repeated. The correction only touches DATA's folders, which those suites do not import. They passed on the earlier simulated merge with the same main.
- No physical device, Safari or Firefox. No live identity or media provider. No integrated `/media/*` proxy.
- R3 lock serialization and the cross-module clock reconciliation (feed leases, composer preview expiry) belong to WEB4-INT.
- Skewed runs use a Node wall-clock shim, not a browser with a changed OS clock.
