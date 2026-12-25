# BE-DM-CONTACT · Contact and request evidence

Base `4f7badc5f7899cabd579d061497d0e0866c7539a` · branch `feat/dm-contacts` · [Contract, rollback and open decisions](dm-contacts.md)

Windows amd64, Go 1.27.5, Node 24.13.0, pnpm 9.11.0. PostgreSQL 17.12 on `127.0.0.1:55519`, in a new disposable cluster with relaxed durability. Members, texts, sessions and eligibility are synthetic. The service tests connect as a role that has only the two documented grant files.

SOCIAL-06 and SOCIAL-07 stay open. This slice covers their contact and block rules in the service and in PostgreSQL, without a session cookie, GraphQL, a client or a device.

## What the tests exercise

| Area | Exercise | Observed |
| --- | --- | --- |
| Closed by default | No policy, each missing limit, protected and unresolved members, mutual follows | No policy gives `UNAVAILABLE` for every member. A missing limit gives `RETRY_LATER` for every command. Nothing is written |
| Inactive | Six proposed operations through GraphQL, as query and mutation. `setMemberBlocked` with the production wiring | None is served. The block still ends stored contact in its transaction |
| Reviewed vectors | Access rows, 13 pause sequences, 9 block rows and 8 status rows from the proposal, with A before B and B before A by ID | All match. The R4 mixed case moves `[1, 0, 1, 1]` for the member and the declined, waiting and accepted counterparts |
| Revisions | 400 pseudorandom steps over three members | Each revision moves by one when that member's own view changes, and otherwise stays |
| Privacy | The sender's answers with and without a refusal, foreign and missing IDs, wrong side, revoked session, suspension | Identical answers and revisions for the sender. Foreign and missing IDs match |
| Repeats and limits | Lost acknowledgements after acceptance, withdrawal, refusal and block, eight copies at once, all three budgets | One request, one receipt, no extra write or charge. A refused start commits one check |
| Races | The 16 reviewed races in both ID orders, mutual blocks, suspension against acceptance, two devices, two members returning together | Each second transaction was seen waiting for a lock before the first committed. Outcomes follow commit order |
| Contention | Requests, answers, blocks, follows, preferences and suspensions on three members | 15 of 15 runs without a deadlock, a stale open conversation or a position gap |
| Storage | Nine refused writes and six denied statements for the API role | Expected SQLSTATE each time. Deleting a member with contact fails |
| Migration | Clean, repeated, down and up. Down with stored contact | Members, blocks and other receipts stay. `dm_` tables and receipts go |

## Review correction R1

