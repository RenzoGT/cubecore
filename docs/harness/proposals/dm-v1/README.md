# dm-v1 · Private message contract proposal

DM-CONTRACT-R4 · 24 December 2026 · Proposal for an independent retest. Base [f8316be](https://github.com/RenzoGT/cubecore/commit/f8316be6cbeb3c932c2150735a961a1407b70810). R2 answers the [review of e2a3b95](https://github.com/RenzoGT/cubecore/blob/8db1be8/docs/harness/reviews/dm-contract-review.md). R3 answers the [review of 37ca92d](https://github.com/RenzoGT/cubecore/blob/bc45071/docs/harness/reviews/herdr-16-review.md). R4 answers the [retest of 2bc8d31](https://github.com/RenzoGT/cubecore/blob/2aee8ab/docs/harness/reviews/herdr-16-retest-r3.md). See [R4](#r4--status-revisions), [R3](#r3--review-findings) and [R2](#r2--review-findings).

[Social](../../../../specs/social/README.md) · [Profiles](../../../../specs/profiles/README.md) · [Authentication](../../../../specs/authentication/README.md) · [posts-v1](../../posts-v1/README.md) · [Atlas messages](../../../design/atlas/inventory.md#i04) · [Atlas decisions](../../../design/atlas/coverage.md#d21)

One-to-one text between members. Nothing here is implemented. SOCIAL-06 and SOCIAL-07 stay open, and no current contract, screen, table, route or endpoint changes.

| File | Purpose |
| --- | --- |
| [proposal.graphql](proposal.graphql) | Operations and types, outside the served schema |
| [schema.sql](schema.sql) | PostgreSQL sketch, not a migration |
| [examples.json](examples.json) | Synthetic members, access rows, races, errors and localized text |
| [model.mjs](model.mjs) | In-memory reading of the rules, for tests only |
| [contract.test.mjs](contract.test.mjs) | Contract tests without dependencies |
| [database.test.mjs](database.test.mjs) | Optional tests of schema.sql and the transactions on a disposable PostgreSQL |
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
4. A waiting request keeps its answer. The recipient may accept or decline it, and the sender may withdraw it, whatever the preference says.
5. A member who withdrew cannot start contact with that person. See [pause](#pause-after-a-withdrawal).
6. A new contact obeys the recipient's preference. MEMBERS admits any eligible member, FOLLOWERS only accepted followers, NOBODY no one. The default is MEMBERS.
7. Two adults who follow each other write directly. Everyone else sends a request, protected members included.

Any failure gives the single answer UNAVAILABLE, including for a member who does not exist. The API never returns age, protection, preference, block direction or refusal. The client shows the one [I12 text](../../../design/atlas/inventory.md#i12). The viewer learns only whether contact is open now.

## States

| Request | Set by | Effect |
| --- | --- | --- |
| PENDING | Sender | One text of up to 300 characters. The sender cannot write again |
| ACCEPTED | Recipient | The text becomes the next message of the conversation, with the same ID |
| DECLINED | Recipient | Leaves the recipient's list. The sender still sees a sent request, with no event and no revision change |
| WITHDRAWN | Sender | Leaves both lists. The sender's own direction is paused |

| Conversation | Meaning |
| --- | --- |
| ACTIVE | Both may write while the contact rules hold |
| ENDED | A block happened. History remains for whoever may read it. Writing again needs a new request, or a direct start after new mutual follows |

- **Decline.** Withdrawing or retrying behaves the same whether the request waits or was declined, so neither reveals the refusal. The member who declined may still write, because the other side already asked. That accepts the old request and opens the conversation. The Atlas undo ([I21](../../../design/atlas/inventory.md#i21)) is a client delay before sending the decline.
- **Crossed requests.** The first commit wins. The second member gets ROUTE_CHANGED, keeps the text and sees the request waiting for an answer. Writing is not treated as accepting.
- **Block.** setMemberBlocked keeps its signature. In its transaction, messaging ends the conversation, declines a pending request from the blocked member and withdraws the blocker's own request. The blocker keeps the history to report it. The blocked member loses history, lists, counters and notices. An unblock restores no follow and no permission to write. Blocking and unblocking cannot reset a refusal or a withdrawal.
- **Lost eligibility.** Suspension, deletion in progress or a removed authorization hides the conversation and any request from both sides. This is the closed reading of an undecided rule. If access returns, the same lists return, a pause stays and old notices do not come back.
- **Preference change.** It governs new contact only. A request that already waits stays in the recipient's list and can be accepted, because its sender wrote when that was allowed. The sender sees no difference and gets no event or revision. Someone who wants it gone declines it.

### Pause after a withdrawal

A pause belongs to one direction. If A withdraws a request to B, A cannot start contact with B. B is free to write to A. A withdrawal by B adds B's own pause and leaves A's in place.

Only an opened conversation ends a pause, and it ends both directions. While A is paused, three paths open it, and each needs B to have made contact.

- B sends a request and A accepts it.
- B sends a request, A declines it and later writes to B. This is the [decline](#states) rule that already existed. B's request still stands, and A's own text is the consent on A's side. The refusal alone does not end the pause, and the path closes if B withdraws first.
- B writes directly under mutual follows.

A request that B withdraws, a refusal, a block, an unblock, a new follow, a restored authorization and elapsed time change nothing.

If both sides are paused, neither can start and the pair stays closed. The missing piece is the length of the pause, which is [undecided](#open-decisions). Storing each direction with its date lets a length be added later without changing these rules. Either member sees only UNAVAILABLE.

| Steps in commit order | Route for A | Route for B |
| --- | --- | --- |
| A requests B, A withdraws | UNAVAILABLE | REQUEST |
| A requests B, A withdraws, B requests A, B withdraws | UNAVAILABLE | UNAVAILABLE |
| B requests A, B withdraws, A requests B, A withdraws | UNAVAILABLE | UNAVAILABLE |
| A requests B, A withdraws, B requests A | REQUEST_RECEIVED | REQUEST_SENT |
| A requests B, A withdraws, B requests A, A declines | DIRECT | REQUEST_SENT |
| A requests B, A withdraws, B requests A, A declines, A writes to B | CONVERSATION | CONVERSATION |
| A requests B, A withdraws, B requests A, A declines, B withdraws | UNAVAILABLE | UNAVAILABLE |
| A requests B, A withdraws, B blocks A, B unblocks A | UNAVAILABLE | REQUEST |
| A requests B, A withdraws, A blocks B, A unblocks B | UNAVAILABLE | REQUEST |
| A requests B, A blocks B, A unblocks B | UNAVAILABLE | REQUEST |
| A requests B, B blocks A, B unblocks A | REQUEST_SENT | DIRECT |
| A requests B, A withdraws, B requests A, A accepts | CONVERSATION | CONVERSATION |
| A requests B, A withdraws, B requests A, A accepts, B blocks A, B unblocks A | REQUEST | REQUEST |

## Access matrix

A asked B, and B opened the request list before the next step, except in WITHDRAWN_UNSEEN. In the conversation, A read B's reply. C is an eligible adult with no part in it. Report NO_TEXT means that the member received nothing to report.

| Situation | Member | Route to the other | Request seen | History | Send | Report |
| --- | --- | --- | --- | --- | --- | --- |
| WAITING | A | REQUEST_SENT | SENT | NONE | UNAVAILABLE | NO_TEXT |
| WAITING | B | REQUEST_RECEIVED | RECEIVED | NONE | UNAVAILABLE | YES |
| DECLINED | A | REQUEST_SENT | SENT | NONE | UNAVAILABLE | NO_TEXT |
| DECLINED | B | DIRECT | NONE | NONE | UNAVAILABLE | YES |
| WITHDRAWN | A | UNAVAILABLE | NONE | NONE | UNAVAILABLE | NO_TEXT |
| WITHDRAWN | B | REQUEST | NONE | NONE | UNAVAILABLE | YES |
| WITHDRAWN_UNSEEN | A | UNAVAILABLE | NONE | NONE | UNAVAILABLE | NO_TEXT |
| WITHDRAWN_UNSEEN | B | REQUEST | NONE | NONE | UNAVAILABLE | UNAVAILABLE |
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
| messageContact | Call before showing the composer, so it can say where the text goes. Each call spends a [check](#limits) |
| startConversation | Carries the route shown to the member. If it changed, nothing is written and the text stays in the composer |
| acceptMessageRequest, declineMessageRequest | Recipient only. Repeating the same answer succeeds without a second event |
| withdrawMessageRequest | Sender only |
| messageRequests, conversations | Separate lists. Default 20, maximum 50, newest first. Cursors expire after 24 hours and bind viewer and list. Filter before the limit. When the revision changes, start again from the first page instead of merging into old pages, because new activity moves a conversation up and lost access removes one |
| messages | Pages by position, a number assigned in commit order inside one conversation. olderThan goes back, newerThan resumes after the last position held. Positions need no expiry because each call rechecks access |
| sendMessage | Up to 1,000 characters, proposed to match comments |
| markConversationRead | Moves forward only, never beyond the last message, and is never shown to the other member. Naturally repeatable, so it has no operation ID |
| messageSummary | Unread conversations and waiting requests, separately, plus an opaque [revision](#revision-and-revoked-access) |
| updateMessageSettings | Sets the whole preference and returns it. Naturally repeatable, so it has no operation ID. Do not repeat an old value after the member chose another |
| reportMessages | See [reports](#reports) |

### Repeated operations

Every mutation except markConversationRead and updateMessageSettings carries an operationId. Receipts are unique by member, operation and ID with a digest of the normalized input, as in social_receipts. They store the affected entity, never a result or text.

A repeat with the same input checks the session and the access that its answer needs, as they are now. It returns the current projection, writes nothing and spends no limit. It also leaves shown_at alone, whichever fields the client selects. Without that access it gives UNAVAILABLE, like a new operation. Different input gives IDEMPOTENCY_CONFLICT.

| Repeated operation | Access needed now | Answer |
| --- | --- | --- |
| startConversation | Contact with the other member is not UNAVAILABLE | Current contact. After acceptance it is CONVERSATION. After the sender's own withdrawal it is the UNAVAILABLE error |
| acceptMessageRequest | The member may read the conversation | Current conversation. After the member's own block it returns the closed history |
| sendMessage | The member may read the conversation | The same message |
| declineMessageRequest, withdrawMessageRequest | Contact with the other member is open | true, meaning that this command was committed. It does not describe a later state |
| reportMessages | The reporter's session only | The same report ID, also after a block or a revocation |
| setMemberBlocked | As in be4-posts-1, whatever the message access | The value that was sent |

On an ambiguous timeout the client repeats the same ID and text. If the repeat gives UNAVAILABLE, it reloads and does not say whether the first attempt arrived. A failed operation stores no receipt, so the same ID may be tried again.

### Revision and revoked access

messageSummary.revision changes for a member when that member's lists, counters, messages or access to them change. It does not change for anyone else, because a revision without a visible cause would hint at a hidden action. Two exclusions follow. It does not cover messageContact, so a stricter preference or a pause is not announced, and it does not cover profile names.

**Who changes it.** Messaging commands update the mailboxes they affect. Changes made elsewhere call one messaging step, accessChanged, in the same transaction as the change itself.

| Change | Owner | Mailboxes updated |
| --- | --- | --- |
| Block or unblock | setMemberBlocked | Each of the two whose lists change |
| Contact authorization granted or removed | The future authorization operation | Each of the two whose lists change |
| Eligibility, suspension, reactivation or deletion in progress | Login, onboarding and account operations | The member, whose own access changes, and each counterpart whose lists change |

The step reads what each side sees of the pair before the change and compares it afterwards. Looking only afterwards misses a request that the change itself closed. When A blocks B with a request waiting, both revisions move. If B had declined it, only A's moves, because B's list did not contain it. Sharing nothing moves neither. A suspension follows the same rule for each counterpart: if B declined A's request, suspending or reactivating A moves only A's revision.

The step also cancels [waiting notices](#notices). It only updates the counterparts' mailboxes, which exist since the first request, so it needs no lock on those members. An authorization that ends by date needs its owner to commit that end, because a clock changes no revision. Reads check access on their own and deny at once, even if an owner forgets the step.

**What the client does.** Compare the revision for equality. When it differs, or a read gives UNAVAILABLE, drop every fetched list, page and text, then load again what is on screen. Load messageSummary before the lists and discard responses that started before the change. An open conversation finds out on its next read, within about 10 seconds. Lists and other text find out within about 60 seconds. After being hidden or offline, load messageSummary before showing fetched text again. The server cannot recall what a member already read or copied.

**Resume.** On focus, reconnect or sign-in, load messageSummary, then read each open conversation with newerThan until hasMore is false. Unsent text stays in the field and is not queued offline ([I10](../../../design/atlas/inventory.md#i10)). Drop all message state when the identity generation changes. Keep message text out of the service worker, persistent storage, logs, analytics, page titles and URLs.

### Errors

| Code / reason | Client behavior |
| --- | --- |
| UNAUTHENTICATED | Renew once and resume only as the same member |
| UNAVAILABLE | Neutral view for missing, foreign, closed or revoked access |
| CONFLICT / ROUTE_CHANGED | Call messageContact again and let the member confirm |
| CONFLICT / REQUEST_ANSWERED | The request already has another answer. Reload |
| CONFLICT / CONVERSATION_CLOSED | Keep the history and close the field |
| IDEMPOTENCY_CONFLICT, RATE_LIMITED, RETRY_LATER | As in be4-posts-1 |
| INVALID_INPUT | INVALID_ID, INVALID_TEXT, INVALID_ROUTE, INVALID_PAGE, INVALID_CURSOR, INVALID_POSITION, INVALID_POLICY, INVALID_SELECTION, INVALID_REASON, SELF_CONTACT |

### Limits

Three separate budgets per member. Their values are open and the service must refuse to start messaging without all of them. The numbers in examples.json are for tests.

| Action | Contacts per window | Sends per minute | Checks per minute |
| --- | ---: | ---: | ---: |
| startConversation as REQUEST | 1 | 0 | 0 |
| startConversation as DIRECT | 1 | 1 | 0 |
| DIRECT after declining that member's request | 0 | 1 | 0 |
| sendMessage | 0 | 1 | 0 |
| messageContact | 0 | 0 | 1 |
| startConversation refused by UNAVAILABLE, ROUTE_CHANGED or a spent contact or send budget | 0 | 0 | 1 |
| Accepting, declining, withdrawing, a repeated operation, invalid input, a refused sendMessage | 0 | 0 | 0 |

- A request pays when it is written. Acceptance charges nobody again. A withdrawal, a refusal or a block returns nothing.
- When checks run out, messageContact and new starts give RATE_LIMITED before looking at the contact, so every member gives the same answer. Open conversations, repeats, reports, blocks and reads continue.
- A refused start commits only its check. Every rule is evaluated before the first write, so the transaction holds nothing else.
- Count and debit under the member's own row lock, so two devices share one budget.
- Show the copy rateLimited for a refused REQUEST and slowDown for the other cases.

## Reports

- The reporter selects 1 to 20 texts. The server copies those rows and nothing else, ignoring any client copy.
- **Selection.** An incoming text counts only if a query already returned it to the reporter. messageRequests, conversations, conversation and messages record it in shown_at the first time, in the same transaction, when the text field was selected. A counter, a notice and a mutation do not, even when the mutation returns the text. Clients therefore display text only from queries, and load messages after accepting. Acceptance copies the mark with the text. The reporter's own texts are always eligible, together with at least one incoming text.
- A text that was never shown answers UNAVAILABLE, like a foreign or unknown ID, and one such ID rejects the whole report. A request withdrawn before the recipient saw it therefore stays private. One withdrawn after that can still be reported.
- shown_at says that the text was delivered, not that someone read it. It is internal and never reaches the sender, the reviewer or the SDL.
- One open report per reporter and reported member. A repeat returns the same report and adds newly selected texts.
- Reporting still works after a block, refusal, withdrawal or lost eligibility. Otherwise a sender could block to escape a report. The response has no conversation data, and the reported member sees no change.
- Review is not a member operation and is absent from the SDL. A reviewer needs an unexpired grant for that one report, cannot be a party to it, and gets only the copied evidence. Each read is recorded. The reporter's ID is withheld. No moderator, community or administrator role implies access.
- Who grants access, who reviews, the reason list, deadlines and retention are undecided. With no grants, nobody can read a report.

## Transactions

Each command is one transaction with no network call. Take locks in this order.

1. **Both members**, by ascending ID. Contact changes use FOR UPDATE and sends use FOR NO KEY UPDATE. Do not use FOR SHARE for sends. See [evidence](#evidence).
2. Recheck the session, then the receipt, then access and limits.
3. The outstanding request of the pair or the conversation row, FOR UPDATE.
4. Write the message, conversation position, participants, pauses, mailbox revisions by ascending member ID, outbox events, cancelled notices, budget debit and receipt.

A change to one member, such as a suspension, locks that member FOR UPDATE and then follows step 4. The received list chooses its page after checking contact access, marks that page and returns it in one statement. A row outside the page, or whose contact closed first, is neither marked nor returned. The marking repeats the PENDING condition, so neither is a request whose withdrawal committed first.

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
| B sets NOBODY | A requests B | UNAVAILABLE | UNAVAILABLE |
| A requests B | B sets NOBODY | OK | REQUEST_SENT |
| B sets NOBODY | B accepts | OK | CONVERSATION |
| B sets NOBODY | A withdraws | OK | UNAVAILABLE |

The current Block use case locks the actor before the target, which can deadlock with step 1. In the probe this delayed a block by up to 5 seconds under continuous sends. Backend 1 must change Block to ascending order.

| Key or index | Protects or serves |
| --- | --- |
| dm_requests_outstanding_key | One waiting or declined request per pair, in either direction |
| dm_conversations pair key | One conversation per pair |
| dm_participants composite key and check | No third participant. Follows the membership rule in the [data model](../../../database/domain.md) |
| dm_messages (conversation, position) | History, resume and last message. Its sender must be a participant |
| dm_participants_inbox_idx | Conversation list and unread count |
| dm_requests_received_idx, dm_requests_sent_idx | Request lists |
| dm_contact_pauses primary key | One pause per direction |
| dm_budget_events_window_idx | The three limits |
| dm_outbox_subject_idx | Cancelling the waiting notices of a request or conversation |
| dm_reports_open_key | One open report per reporter and reported member |

Request text stays out of dm_messages until acceptance, so no conversation query can return it early.

### Notices

The outbox holds a recipient, a kind and an internal subject, never text or a sender. Delivery rechecks access and emits a neutral notice.

A waiting event is cancelled for good, by setting cancelled_at, in three cases.

- Contact closes. A block, a removed authorization, lost eligibility or a suspension cancels every waiting event of the pair, in the same transaction.
- A request is accepted, declined or withdrawn. Its REQUEST_RECEIVED event is cancelled.
- A delivery attempt finds that access or state no longer allows it. This covers an owner that did not call accessChanged.

Nothing clears cancelled_at. New consent may reopen the same conversation ID, but only events written after it can notify. An attempt repeats until acknowledged, and the acknowledgement requires that the event was not cancelled. A notice handed over before the block cannot be recalled. It carries no name or text.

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
| Owners of authorization, eligibility and account status | Call accessChanged in the transaction that commits the change |
| BE4 | A messaging step inside the setMemberBlocked transaction. A list of blocked members does not exist yet and [S25](../../../design/atlas/inventory.md#s25) needs it |
| Safety operation | Grants, reviewers, reason list and retention |

## Future slices

Names are suggestions. The coordinator assigns IDs. Backend and web share only the reviewed SDL and examples.json.

| Slice | Owns | Done when |
| --- | --- | --- |
| Backend 1 · Contact and requests | Eligibility port that denies by default, preference, contact, pauses, limits, request commands, accessChanged and block step | Races, symmetric pauses and refusal secrecy pass on PostgreSQL |
| Backend 2 · Conversations | Send, history, read position, summary, revision | A, B, C, paging, replay, revocation and block pass through GraphQL |
| Backend 3 · Reports and notices | Evidence, grants, read record, outbox delivery | SOCIAL-06 reviewer and SOCIAL-07 duplicate cases pass. Review access waits for its owner |
| Web 1 · Message client | Generated types, polling, identity fencing, fixtures | Account switch, revocation and late responses leave no text behind |
| Web 2 · Inbox and requests | I04 to I06, I11, I12, I15 to I23, S22 | Both languages and themes, keyboard and narrow screens |
| Web 3 · Conversation and safety | I07 to I10, I14, report and block from a conversation | Retry, resume, block and report pass with two browsers |

Do not enable messaging before reports work and someone can review them.

## Open decisions

| Decision | Recommendation | Until decided |
| --- | --- | --- |
| How a member counts as adult, D03 | Decide with login and legal review | Everyone is denied |
| Who authorizes contact for ages 13 to 17, D04 and D05 | One explicit record per contact, after a safety review | No contact |
| Limits and length of the pause, D23 | Choose values before the first beta. Include what reopens a pair in which both sides are paused | Service does not open. A pause does not end by itself |
| Direct first texts count as new contacts | Approve, so mutual follows cannot be used for mass messages | As modeled |
| Preference change and waiting requests | Keep them answerable. Hiding them is possible, but the sender must not notice | As modeled |
| Writing after declining also ends the writer's own pause | Confirm with D23. It follows from the existing decline rule | As modeled |
| Report only texts that were shown | Approve with the safety review | As modeled |
| Mutual follows skip the request, S22 | Keep for adults. Under NOBODY this proposal still refuses, which S22 does not say | As modeled |
| Crossed requests | Require an explicit accept | As modeled |
| First text of 300 and message of 1,000 characters | Approve both | Proposed values |
| Blocked member's access to old messages | Hide, as SOCIAL-06 asks | Hidden |
| History after suspension, deletion or removed authorization, D17 and D18 | Decide with retention | Hidden from both. The schema.sql cascades are placeholders |
| Retention of messages, withdrawn text, pauses, receipts and evidence | Legal and product review | No automatic deletion is promised |
| Review owner, reasons, deadlines and appeals, D13 and D39 | Define before opening | No reader |
| Read receipts, mute and delete for me | Leave for a later version | Absent |

## Evidence

Run from the repository root with Node 24.

```sh
node --test docs/harness/proposals/dm-v1/contract.test.mjs
```

The tests exercise the in-memory model, one serial command at a time. They show that the rules are consistent, not that a service enforces them.

### R4 · Status revisions

**Finding.** The SQL status probe moved the revision of a counterpart whenever either side's view changed. If B had declined A's request, suspending or reactivating A also moved B's revision, which hinted at a change B could not see. The model was correct.

**Change.** The probe judges each counterpart by its own view. The member's own revision moves when the status really changes. No rule, SDL, table or model changed.

**Regression.** Eight cases in examples.json suspend and then reactivate each party, for a waiting, declined, withdrawn and accepted request. Both suites run them. The database suite also checks both views, a repeated status, and one suspension with a counterpart that declined beside one whose request waits.

**Results.** On Windows with Node 24.13 and PostgreSQL 17.12, the LF and CRLF exports each passed 50 of 50 contract tests and 13 of 13 database tests. With the status probe of 2bc8d31 put back, only the new database test failed. The limits listed under R3 and R2 still apply.

**Rollback.** Revert the R4 commits to return to R3.

### R3 · Review findings

| Finding | Change | Counterexamples |
| --- | --- | --- |
| P1 · The SQL block moved no revision | The database transactions compare each view before and after a block, authorization or status change | Nine sequences in examples.json, run by both suites, with the sender or recipient blocking, before and after a refusal, and with no conversation |
| P2 · The SQL list marked a revoked request | Access, page, mark and result share one statement | Revocation, a block by either side and suspension, each before and after the list, with a page of one. An uncommitted revocation |
| P2 · An accepted replay made a later text reportable | Only queries record shown_at | The model state is identical after the replay. The first acceptance and markConversationRead record nothing either |
| P3 · Undocumented route after declining a reverse request | [Third path](#pause-after-a-withdrawal) described. The model did not change | Two more ordered sequences |

The first two were defects of the database tests, not of the model. The third changed the model. All earlier cases remain.

**Results.** On Windows with Node 24.13 and PostgreSQL 17.12, the LF and CRLF exports each passed 49 of 49 contract tests and 12 of 12 database tests. Four altered SQL transactions and one altered model, which bring back the reviewed defects or move a revision without cause, were all detected.

**Not verified in R3.** Selecting or omitting the text field needs a real resolver, because the model always returns every field. The SQL covers marking for requests, not for messages. Writing after declining has no SQL counterpart. The limits listed under R2 still apply.

**Rollback.** Revert the R3 commit to return to R2.

### R2 · Review findings

| Finding | Rule | Tests |
| --- | --- | --- |
| P1 · An opposite withdrawal resets the pause | [One pause per direction](#pause-after-a-withdrawal) | Ordered sequences in examples.json, plus time, follows and authorization. Both orders in PostgreSQL |
| P1 · Revocation without a new revision | [accessChanged](#revision-and-revoked-access) in the owner's transaction | A client that already fetched lists and text, for four kinds of revocation. 3,000 pseudorandom steps check that a revision changes exactly when that member's view does |
| P2 · Repeated operations | [Current access, current projection](#repeated-operations) | Lost acknowledgements across accept, decline, withdraw, block and revocation. The two exemptions are read from the SDL |
| P2 · Direct first texts | [Three budgets](#limits) | Fan-out by minute and by window, acceptance, answers, repeats, lookups and refused attempts |
| P2 · Reporting an unseen text | [shown_at](#reports) | Known but unseen, seen then withdrawn, mixed foreign IDs, and the same for messages before a block |
| P2 · A notice revived by new consent | [cancelled_at](#notices) | Delayed worker across block, unblock and new consent, with repeated attempts and a late acknowledgement |
| P3 · Preference and waiting requests | [Preference change](#states) | Four ordered pairs, both stricter preferences, no difference for the sender |

All earlier cases remain. Four of them now read a text before reporting it, or before an access row that expects a report. One repeats a request after a block and now expects the UNAVAILABLE error instead of a successful UNAVAILABLE route.

The new tests were also run against the model of e2a3b95. Each P1 and P2 finding fails at least one of them there. P3 states and tests behavior that the model already had. Six altered models and four altered SQL transactions, each breaking one rule, were all detected.

**PostgreSQL.** database.test.mjs applies the current migrations and schema.sql to a new database, runs its cases and drops only that database. Its probe functions are a test reading of the transactions above, not service code. It is skipped without DM_DATABASE_URL and refuses a server on another machine.

```sh
DM_DATABASE_URL=postgres://postgres@127.0.0.1:55516/postgres DM_PSQL=/path/to/psql \
  node --test docs/harness/proposals/dm-v1/database.test.mjs
```

At R2, on native Windows PostgreSQL 17.12 with migrations 1 to 6, 9 of 9 passed. Five cases hold one transaction open and continue only after PostgreSQL reports the second connection waiting for a lock. The last runs eight connections with sends, blocks, suspensions and revocations. Replacing the ascending order in the block with the current actor-first order made that case fail with a deadlock.

**Not verified.** There is no service, resolver, session check, notice worker, browser or device behind these results. The contact port in the database tests is a synthetic table. The storage estimate was not measured again with the budget rows and marks. Realistic volume was not tried.

**Rollback.** Revert the R3 and R2 commits. Nothing outside this folder reads it, and no migration, service or stored data depends on it.

### R1 · CRLF checkouts

**Diagnosis.** At 55810a5 the suite passed 22 of 22 with LF and 21 of 22 with CRLF. Git stores these files with LF, and a Windows checkout can convert them. The SDL helper required LF right after the opening brace, so it found no type and read an index of null. The contract itself was not affected.

**Fix.** Tests normalize each document when reading it and again before parsing it. This covers the SDL, README, examples and current schema files. The other patterns work within one line, already accepted CRLF and now receive LF too. A missing type names itself and the file searched. No rule, type, example value or model behavior changed.

**Coverage.** The document check runs with LF, CRLF and one LF file among CRLF files, whatever the checkout holds. In each case, eight altered copies must still fail, including a renamed field, an extra field, a renamed type, a removed operation, a changed current type and a changed README or example row.

To repeat it on any system, commit first and export only the files the tests read. The setting applies to one command.

```sh
paths="docs/harness/proposals/dm-v1 services/api/schema services/api/migrations"
mkdir ../dm-lf ../dm-crlf
git -c core.autocrlf=false archive HEAD $paths | tar -x -C ../dm-lf
git -c core.autocrlf=true archive HEAD $paths | tar -x -C ../dm-crlf
node --test ../dm-lf/docs/harness/proposals/dm-v1/contract.test.mjs
node --test ../dm-crlf/docs/harness/proposals/dm-v1/contract.test.mjs
```

**R2 results.** On Windows with Node 24.13, the LF and CRLF exports each passed 47 of 47 contract tests and 9 of 9 database tests.

**R1 results.** On Linux with Node 24.24, the author reproduced 21 of 22 in a CRLF clone of 55810a5. After the fix, LF and CRLF clones passed 28 of 28, check:specs and test:harness. The author did not run it on Windows.

### R1 · Disposable database probe

Before R2, the author ran the sketch on a disposable PostgreSQL 17.12 container with migrations 1 to 5 and synthetic rows, then removed it. That probe is not in the repository.

- Sixty pairs per race for crossed requests, and for accept with accept, decline, withdraw and block, ended only in the outcomes above.
- Lock mode matters, because a member must not be able to delay being blocked. Six senders without a quota ran for 3 seconds, four runs per setting. With FOR SHARE the block waited until they stopped, in all eight runs. With FOR NO KEY UPDATE and ascending order it took 17 to 26 ms. With the current Block order it took 16 ms to 5 seconds, with up to 14 deadlocks. No send committed after a block in any run.
- A third participant, a message from a third member, a second conversation and a second outstanding request were refused by constraints.
- About 199,000 messages of 100 characters took 713 bytes each with indexes, participants, receipt and event. The estimate uses 1,500. List, history, resume and summary queries used the intended indexes and ran under 1 ms on that small set. PostgreSQL still scanned the small members and social_blocks tables. Repeat with realistic volume.
- The SDL composed with the current schema files and validated in graphql-js 16, again in R2. gqlgen was not run.

No GraphQL server, browser, device, real account or provider was used.
