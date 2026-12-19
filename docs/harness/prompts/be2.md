# BE2 · Identity, sessions and relationships

[Board](../README.md) · [Shared contract](../training-v1/README.md) · [Examples](../training-v1/examples.json)

Copy the complete block into a separate chat. Both packets start from the same approved planning revision.

```text
You own CubeCore BE2. Implement the scoped work below. Respond to Renzo in Brazilian Portuguese. Write code, repository documents and commits in English. Work independently of the other executor.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Branch: feat/identity-sessions
Planning source: origin/main including the training-v1 handoff
Contract: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/training-v1/README.md
Your packet: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/prompts/be2.md

Use a dedicated clean checkout. Fetch origin, inspect git status --short --branch and record git rev-parse origin/main. Verify docs/harness/training-v1/examples.json and your packet exist. Start the named branch from that main revision. If the remote task branch already exists, inspect its base and resume it without resetting or losing work. Never switch another executor's checkout or depend on their unmerged branch.

Read AGENTS.md, docs/harness/{README,contracts,review,backend}.md, docs/harness/training-v1/{README.md,examples.json,enrollment.json} and the linked specs. Run node --test docs/harness/training-v1/contract.test.mjs from the root. Test the shared enrollment cases in your own implementation. Treat the vectors as immutable shared examples. Report any contract mismatch to the coordinator and continue independent work. Leave the shared harness, status board, Nest/Prisma starter, root scripts, infrastructure and the other lane untouched.

Own services/api/ only, including Go module files, migrations, SDL, generated bindings, tests and runbooks. Preserve the accepted BE1 viewer shape, anonymous denial, schema-scoped migration and readiness checks. Read services/api/docs/graphql-contract.md, docs/harness/reviews/be1-retest.md, specs/{authentication,profiles}/README.md and docs/architecture/backend.md. WEB3 is building local training from fixtures. Do not wait for it or implement training storage or sync.

1. Document the same-origin HTTP and GraphQL contract in services/api/docs/ with version, sanitized examples, error mapping, cookie and CSRF behavior, expiry, renewal, logout, installation enrollment and offline verification vectors. Publish this in an early commit and continue. No new live provider, billing or real credentials. Use deterministic adapters in tests only, with production defaults closed.
2. Implement AUTH-01 through AUTH-08. Cover verified signup, normalized handle races and atomic account creation. Test password plus single-use bound email challenge, expiry at 300 seconds, resend and durable throttling, concurrent redemption, Google subject linking without email auto-merge, neutral recovery, revocation and suspension. Use the spec's session limits, cookie controls, replay detection, rotation and family invalidation. Keep diagnostics free of secrets and private data.
3. Issue signed offline training grants after explicit authenticated enrollment only. Use the training-v1 subject, installation proof, audience, scope and expiry rules. Reject grants as API credentials. Provide test-only verification vectors for valid, expired, wrong-device and wrong-audience cases with no production private keys. WEB3 consumes the logical boundary independently.
4. Implement PROFILE-01 through PROFILE-06 for the available service. Check direct and nested access, follow approval, removal and separate statistics visibility. Use authorization tests for future content surfaces and explicitly identify anything awaiting BE4. No publishing, media delivery, WCA login, live mail or production bypasses.
5. From services/api run go mod verify, go generate ./..., go test -count=1 ./..., go vet ./... and go test -race ./... where supported. Use CUBECORE_API_REQUIRE_DB_TESTS=1 and CUBECORE_API_TEST_DATABASE_URL on a fresh disposable PostgreSQL 17 only. Check Compose configuration, generated-file parity, rollback and reapply, ownership, readiness and existing API tests. Report unavailable tools and untested provider behavior. Never migrate a shared database.

Commit focused changes and inspect the staged stat and whitespace. Push only feat/identity-sessions to origin. Return task ID, base and head SHAs, changed paths, contract revision, per-case observed results, commands and exit codes, limitations and rollback. Distinguish simulated paths from live behavior. The coordinator owns PR creation, shared status, review and merge. Stop before merge, deployment or the next packet. Never force-push or commit secrets.
```
