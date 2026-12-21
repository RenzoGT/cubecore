# WEB4-DATA independent review

[Packet](../prompts/web4-data.md) · [Review packet at f4cc54a](https://github.com/RenzoGT/cubecore/blob/f4cc54a601770f35ba56c3a55c971fd28e941104/docs/harness/prompts/web4-data-review.md) · [Interfaces](../web4/interfaces.md) · [Executor report at the tested revision](https://github.com/RenzoGT/cubecore/blob/393905b37bbb5ab89ef47b567d10f23bb76dfd54/apps/web/review/WEB4-DATA/README.md)

**Changes requested for `393905b37bbb5ab89ef47b567d10f23bb76dfd54`. Blocked on one P1 finding.** The generated bindings are reproducible, the transport behaves as documented against the real Go API, and the simulated merge with current main builds and passes every suite that was run. The delivered `profile` binding cannot page `Profile.followers`, so the C projection "followers and requests with cursor pages" in the interface agreement is not met. The fix stays inside DATA's folder and was validated against real Go and PostgreSQL. The coordinator owns the PR and merge decision.

## Revisions

| Reference | Full SHA |
| --- | --- |
| Fetched `origin/feat/social-client`, reviewed head | `393905b37bbb5ab89ef47b567d10f23bb76dfd54` |
| Assigned base and merge-base with main | `488cbe3bce7ba502245e564cc97547424740cbe2` |
| Review packet revision | `f4cc54a601770f35ba56c3a55c971fd28e941104` |
| WEB4-A revision used for the interface comparison | `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` |
| Fetched main, base of this report | `e8b632c22632d3a301ac470be0c10bedadfaa82b` |
| Simulated merge tree with main | `15238c43931470c4385a850540e1014c8b53de52` |
| SDL tree `services/api/schema` at base, head and main | `077ec1dec4a2b79070bd6d7753968b12b47b0e21` |

Commits `4b663c3` (bindings), `f015049` (session-bound transport) and `393905b` (review notes). The diff from the base touches 13 files, all under `apps/web/features/social/data/`, `apps/web/tests/social/data/`, `apps/web/review/WEB4-DATA/` and `apps/web/scripts/generate-social.mjs`. No shared, root, lockfile, Go or harness path changed. `git diff --check 488cbe3 393905b` exited 0. No PR existed for the branch at review time.

## Findings

| ID | Severity | Path | Finding |
| --- | --- | --- | --- |
| WEB4-DATA-R1 | P1, blocks | `apps/web/features/social/data/social.graphql` (`query Profile`), generated `ProfileVariables` | Follower pagination is unreachable. `Profile.followers(first: Int = 20, after: String)` takes page arguments, but `query Profile($handle: String!)` selects `followers` through `ProfileFields` with defaults only. `ProfileVariables` is `{ handle }`, and `inputRecord` drops any other key at runtime. With 23 accepted followers the client returns 20 nodes, `hasNextPage: true` and a valid `endCursor` that no client method can send. A second call with the cursor under any key returns the same first page. Three followers stay unreachable. |
| WEB4-DATA-R2 | P2, fix in the same round | `apps/web/features/social/data/client.ts` (`postMediaGrant`), `upload.ts` (`prepareUpload`) | Expiry is decided on the device clock. A fresh 60-second grant is rejected as `GRANT_EXPIRED` when the device clock runs more than 60 seconds ahead of the server. The server had already issued a valid grant. A 15-minute skew blocks every upload the same way. A skewed device can never play video. |
| WEB4-DATA-R3 | P2, follow-up for INT | `client.ts` `bind()` | Every GraphQL call holds the origin-wide exclusive `cubecore-identity-session` lock for the whole network round trip and sends a `me` preflight first. Ten concurrent `post` calls ran strictly one at a time (max in flight 1, 20 fetches, 518 ms with a 25 ms fake latency). Lock waiting counts against the 12-second request timeout. A feed with 20 poster grants needs 40 sequential round trips across all tabs, and sign-out or training sync waits behind them. This matches the accepted training transport and is safe, so it does not block DATA. Measure it at INT and consider a shared lock mode for requests with an exclusive lock only for renewal. |
| WEB4-DATA-R4 | P3 | `apps/web/features/social/data/error.ts` (`reasons`) | `SELF_FOLLOW` and the relationships `INVALID_INPUT` reason from `internal/relationships` are not in the reason list, so `SocialError.reason` is undefined for them. C can still show a generic rejection. Add them when R1 is fixed. |

### R1 impact

- **PROFILE acceptance.** No PROFILE-01 to 06 case depends on a second follower page. The live journey and the probe below confirmed PROFILE-02/03/05 server enforcement through this client, including `followers: null` and `followerCount: null` for an outsider of a private profile.
- **WEB4-C.** C must "paginate visible followers and requests" and must not enable a dead control. With the delivered client C can only show the first 20 followers and has to present the list as incomplete. `followRequests(first, after)` pages correctly and is a separate, owner-only connection. It cannot substitute for followers.
- **No alternative path.** No other schema field returns `MemberConnection`. The relationships service binds every cursor to kind, owner and viewer, so a requests cursor is rejected on followers and the reverse. A followers cursor is also rejected for a different viewer (`BAD_USER_INPUT` / `INVALID_CURSOR`).
- **WEB4-A** is unaffected. The `FeedClient` subset at `b3323ae` is assignable from `SocialClient` without casts, and the DATA post and connection projections satisfy A's narrow types.

### R1 minimal fix

Keep `ProfileFields` for the mutations and give `query Profile` its own selection with two optional variables. Omitted variables keep the schema default, so `profile({ handle })` callers are unaffected.

```graphql
query Profile($handle: String!, $followersFirst: Int, $followersAfter: String) {
  profile(handle: $handle) {
    id handle displayName visibility isViewer viewerFollowState followsViewer
    canViewContent canViewStatistics followerCount followingCount
    followers(first: $followersFirst, after: $followersAfter) {
      nodes { ...MemberSummaryFields }
      pageInfo { ...PageInfoFields }
    }
    settings { statisticsVisibility }
  }
}
```

The current generator accepts this shape (a single spread or plain fields per selection). It produces `ProfileVariables = { handle; followersFirst?; followersAfter? }` and a decoder that is structurally identical to `ProfileFields | null`. Generation and `--check` passed twice, the existing unit suite passed 9 of 9, and `tsc --noEmit` passed. The method keeps the root field name. The two variables are named for the nested field so they cannot be confused with root arguments.

## Reproduction

Real Go 1.27.5 `TestLocalIntegrationServer` with PostgreSQL 17.12 (`postgres:17-alpine`, Compose project `cubecore-web4data-review` on 5433, tmpfs), synthetic providers and dynamic loopback ports. The probe creates an owner, 23 accepted followers, 3 pending requesters and an outsider. Each group of five actors uses its own loopback source address because BE2 allows 10 sign-in mails per address in 15 minutes.

| Probe | Checkout | Exit | Observed |
| --- | --- | --- | --- |
| `follower-pages.mjs … base` | `393905b` | 0 | `followerCount` 23, default page 20 with `hasNextPage` and a cursor. Same page again with the cursor. 20 reachable, 3 unreachable. Requests 2 + 1 over two pages. A follower sees 0 requests. A followers cursor on `followRequests` is rejected. |
| `follower-pages.mjs … fix` | `393905b` + fix | 0 | Three pages of `first: 10` collect all 23 unique followers and none of the pending requesters. `profile({ handle })` still returns 20. The default page cursor continues with the remaining 3. Cursor reuse by another viewer, a requests cursor on followers and `followersFirst: 51` are rejected with `INVALID_CURSOR` or `INVALID_PAGE`. The outsider gets null followers and count. |
| `data-edge.test.mjs` (Node fixtures) | `393905b` | 0, 6 of 6 | R1 variables carry only `handle`. R2 rejection with a +2 minute clock. R3 serialization. Two errors on one query fail closed as `INVALID_RESPONSE`. R4 missing reason. Explicit null page arguments are sent as null. |

The probes, the patch and logs are kept with the coordinator evidence for this review. They are not part of the delivery.

## Verification of the delivery

| Check | Exit | Observation |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` at the head | 0 | Lockfile unchanged |
| Generator twice, `git diff --exit-code` after each, `--check` | 0 each | Blob `0ef40a3e436c2044db4a2b39df8f55c3a1b30d6a` both times, equal to the committed file. Complete SDL including profiles and identity. Largest document 47 of 128 selections |
| `node --test apps/web/tests/social/data/unit.test.mjs` | 0 | 9 of 9 |
| `pnpm verify` | 0 | Specs, harness, lint, types, API tests and production build |
| `pnpm --filter web test:training` | 0 | 54 of 54 |
| `node apps/web/tests/social/data/local.test.mjs <api> <control>` | 0 | One journey, 24 operations, real Go and PostgreSQL. Must be run with `node`, not `node --test`, which drops the arguments |
| `go test -count=1 -run '^Test(Social\|Profile\|Training)' .` in `internal/app` | 0 | Same disposable server |
| Social data, post-drafts and training browser suites | 0 each | 1, 5 and 7 tests, Chrome for Testing 158 headless, Playwright 1.58.2 in a separate tools directory |
| Type check of A's `FeedClient` and C/B method names against `SocialClient` | 0 | Scratch file outside the delivery. `followersAfter` correctly fails to type-check on `profile` |

Behaviour confirmed by reading and tests:

- **Session changes and stale results.** A client is fixed to one viewer, generation and abort signal. Every boundary rechecks them. A late response after a remount rejects with `SESSION_CHANGED`, `outcome: "unknown"` for a sent mutation. A caller abort keeps the caller's reason.
- **401 renewal.** HTTP 401 and a root `UNAUTHENTICATED` on HTTP 200 renew once under the BE2 lock. The replay reuses the same serialized body. A renewal that yields a different member raises `SESSION_CHANGED` without sending the write. Nested authentication errors never replay.
- **Ambiguous writes.** Transport failures, timeouts, 5xx, `INTERNAL`, `RETRY_LATER` and malformed mutation responses carry `outcome: "unknown"`. The live journey dropped a `createPost` acknowledgement and the replay with the same key produced one receipt. A changed payload under the same key returned `IDEMPOTENCY_CONFLICT`.
- **Partial errors and nullability.** One error maps to its code and passes through `reason` (including `INVALID_CURSOR` requested by WEB4-A) and `retryAfterSeconds`. More than one error or an unknown code fails closed. Explicit nulls are preserved. Float milliseconds must be safe non-negative integers.
- **Media.** `putUpload` accepts only a capability object issued by the same client instance. It checks exact origin, path `/media/upload`, grant parameter, MIME type and byte length, and sends no cookies, no referrer and no redirects. Old range grants worked inside 60 seconds and returned 404 after expiry in the live journey.
- **Logs.** The data module has no console, storage or cross-tab calls. `SocialError.message` is the code. The Go request log lists method, path without query, status and duration only. No handle, caption, cookie or grant appeared in any server or client log of these runs.

## Merge with main

`git merge-tree --write-tree origin/main 393905b` was clean. The detached merge commit had the same tree. Main changed only `pnpm-lock.yaml` among the inputs DATA depends on (WEB-MOTION). `services/api/schema` and `apps/web/features/web2` are unchanged since the base.

| Check on the merged tree | Exit | Observation |
| --- | --- | --- |
| Frozen install | 0 | |
| `generate-social.mjs --check` | 0 | |
| Data unit suite | 0 | 9 of 9 |
| `pnpm verify` | 0 | Combined production build |
| `pnpm --filter web test:training` | 0 | 59 of 59 |
| Social data, post-drafts and training browser suites | 0 each | 1, 5 and 7 |
| Motion sequences and motion unit | 0 | 10 of 10 unit |
| Motion browser suite | 0 | 22 of 22 |
| WEB1, WEB2, WEB2-UI and BE2 browser suites | 0 each | 6, 11, 9 and 2 |

## Not covered

- Real phones, Safari, Firefox and the Windows Chrome used by the executor. All browser runs here were headless Chrome for Testing on Linux.
- Live identity and media providers. Only the synthetic processor and the BE2 local harness were used.
- An integrated Next build with the `/media/*` proxy and mounted social routes. That belongs to WEB4-INT.
- Intermediate upload progress, which the client reports only at start and end by design.

## Correction prompt

```text
Correct WEB4-DATA on feat/social-client from 393905b37bbb5ab89ef47b567d10f23bb76dfd54. Keep the exclusive paths of the original packet and do not merge main.

R1 (P1). Make Profile.followers pageable. In apps/web/features/social/data/social.graphql give query Profile its own selection with optional $followersFirst: Int and $followersAfter: String bound to followers(first:, after:). Keep ProfileFields for the mutations. Regenerate twice, confirm identical output and --check. profile({ handle }) must behave as before. Document the method signature in apps/web/review/WEB4-DATA (bindings.md and the C row of the operation table) and remove the pending note.
Add a multi-page case to apps/web/tests/social/data/local.test.mjs: more than 20 accepted followers plus pending requesters on one owner, walk followers with first 10 until hasNextPage is false, assert every accepted follower exactly once and no requester, continue from the default page cursor, and assert INVALID_CURSOR for another viewer's cursor and for a followRequests cursor. Remember that BE2 allows 10 sign-in mails per source address per 15 minutes. Add a unit case that the encoder sends both new variables.

R2 (P2). Do not reject a just-issued media grant or upload capability on the device clock alone. Return the grant and leave enforcement to the server, or compare expiresAt with the response Date header. Add unit cases with the device clock two minutes ahead and behind.

R4 (P3). Add SELF_FOLLOW and the relationships INVALID_INPUT reason to the reason list with a unit case.

Rerun frozen install, generator checks, the data unit, local and browser suites, pnpm verify and pnpm --filter web test:training. Update the README with the new head, commands and exit codes. Push only feat/social-client and report the new head in Portuguese.
```

R3 needs no change in this round. Record it for INT performance measurement.
