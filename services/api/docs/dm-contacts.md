# Private contact and requests, internal slice

[Reviewed proposal](https://github.com/RenzoGT/cubecore/blob/34c4b0192cdecded4b95c61cdb8c7e6af59a976c/docs/harness/proposals/dm-v1/README.md) · [Retest](https://github.com/RenzoGT/cubecore/blob/1b03981/docs/harness/reviews/herdr-16-retest-r4.md) · [Evidence](dm-contacts-evidence.md)

Backend 1 of dm-v1. The proposal is a design reference, not product approval. **Messaging is closed.** No GraphQL field, route, notice or web change exists. `cmd/api` builds the service without a policy and without limits, so every command answers `RETRY_LATER`. Only the step inside `setMemberBlocked` runs.

## What exists

| Part | Behavior |
| --- | --- |
| `dm.Eligibility` | Port to an undecided policy. Nil, an error or a missing answer denies. It answers per pair and holds no age, consent or retention rule. The only adapter is a synthetic fixture in `_test.go` |
| `dm.Limits` | Contacts per window, sends and checks per minute. No defaults. One missing value closes every command |
| `Contact`, `Start`, `Accept`, `Decline`, `Withdraw` | Routes, states, pauses and error codes of the proposal. Receipts in `social_receipts` keep a digest and an ID, never text |
| `RequestPolicy`, `SetRequestPolicy` | Preference for new contact. A waiting request stays answerable |
| `BlockStep` | Runs in the block transaction. Ends the conversation, withdraws the actor's request and declines the target's |
| `PairChanged`, `MemberChanged` | The accessChanged step for future owners of authorization, eligibility and account status. They pass their own transaction and change |

A mailbox revision moves only for a member whose own view changed. A refusal, or a suspension behind a refusal, moves nothing on the side that cannot see it.

## Locks

1. Members in ascending ID, with `FOR NO KEY UPDATE`. The proposal wrote `FOR UPDATE`. The weaker lock excludes the same writers, and it does not block the foreign key check of a concurrent follow, which would deadlock.
2. The session, then the receipt, access and limits.
3. Mailboxes in ascending ID.

`setMemberBlocked` now locks both members in this order. It locked the actor first before. `MemberChanged` locks one member and then the mailboxes of its counterparts. Without those, two members reactivated at the same time could regain a list with no new revision.

## Storage and grants

Migration 00008 adds seven `dm_` tables. Foreign keys to `members` do not cascade. The proposal calls its cascades placeholders, so deleting a member with private contact fails until deletion has a rule. Expired budget rows are removed when the same member spends again. Nothing else expires.

Before running this binary against a restricted role, apply [dm-contact-grants.sql](dm-contact-grants.sql) after the migration and the [Learn grants](learn-catalog-grants.sql). Without it `setMemberBlocked` fails closed. The API role cannot read, change or delete a message.

## Order with Learn progress

Learn progress ([#99](https://github.com/RenzoGT/cubecore/pull/99)) owns 00007 and is in `main` since `36808d8`, merged into this branch. **A persistent database must reach version 7 before it gets 00008**, because Goose refuses a lower version afterwards. A build of this branch applies both in order.

The two slices share members, sessions and the API role, and nothing else. Learn keeps its receipts in `learn_receipts`, so the same operation UUID is separate in each. Its writes only check a key on `members`, which the pair lock does not block.

## Rollback

1. Stop the API, because readiness needs the exact schema version.
2. Run `go run ./cmd/migrate down` once, as the schema owner. It drops the seven tables and the `dm-` receipts. Members, blocks, learning progress and other receipts stay. A second Down removes learning progress, see [its rollback](learn-progress.md#receipt-retention-and-rollback).
3. Deploy the previous revision, or revert the commit of this slice.

While messaging is closed the tables are empty and nothing is lost. Later, export them first.

## Left to later slices

- Lists, `shown_at`, sending, history, read position and summary. Requests carry no proof that a text was shown, so reports need that column before messaging opens.
- The outbox and cancelled notices. The access step has no notice to cancel yet.
- Reports, grants for reviewers and any GraphQL contract.
- A caller for `PairChanged` and `MemberChanged`. No current code changes a member's status or eligibility.

## Open decisions

The [proposal list](https://github.com/RenzoGT/cubecore/blob/34c4b0192cdecded4b95c61cdb8c7e6af59a976c/docs/harness/proposals/dm-v1/README.md#open-decisions) stays open. These block opening messaging: the eligibility signal, contact for protected members, the three limits, the length of a pause, retention, member deletion and who reviews reports.
