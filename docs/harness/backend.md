# Backend work packets

Start with [BE3](#be3--durable-training-sync). Read the [shared boundaries](contracts.md) and [report format](review.md#executor-report). Publish the proposed operations early for WEB3-INT. Keep changes under `services/api/` unless a shared file is coordinated.

## BE1 · Go service and first contract

**Accepted** · [PR #2 retest](reviews/be1-retest.md#acceptance) · [Backend](../architecture/backend.md) · [Database](../database/domain.md) · [ADR 0001](../adr/0001-service.md) · [ADR 0002](../adr/0002-storage.md)

- Inspect available Go tooling and the repository first. Pin the chosen module and generator versions. If Go is unavailable, return the proposed SDL, required toolchain and unexecuted checks. Never claim a successful build from source inspection.
- Create an independently runnable Go module, liveness and readiness endpoints, graceful shutdown, one minimal member migration and a protected GraphQL `me` path. Keep the current Node start commands intact. Use an isolated disposable PostgreSQL 17 database. Do not connect to an unknown local database for migrations.
- Publish SDL, exact example responses, errors and clean generation instructions to the web team. Use an injected test principal in tests only. Keep the real request path closed until authentication exists. No development header or default logged-in member.
- Prove clean and repeated migration behavior, readiness failure on schema mismatch or DB outage, anonymous denial, a permitted test viewer and absence of private fields. Show Next, Nest and Go can coexist without changing the starter or its data.
- Return exact startup, test, generation and rollback commands. Run `go test ./...`, `go vet ./...` and race tests where supported from the new module. Map evidence to API-01, API-02 and the applicable database parts of API-08. Client generation and provider outage checks remain pending until consumers exist.

## BE2 · Identity and relationships

**Accepted** · [PR #10](https://github.com/RenzoGT/cubecore/pull/10) · [8aa9900 review](reviews/be2.md) · [Identity contract](../../services/api/docs/identity-contract.md) revision `be2-identity-1`. BE3 owns remote training synchronization.

After BE1, implement [AUTH-01 through AUTH-08](../../specs/authentication/README.md) and [PROFILE-01 through PROFILE-06](../../specs/profiles/README.md) in separately reviewable slices. Use fake credential and mail adapters for deterministic tests. Enforce the verified member boundary, challenge expiry and one-use redemption, session rotation, logout, recovery, explicit linking and offline grant expiry. Exercise concurrent handle creation, follow approval by the correct member, removal and nested reads. Supply renewal and account-switch fixtures to the web team.

Mark AUTH-09 pending until the isolated provider trial is authorized and measured. [ADR 0004](../adr/0004-identity.md) describes the candidate and unresolved policies. Record test defaults as provisional.

## BE3 · Durable training sync

**Accepted** · [PR #17](https://github.com/RenzoGT/cubecore/pull/17) · [3c11b8e retest](reviews/be3-web3-int.md#be3-retest-at-3c11b8e) · [Training contract](../../services/api/docs/training-contract.md) revision `be3-training-2`.

Use [training-v1](training-v1/README.md) and its [shared operations and outcomes](training-v1/examples.json) as the minimum interoperability test for the Go implementation.

Publish the [training contract](../architecture/timer.md#local-records-and-sync-protocol) early enough for WEB3-INT. Persist owner-scoped sessions, attempt revisions, operation receipts, deletions and paginated changes. Exercise [TIMER-03 through TIMER-07](../../specs/timer/README.md), API-05 and authorization limits in API-07. Include an interrupted batch, reordered requests, two devices, replay with changed input and cursor recovery. Use real PostgreSQL transactions in integration tests. Return the fixture and count query for G1.

## BE4 · Private media and posts

**Review.** [Draft PR #28](https://github.com/RenzoGT/cubecore/pull/28) · [04c5a74 review](reviews/be4.md) · [Execution prompt](prompts/be4.md) · [Parallel handoff](be4-web-motion.md). Contract `be4-posts-1` is released for WEB4. Fix BE4-R1 (bounded media retries, API-06) on feat/social-posts-media without changing the SDL.

Review [posts-v1](posts-v1/README.md) and the [video test plan](../infrastructure/video-beta.md). Publish a buildable SDL revision and vectors before web transport integration. After G1, issue bounded upload tickets and validate ownership, processing state and audience at publication. Attach immutable training snapshots only with consent. Support Following, reactions, one reply level and saves. Test [SOCIAL-01 through SOCIAL-05](../../specs/social/README.md), API-03, API-04, API-06 and API-07. Exercise a revoked follower against a nested post, saved link, fresh ticket and old signed URL. Measure processing with synthetic video before recommending hosting. Keep messaging and moderation scheduled in the [MVP plan](roadmap.md).

## BE5 · Reviewed lesson and WCA

Serve one reviewed Sune revision with explicit orientation, locale and withdrawal. Test [LEARN-01 and LEARN-06](../../specs/learning/README.md). Implement the [WCA boundary](../architecture/wca.md) with sanitized fixtures first. Cover [WCA-01 through WCA-07](../../specs/wca/README.md) and the outage path of API-08. Distinguish fixture coverage from real consent, account linking, full import, current calendar and ranking scope. Report those separately to the coordinator.
