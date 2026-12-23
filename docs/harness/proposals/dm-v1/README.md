# dm-v1 · Private message contract proposal

DM-CONTRACT · 23 December 2026 · Proposal for coordinator review. Base [e7d0f12](https://github.com/RenzoGT/cubecore/commit/e7d0f128c81821e735d6e89002507c0cc2cd8503).

[Social](../../../../specs/social/README.md) · [Profiles](../../../../specs/profiles/README.md) · [Authentication](../../../../specs/authentication/README.md) · [posts-v1](../../posts-v1/README.md) · [Atlas messages](../../../design/atlas/inventory.md#i04) · [Atlas decisions](../../../design/atlas/coverage.md#d21)

One-to-one text between members. Nothing here is implemented. SOCIAL-06 and SOCIAL-07 stay open, and no current contract, screen, table, route or endpoint changes.

| File | Purpose |
| --- | --- |
| [proposal.graphql](proposal.graphql) | Operations and types, outside the served schema |
| [schema.sql](schema.sql) | PostgreSQL sketch, not a migration |
| [examples.json](examples.json) | Synthetic members, access rows, races, errors and localized text |
| [model.mjs](model.mjs) | In-memory reading of the rules, for tests only |
| [contract.test.mjs](contract.test.mjs) | Contract tests without dependencies |
| [costs.mjs](costs.mjs) | Refresh estimate |

## Blocking dependency

**Messaging cannot open for anyone yet.** The service has no age policy. members.age_confirmed_at records a checkbox, which does not show that someone is an adult. The contract reads one internal value per member, ADULT, PROTECTED or UNRESOLVED, and UNRESOLVED denies. Every current account is UNRESOLVED until the login and onboarding work defines an accepted signal.

## Scope

Included. A first message, received and sent requests, accept, decline, withdraw, text conversations, private read position, history, resume, request preference, the effect of a block, and reports with selected evidence.

Left out. Groups, attachments, link previews, reactions, search, edit, delete, delete for me, mute, typing, presence, read receipts, push and email. The Atlas draws delete for me, mute and optional receipts ([I13](../../../design/atlas/inventory.md#i13), [S22](../../../design/atlas/inventory.md#s22)). They need their own decision.

## Who may contact whom

All conditions are checked on the server, for every read and write, in this order.

1. Both accounts are active and different, with no block either way.
2. Neither side is UNRESOLVED. Each PROTECTED side has an explicit record authorizing the other member. A follow, a shared community or a guardian link is not that record. Two protected members need both records.
3. An open conversation continues whatever the request preference says.
4. A new contact obeys the recipient's preference. MEMBERS admits any eligible member, FOLLOWERS only accepted followers, NOBODY no one. The default is MEMBERS.
5. Two adults who follow each other write directly. Everyone else sends a request, protected members included.

Any failure gives the single answer UNAVAILABLE, including for a member who does not exist. The API never returns age, protection, preference, block direction or refusal. The client shows the one [I12 text](../../../design/atlas/inventory.md#i12). The viewer learns only whether contact is open now.

## States

| Request | Set by | Effect |
| --- | --- | --- |
| PENDING | Sender | One text of up to 300 characters. The sender cannot write again |
| ACCEPTED | Recipient | The text becomes the next message of the conversation, with the same ID |
| DECLINED | Recipient | Leaves the recipient's list. The sender still sees a sent request, with no event and no revision change |
| WITHDRAWN | Sender | Leaves both lists. The sender cannot ask the same person again until a pause is decided |

| Conversation | Meaning |
| --- | --- |
| ACTIVE | Both may write while the contact rules hold |
| ENDED | A block happened. History remains for whoever may read it. Writing again needs a new request, or a direct start after new mutual follows |

- **Decline.** Withdrawing or retrying behaves the same whether the request waits or was declined, so neither reveals the refusal. The member who declined may still write, because the other side already asked. That accepts the old request and opens the conversation. The Atlas undo ([I21](../../../design/atlas/inventory.md#i21)) is a client delay before sending the decline.
- **Crossed requests.** The first commit wins. The second member gets ROUTE_CHANGED, keeps the text and sees the request waiting for an answer. Writing is not treated as accepting.
- **Block.** setMemberBlocked keeps its signature. In its transaction, messaging ends the conversation, declines a pending request from the blocked member and withdraws the blocker's own request. The blocker keeps the history to report it. The blocked member loses history, lists, counters and notices. An unblock restores no follow and no permission to write. Blocking and unblocking cannot reset a refusal or a withdrawal.
- **Lost eligibility.** Suspension, deletion in progress or a removed authorization hides the conversation from both sides. This is the closed reading of an undecided rule.

## Access matrix

A asked B. C is an eligible adult with no part in it. Report NO_TEXT means that the member received nothing to report.

| Situation | Member | Route to the other | Request seen | History | Send | Report |
| --- | --- | --- | --- | --- | --- | --- |
| WAITING | A | REQUEST_SENT | SENT | NONE | UNAVAILABLE | NO_TEXT |
| WAITING | B | REQUEST_RECEIVED | RECEIVED | NONE | UNAVAILABLE | YES |
| DECLINED | A | REQUEST_SENT | SENT | NONE | UNAVAILABLE | NO_TEXT |
| DECLINED | B | DIRECT | NONE | NONE | UNAVAILABLE | YES |
| WITHDRAWN | A | UNAVAILABLE | NONE | NONE | UNAVAILABLE | NO_TEXT |
| WITHDRAWN | B | REQUEST | NONE | NONE | UNAVAILABLE | YES |
| ACCEPTED | A | CONVERSATION | NONE | READ | YES | YES |
| ACCEPTED | B | CONVERSATION | NONE | READ | YES | YES |
| B_BLOCKED_A | A | UNAVAILABLE | NONE | NONE | UNAVAILABLE | YES |
| B_BLOCKED_A | B | UNAVAILABLE | NONE | READ | CONVERSATION_CLOSED | YES |
| B_UNBLOCKED_A | A | REQUEST | NONE | READ | CONVERSATION_CLOSED | YES |
| B_UNBLOCKED_A | B | REQUEST | NONE | READ | CONVERSATION_CLOSED | YES |
| Any | C | REQUEST | NONE | NONE | UNAVAILABLE | UNAVAILABLE |

C's lists, counters and revision are identical in every situation. A known ID and a missing ID give C the same answer. A blocked sender can tell that contact closed, as the current profile and post operations already show. The API does not say why.

## Operations

Use the BE2 session, same-origin and CSRF rules, one social root field per document and Cache-Control: no-store, as in [be4-posts-1](../../../../services/api/docs/posts-contract.md). The actor always comes from the session. IDs are canonical lowercase UUIDs. Text is trimmed, may contain line breaks and is counted in Unicode characters.

| Operation | Rule |
| --- | --- |
| messageContact | Call before showing the composer, so it can say where the text goes |
| startConversation | Carries the route shown to the member. If it changed, nothing is written and the text stays in the composer |
| acceptMessageRequest, declineMessageRequest | Recipient only. Repeating the same answer succeeds without a second event |
| withdrawMessageRequest | Sender only |
| messageRequests, conversations | Separate lists. Default 20, maximum 50, newest first. Cursors expire after 24 hours and bind viewer and list. Filter before the limit. Reload the first page when the revision changes and merge by ID, because new activity moves a conversation up |
| messages | Pages by position, a number assigned in commit order inside one conversation. olderThan goes back, newerThan resumes after the last position held. Positions need no expiry because each call rechecks access |
| sendMessage | Up to 1,000 characters, proposed to match comments |
| markConversationRead | Moves forward only, never beyond the last message, and is never shown to the other member. Naturally repeatable, so it has no operation ID |
| messageSummary | Unread conversations and waiting requests, separately, plus an opaque revision |
| reportMessages | See [reports](#reports) |

**Idempotency.** Each other mutation carries an operationId. Receipts are unique by member, operation and ID with a digest of the normalized input, as in social_receipts. The same input returns the first result after a fresh access check. Different input gives IDEMPOTENCY_CONFLICT. On an ambiguous timeout the client repeats the same ID and text. A failed operation stores nothing.

**Resume.** On focus, reconnect or sign-in, load messageSummary, then read each open conversation with newerThan until hasMore is false. Unsent text stays in the field and is not queued offline ([I10](../../../design/atlas/inventory.md#i10)). Drop all message state when the identity generation changes. Keep message text out of the service worker, persistent storage, logs, analytics, page titles and URLs.

| Code / reason | Client behavior |
| --- | --- |
| UNAUTHENTICATED | Renew once and resume only as the same member |
| UNAVAILABLE | Neutral view for missing, foreign, closed or revoked access |
| CONFLICT / ROUTE_CHANGED | Call messageContact again and let the member confirm |
| CONFLICT / REQUEST_ANSWERED | The request already has another answer. Reload |
| CONFLICT / CONVERSATION_CLOSED | Keep the history and close the field |
| IDEMPOTENCY_CONFLICT, RATE_LIMITED, RETRY_LATER | As in be4-posts-1 |
| INVALID_INPUT | INVALID_ID, INVALID_TEXT, INVALID_ROUTE, INVALID_PAGE, INVALID_CURSOR, INVALID_POSITION, INVALID_POLICY, INVALID_SELECTION, INVALID_REASON, SELF_CONTACT |

**Limits.** Count requests per sender over a window, including withdrawn ones. Count sends per minute. The values are open and the service must refuse to start messaging without them. Throttle refused contact attempts and messageContact separately, so probing has a cost.

## Reports

- The reporter selects 1 to 20 texts. The server copies those rows and nothing else, ignoring any client copy. One foreign ID rejects the whole report.
- One open report per reporter and reported member. A repeat returns the same report and adds newly selected texts.
- Reporting still works after a block, refusal or withdrawal, using IDs the client received. Otherwise a sender could block to escape a report. The response has no conversation data, and the reported member sees no change.
- Review is not a member operation and is absent from the SDL. A reviewer needs an unexpired grant for that one report, cannot be a party to it, and gets only the copied evidence. Each read is recorded. The reporter's ID is withheld. No moderator, community or administrator role implies access.
- Who grants access, who reviews, the reason list, deadlines and retention are undecided. With no grants, nobody can read a report.

## Transactions

Each command is one transaction with no network call. Take locks in this order.

1. **Both members**, by ascending ID. Contact changes use FOR UPDATE and sends use FOR NO KEY UPDATE. Do not use FOR SHARE for sends. See [evidence](#evidence).
2. Recheck the session, then the receipt, then access and limits.
3. The latest request of the pair or the conversation row, FOR UPDATE.
4. Write the message, conversation position, participants, mailbox revisions by ascending member ID, outbox event and receipt.

Outcomes follow commit order. The route is what A sees at the end.

| First commit | Second | Result of the second | Route for A |
| --- | --- | --- | --- |
| B accepts | B accepts on another device | OK | CONVERSATION |
| B accepts | B declines | CONFLICT / REQUEST_ANSWERED | CONVERSATION |
| B declines | B accepts | CONFLICT / REQUEST_ANSWERED | REQUEST_SENT |
| B accepts | A withdraws | CONFLICT / REQUEST_ANSWERED | CONVERSATION |
| A withdraws | B accepts | UNAVAILABLE | UNAVAILABLE |
| B declines | A withdraws | OK | UNAVAILABLE |
| B accepts | B blocks A | OK | UNAVAILABLE |
| B blocks A | B accepts | UNAVAILABLE | UNAVAILABLE |
| B blocks A | A withdraws | UNAVAILABLE | UNAVAILABLE |
| A requests B | B requests A | CONFLICT / ROUTE_CHANGED | REQUEST_SENT |
| A requests B | A requests B on another device | CONFLICT / ROUTE_CHANGED | REQUEST_SENT |
| B blocks A | A requests B | UNAVAILABLE | UNAVAILABLE |

The current Block use case locks the actor before the target, which can deadlock with step 1. In the probe this delayed a block by up to 5 seconds under continuous sends. Backend 1 must change Block to ascending order.

| Key or index | Protects or serves |
| --- | --- |
| dm_requests_outstanding_key | One waiting or declined request per pair, in either direction |
| dm_conversations pair key | One conversation per pair |
| dm_participants composite key and check | No third participant. Follows the membership rule in the [data model](../../../database/domain.md) |
| dm_messages (conversation, position) | History, resume and last message. Its sender must be a participant |
| dm_participants_inbox_idx | Conversation list and unread count |
| dm_requests_received_idx, dm_requests_sent_idx | Request lists and the request limit |
| dm_reports_open_key | One open report per reporter and reported member |

Request text stays out of dm_messages until acceptance, so no conversation query can return it early. The outbox holds a recipient, a kind and an internal subject, never text or a sender. Delivery rechecks access and emits a neutral notice.

## Refresh and cost

Poll while the page is visible. Use messageSummary every 60 seconds, messages with newerThan every 10 seconds in the open conversation, and one call on focus or reconnect. Stop when hidden, offline or signed out, add jitter and back off on errors. A new message appears within about 10 seconds in an open conversation and 60 elsewhere. A block needs no push because the next read is denied.

Assumptions per member each month are 300 visible minutes, 60 of them in a conversation, 1.5 KB per response and 60 messages at 1.5 KB stored. Run `node costs.mjs` to change them. These are not usage measurements.

| Members | Requests/month | Peak requests/s | Transfer GB | New storage GB/month | Render transfer USD |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 66,000 | 0.12 | 0.10 | 0.01 | 0.01 |
| 1,000 | 660,000 | 1.22 | 0.99 | 0.09 | 0.15 |
| 10,000 | 6,600,000 | 12.22 | 9.90 | 0.90 | 1.49 |

The VPS package in the [cost model](../../../infrastructure/costs.md) includes far more transfer, so its bill does not change at these volumes. Prices are the ones recorded there on 18 December 2026 and were not rechecked. Server-sent events would cut delay and add held connections, reconnection and session revocation work. WebSockets add more. Consider either only if members find 10 seconds too slow or polling load is measured as a problem. No new vendor is needed.

## Dependencies

| Work | Needed from it |
| --- | --- |
| Login and onboarding, [#54](https://github.com/RenzoGT/cubecore/pull/54), [#56](https://github.com/RenzoGT/cubecore/pull/56) | An accepted adult signal, protected state, authorized contact records and account states for scheduled deletion. Google or Apple sign-in alone does not prove age |
| WEB4-INT, [#62](https://github.com/RenzoGT/cubecore/pull/62) | One mounted social session with its member generation, abort on session change, and an entry point to messages on Home. Start the client slices after it is accepted |
| BE4 | A messaging step inside the setMemberBlocked transaction. A list of blocked members does not exist yet and [S25](../../../design/atlas/inventory.md#s25) needs it |
| Safety operation | Grants, reviewers, reason list and retention |

## Future slices

Names are suggestions. The coordinator assigns IDs. Backend and web share only the reviewed SDL and examples.json.

| Slice | Owns | Done when |
| --- | --- | --- |
| Backend 1 · Contact and requests | Eligibility port that denies by default, preference, contact, request commands and block step | Races and refusal secrecy pass on PostgreSQL |
| Backend 2 · Conversations | Send, history, read position, summary, limits | A, B, C, paging, replay and block pass through GraphQL |
| Backend 3 · Reports and notices | Evidence, grants, read record, outbox delivery | SOCIAL-06 reviewer and SOCIAL-07 duplicate cases pass. Review access waits for its owner |
| Web 1 · Message client | Generated types, polling, identity fencing, fixtures | Account switch and late responses leave no text behind |
| Web 2 · Inbox and requests | I04 to I06, I11, I12, I15 to I23, S22 | Both languages and themes, keyboard and narrow screens |
| Web 3 · Conversation and safety | I07 to I10, I14, report and block from a conversation | Retry, resume, block and report pass with two browsers |

Do not enable messaging before reports work and someone can review them.

## Open decisions

| Decision | Recommendation | Until decided |
| --- | --- | --- |
| How a member counts as adult, D03 | Decide with login and legal review | Everyone is denied |
| Who authorizes contact for ages 13 to 17, D04 and D05 | One explicit record per contact, after a safety review | No contact |
| Request limits and pause after withdrawal or refusal, D23 | Choose values before the first beta | Service does not open. No second request |
| Mutual follows skip the request, S22 | Keep for adults. Under NOBODY this proposal still refuses, which S22 does not say | As modeled |
| Crossed requests | Require an explicit accept | As modeled |
| First text of 300 and message of 1,000 characters | Approve both | Proposed values |
| Blocked member's access to old messages | Hide, as SOCIAL-06 asks | Hidden |
| History after suspension, deletion or removed authorization, D17 and D18 | Decide with retention | Hidden from both. The schema.sql cascades are placeholders |
| Retention of messages, withdrawn text, receipts and evidence | Legal and product review | No automatic deletion is promised |
| Review owner, reasons, deadlines and appeals, D13 and D39 | Define before opening | No reader |
| Read receipts, mute and delete for me | Leave for a later version | Absent |

## Evidence

Run from the repository root with Node 24.

```sh
node --test docs/harness/proposals/dm-v1/contract.test.mjs
```

The tests exercise the in-memory model, one serial command at a time. They show that the rules are consistent, not that a service enforces them.

### R1 · CRLF checkouts

**Diagnosis.** At 55810a5 the suite passed 22 of 22 with LF and 21 of 22 with CRLF. Git stores these files with LF, and a Windows checkout can convert them. The SDL helper required LF right after the opening brace, so it found no type and read an index of null. The contract itself was not affected.

**Fix.** Tests normalize each document when reading it and again before parsing it. This covers the SDL, README, examples and current schema files. The other patterns work within one line, already accepted CRLF and now receive LF too. A missing type names itself and the file searched. No rule, type, example value or model behavior changed.

**Coverage.** The document check runs with LF, CRLF and one LF file among CRLF files, whatever the checkout holds. In each case, seven altered copies must still fail, including a renamed field, an extra field, a renamed type, a removed operation, a changed current type and a changed README or example row.

To repeat it on any system, commit first and use throwaway clones. The setting stays inside each clone.

```sh
git clone -c core.autocrlf=false . ../dm-lf
git clone -c core.autocrlf=true . ../dm-crlf
git -C ../dm-crlf ls-files --eol docs/harness/proposals/dm-v1 services/api/schema
node --test ../dm-lf/docs/harness/proposals/dm-v1/contract.test.mjs
node --test ../dm-crlf/docs/harness/proposals/dm-v1/contract.test.mjs
```

**Results.** On Linux with Node 24.24, the author reproduced 21 of 22 in a CRLF clone of 55810a5. After the fix, LF and CRLF clones passed 28 of 28, check:specs and test:harness. The author did not run it on Windows.

### Disposable database probe

The author ran the sketch on a disposable PostgreSQL 17.12 container with migrations 1 to 5 and synthetic rows, then removed it. That probe is not in the repository.

- Sixty pairs per race for crossed requests, and for accept with accept, decline, withdraw and block, ended only in the outcomes above.
- Lock mode matters, because a member must not be able to delay being blocked. Six senders without a quota ran for 3 seconds, four runs per setting. With FOR SHARE the block waited until they stopped, in all eight runs. With FOR NO KEY UPDATE and ascending order it took 17 to 26 ms. With the current Block order it took 16 ms to 5 seconds, with up to 14 deadlocks. No send committed after a block in any run.
- A third participant, a message from a third member, a second conversation and a second outstanding request were refused by constraints.
- About 199,000 messages of 100 characters took 713 bytes each with indexes, participants, receipt and event. The estimate uses 1,500. List, history, resume and summary queries used the intended indexes and ran under 1 ms on that small set. PostgreSQL still scanned the small members and social_blocks tables. Repeat with realistic volume.
- The SDL composed with the current schema files and validated in graphql-js 16. gqlgen was not run.

No GraphQL server, browser, device, real account or provider was used.