The [review at `971a896`](https://github.com/RenzoGT/cubecore/blob/971a896/docs/harness/reviews/herdr-19-review.md) held `2ab144c` for one P2. A new start read the pair and asked the policy before it checked its budget.

- **Correction:** a new start checks the check budget first. It then locks the follows and reads the pair and the policy once, instead of twice. A repeat is still recognized by its receipt before any budget. Accept, decline and withdraw have no budget and read the pair before they act, as before.
- **Regression:** `TestRepeatsAndLimits/Spent_checks_answer_before_the_policy` uses a policy fixture that counts questions and always fails. On `2ab144c` a start without checks answered `RETRY_LATER` instead of `RATE_LIMITED`. It now answers `RATE_LIMITED` for a waiting, a new and an ineligible contact, in both routes, with no question, no request and no charge.
- **Kept:** in the same state a repeat returns its first result without a charge, a reused ID gives `IDEMPOTENCY_CONFLICT`, and a repeat after a block gives `UNAVAILABLE`. With checks left, a failing policy still closes contact and stores nothing.

After the correction these ran one after another and exited 0: `go vet ./...`, `go test -p=1 -parallel=1` on dm, database, social, relationships and app (50 passed, the opt-in local server test skipped), and `go test -race -p=1` on dm, social, relationships and the block and social tests of app. PostgreSQL logged no deadlock. `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` also exited 0. The other packages, the altered-code runs and `go generate` were not repeated.

## Altered code

Each change was compiled through a Go overlay, outside the tree. Every one was detected.

| Change | Detected by |
| --- | --- |
| A status change judges a counterpart by either side, the R3 defect | Status vectors and history |
| A refusal moves the sender's revision | Privacy and history |
| A block ignores the other side's view | Block vectors, eligibility and history |
| No mailbox lock on a status change | Two members returning together |
| Session result ignored | Revoked session |
| Block locks the actor first, as before this slice | Contention, 22 deadlocks |
| Pair lock `FOR UPDATE`, as the proposal wrote | Contention, deadlocks with follows |

A final repeat of the last two was stopped after 60 seconds, still in deadlock retries. Their results come from the earlier complete runs.

## Integration R2 with Learn progress

`main` at `36808d8c4158afe72cf129f1ea7ce53c0189a530` was merged into `4f0340b` with a regular merge. A new PostgreSQL 17.12 cluster on 55519 was used. Commands ran one at a time.

- **Conflicts:** `internal/app/app.go` and `internal/platform/database/database_test.go`, as expected. Both sides stay. Two counts needed the same change without a conflict: eight applied migrations and eight Down steps.
- **Change to a Learn test:** `TestLearnProgressLimitsAndRollback` rolled back one migration and expected 00007. It now rolls back 00008 first, checks that learning data did not change, and then continues as before.
- **New test:** `TestLearnProgressAndPrivateContactStayApart` runs both slices in one database with only the documented grants. A first learning write finishes while the pair lock is held. One operation UUID gives a learning receipt and a block receipt. The block and the rollback of 00008 leave learning data as it was.
- **Generation:** `go generate .` exits 0. GraphQL has the same content as `main`. Only `internal/dm/store/models.go` changed, with the Learn models.

| Step with `cmd/migrate` | Observed |
| --- | --- |
| Up with a build without 00008, Learn grants, one learning and one block receipt | Version 7 |
| Up with this build, contact grants, one `dm-start` receipt | Version 8, seven `dm_` tables. The API role cannot read messages. The publisher cannot read requests |
| Down, then Up | Version 7, then 8. The member and the learning and block receipts stay. `dm-start` goes |
| Down twice, then Up | Version 6 with the two catalog tables and the member, then 8 |

Earlier, applying 00008 without 00007 made Goose refuse the later 00007: `detected 1 missing (out-of-order) migration lower than database version (8): version 7`.

| Check on the merged code | Result |
| --- | --- |
| `go vet ./...`, `go build ./...` | Exit 0 |
| `go test -p=1 -parallel=1` on every package | Exit 0. `internal/app` passed 54 and skipped the opt-in local server test. `database` failed once on the Down count above and passed after the correction |
| `go test -race -p=1` on dm, social, relationships and learn, and on the contact, social and Learn tests of app | Exit 0. PostgreSQL logged no deadlock |
| `node --test --test-concurrency=1 docs/harness/proposals/learn-v1/*.test.mjs`, native psql 17.12 and GraphQL 16.11.0 | 74 of 74 passed, no skips |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` | Exit 0 |

The altered-code runs above were not repeated on the merged code. The web tests from `main` were not run, because this branch does not change the web.

## Commands before R1

| Command | Result |
| --- | --- |
| `go test` on every package, database required, in parallel parts | Exit 0 after the fixture note below. `internal/app` passed 50, with the opt-in local server test skipped |
| `go test -race` on dm, social and relationships, and on the block, social and profile tests of app | Exit 0 |
| `go vet ./...` | Exit 0 |
| `go generate .` | Exit 0. No content change in GraphQL. sqlc adds the new tables to each `store/models.go`, as it does for every migration |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` | Exit 0 |

## Failures during the work

- `TestPublishedVectors` failed because the Windows checkout wrote `offline-grant-vectors.json` with CRLF. It passed with the LF bytes stored in Git. The file is unchanged in this branch.
- The first contention test failed once in four runs because permanent pauses left no request to accept. The test now chooses possible actions and clears synthetic pauses.
- The new cluster started once on the default port 5432, before its configuration was written. It was stopped and restarted on 55519. No test used 5432.

## Not verified

Linux, sustained volume, query plans at scale, a real policy adapter, real owners of status changes and any client. Two members who request to follow each other at the same moment appear able to deadlock in the existing follow code. That was read, not reproduced, and is outside this slice.
