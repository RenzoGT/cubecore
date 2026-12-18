# WCA integration · Identity, results and calendar

18 December 2026 · Proposed Go module · [Measured responses](../research/feasibility.md) · [Product scope](../product/prd.md)

A CubeCore account can follow a competition without linking WCA. Linking proves ownership of a WCA account. A result is official only when it comes from published competition data. Keep these independent even if the same person, event and displayed time appear in a practice video.

## Source selection

| Need | Source | How the application uses it |
| --- | --- | --- |
| Proof of account ownership | [WCA OAuth and v0 guide](https://docs.worldcubeassociation.org/knowledge_base/v0_api.html) | Browser consent, then a server-side code exchange and authenticated identity lookup. Only on connect or recheck |
| Historical results, records and ranks | [WCA results export](https://www.worldcubeassociation.org/export/results) and [metadata](https://www.worldcubeassociation.org/api/v0/export/public) | A scheduled Go job builds a local read model. The feed never downloads an archive or makes one WCA request per profile |
| Upcoming competitions | [WCA competition listing](https://www.worldcubeassociation.org/competitions) and the documented [v0 competition query](https://www.worldcubeassociation.org/api/v0/competitions?country_iso2=BR&start=2026-12-18&end=2027-04-30&page=1) | Cache announcements by competition ID, show source links and freshness, reconcile cancellations independently of results |
| Optional prototype reader | [WCA Software data overview](https://docs.worldcubeassociation.org/knowledge_base/wca_data_overview.html) | The software team endorses a separately operated read API. Keep a replaceable adapter if evaluating it. It is a secondary source with its own lag and availability |

The software team treats v0 as an evolving interface. Before enabling scheduled production polling, confirm suitable use and frequency with WCA Software and follow the data protection contact guidance in the [v0 documentation](https://docs.worldcubeassociation.org/knowledge_base/v0_api.html). No third party was contacted during research. Use the official competition link if automated discovery becomes unavailable.

## 1. Connect from settings

1. Require an active CubeCore session. A same-origin request to start linking creates a one-use, high-entropy state bound to the account, session and allowed return path. Expire it after a short interval, proposed at ten minutes.
2. Use separate registered applications and exact redirect URIs for testing and production. Direct the browser to `https://www.worldcubeassociation.org/oauth/authorize` with response type `code`, client ID, redirect URI, state and the minimum public scope. Validate the scope and S256 PKCE support in staging. Do not request email, birth date, competition management or write access for linking.
3. On the HTTPS callback, reject missing, expired, mismatched and reused state. Recheck the same signed-in member, consume the attempt atomically and handle refusal without altering a previous link. Exchange the code on the Go server at `POST /oauth/token` using the authorization-code grant and the same redirect URI. Never collect a WCA password.
4. Call `GET /api/v0/me` with the bearer token. Validate the returned account identifier. Resolve the optional competitor ID from the provider response, never from editable text. Confirm the exact fields in staging, including a user without competition results.
5. In one transaction enforce unique active links by CubeCore user, WCA account and non-null competitor ID. If the ID belongs to another account, show a generic conflict and a support path. Do not disclose the other member. Never merge accounts by name or email.
6. Discard unused access and refresh credentials after identity verification. Keep a timestamp and require a fresh authorization when ownership or the claimed ID changes. If ongoing grant checks are needed later, revisit encrypted storage, expiry and revocation. The badge describes the last confirmed link. Without retained credentials, external revocation is not detected immediately.
7. Redirect to clean settings without tokens or codes. Redact authorization headers and callback query parameters from logs. Unlink removes the association, profile badge, personalized projections and queued notifications. The public competition dataset has its own lifecycle.

| State shown to member | Meaning and next action |
| --- | --- |
| Connect WCA | No active link. Other CubeCore features still work |
| WCA account linked · no competitor ID | Ownership checked. Offer a recheck after the first official result or ID claim |
| WCA linked · waiting for results | ID confirmed, matching export row absent. Show last successful import time |
| WCA linked | Display authorized profile fields and link to WCA. Allow a manual recheck with a cooldown |
| Reconnect required | A previous check failed definitively. Suppress the active badge until resolved |
| Update delayed | The current dataset is stale. Keep the prior snapshot and its date. A transport timeout alone never disconnects a user |

## 2. Results import

**First beta slice.** Start with a small licensed sample of one event, one final and known positions. Exercise the same parser on a real export before claiming live results. Use a background command in the Go monolith. A new queue service is unnecessary for a single idempotent import.

1. Poll metadata once daily as a starting proposal. Compare `export_date` and `export_version`, honor conditional responses where available and check the archive's `metadata.json` including `export_format_version`. Distinguish an upstream snapshot date from the time we fetched it. Stop on an unsupported major format or missing required columns.
2. Fetch the official TSV ZIP once per new snapshot to bounded temporary storage. Check HTTPS host and redirects, size, archive paths and expanded limits. Compute a SHA-256 digest for local replay detection. Process TSV rows in bounded batches. Never execute upstream SQL in the application database. Avoid the developer database dump.
3. Stage events, countries, current person mappings, competitions, ranks and relevant results. The beta can keep only the competition history needed for linked members plus selected official leaderboards. Label partial coverage explicitly. Import `result_attempts` only where individual attempts are needed. A partial dataset cannot establish global records.
4. Check unique keys, valid references, rank ties, event units, expected totals, row rejects and sample parity against WCA. Activate a new dataset by switching the active snapshot pointer in a transaction. Keep the previous version for recovery. Drop incomplete staging data after diagnosis. On rerun, avoid duplicate announcements.
5. Preserve historical names and representation where appropriate. A WCA person can have more than one record across time. Do not join solely on a display name, infer country rank from residence or assume a results row ID is stable across exports.

| Export value | Interpretation and regression check |
| --- | --- |
| `-1`, `-2`, `0` | DNF, DNS, no result respectively. None becomes a numeric zero or a PB |
| Time `842` | 8.42 seconds. Keep the official raw integer in centiseconds. A practice record of 8,420 ms has different provenance |
| Fewest Moves `28` single, `2867` average | 28 moves and 28.67 moves. Never render either as elapsed time |
| Multi-Blind | Decode the documented legacy and current packed forms separately. Keep unknown time distinct from zero. Preserve solved, attempted and raw score |
| `ranks_single` and `ranks_average` | Keep supplied world, continental and national positions and ties, including missing average rows. Do not re-rank the subset of CubeCore members |

Use the [export README and Allowed Use section](https://www.worldcubeassociation.org/export/results) as the format and attribution contract. When republishing, display the required notice identifying WCA ownership and maintenance, the [results source](https://worldcubeassociation.org/results) and the actual effective date from that release. Keep this visible on ranking screens, profiles, news and generated share images. Check translations against the original notice. Never imply WCA sponsorship.

## 3. Calendar and competitive news

- Query date windows with `start`, `end` and `page`. Use `country_iso2=BR` for the localized beta query. Reconcile a small overlap across windows and retain ongoing multi-day events. Deduplicate by external ID and sort ascending for upcoming events. Store dates as local calendar dates, with separate timestamp fields for registration. Avoid UTC midnight conversion that changes a displayed day.
- Read `Link` relations and pagination headers. Allow only the expected host, path and advancing page number. Stop at the final page, guard against cycles, retry transient errors with bounded backoff and honor `Retry-After`. Mark partial refreshes incomplete. Never infer cancellation solely from a missing row.
- Keep name, ID, city, country, supplied URL, date range, event IDs, announcement, registration and cancellation fields. Exclude organizer and delegate personal details. Filter by event locally. For reschedules update the existing record. For explicit cancellation show a dated status, disable stale calls to register and preserve the official link.
- Start with a six-hour calendar refresh subject to provider guidance and beta demand. Display last successful refresh independently from the result export date. Link each event to WCA for registration and final confirmation.
- Keep the official event calendar independent of solver capabilities. [WCA's June 2026 announcement](https://www.worldcubeassociation.org/posts?page=1) introduces FTO from 2 January 2027 and retires Clock after the 2027 World Championship. Retain historical Clock results. A future competition may list FTO before it is active for current records.
- Baseline the first complete import silently. On subsequent valid snapshots compare official record markers, finalized podiums and eligible personal improvements. Identify each story by competition, event, round, competitor, metric and distinction. Maintain a revision for corrections, retract invalid stories and never post a historical backlog on first import. A better app ranking alone does not imply a record. Require explicit sharing settings before connecting news to a member.

## 4. Internal contracts and release tests

Expose the authenticated member's link state separately from public profile projections. Proposed GraphQL reads are `myWcaLink`, `officialProfile`, `officialRanking` and `competitions`. Include data source, coverage, publication date and last refresh. Write operations start linking, disconnect or request a recheck. OAuth redirects use HTTP. No user operation writes official results, triggers a full export download or receives credentials.

| Boundary | Minimum check |
| --- | --- |
| Identity | Consent denial, replay, account switch at callback, two users claiming one ID, missing ID, unlink, stale profile cache |
| Data | Unsupported version, truncated ZIP, new event, tied ranks, missing average, corrected record, interrupted import, replay and rollback |
| Calendar | BR and global queries, page boundary on the same date, empty second page, changed venue, rescheduled and cancelled competitions |
| Privacy | Private follow revoked, removed badge, inaccessible association from a shared URL, opt-out before a news job runs |
| Operations | Track snapshot age, failed attempts, row counts, bytes, duration, calendar completeness and skipped duplicates. Exclude tokens and personal payloads from telemetry |

A live OAuth link, full import, automatic news generation and calendar reconciliation still require implementation. See the [evidence log](../research/feasibility.md) for the checks completed so far.
