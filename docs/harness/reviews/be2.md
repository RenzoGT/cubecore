# BE2 review · Accepted

[PR #10](https://github.com/RenzoGT/cubecore/pull/10) · [Packet](../prompts/be2.md) · [Identity contract](../../../services/api/docs/identity-contract.md) · [Offline grant runbook](../../../services/api/docs/offline-grants.md) · [training-v1](../training-v1/README.md)

## Acceptance

Accepted [8aa9900](https://github.com/RenzoGT/cubecore/commit/8aa99002b38ea7fb77ae2ac2737829a1c017171c) on `feat/identity-sessions`, based on `b9ef67a`. The [merge 87c554d](https://github.com/RenzoGT/cubecore/commit/87c554d11a1f0359ec278c164bd93e47b3c6310d) has the same tree as the coordinator's local merge of the reviewed head. The [PR check](https://github.com/RenzoGT/cubecore/actions/runs/50446653378) and the [main workflow](https://github.com/RenzoGT/cubecore/actions/runs/50447245488) passed. Contract revision `be2-identity-1` is published. The `be1-viewer-1` SDL is unchanged. Only `services/api/` changed.

The coordinator used a clean worktree on Linux with Go 1.27.5, Node 24.24.0 and a disposable PostgreSQL 17.12 in tmpfs on a free loopback port. No shared database, deployment, live provider or real credential was used.

| Command | Result |
| --- | --- |
| `node --test docs/harness/training-v1/contract.test.mjs` | 4/4 |
| `go mod verify` | All modules verified |
| `go generate ./...` then `git diff --exit-code` | Clean |
| `go vet ./...` | Exit 0 |
| `CUBECORE_API_REQUIRE_DB_TESTS=1 go test -count=1 -v ./...` | 125 tests and subtests passed, 0 skipped |
| `go test -race -count=1 ./...` | Exit 0 |
| `docker compose -f services/api/compose.yaml config --quiet` | Exit 0 |
| Combined tree: main with BE2 and WEB3 merged locally, `go test -count=1 ./...` | Exit 0 |

## Independent checks

| Area | Observed |
| --- | --- |
| Migrations | On a fresh database `/readyz` returned 503 `missing`, 200 after Up, 503 `behind` after each Down, and 200 after reapplying |
| Schema isolation | With a foreign `public.members` row and no CubeCore history, Up refused the schema. A role-owned schema beside it received all 13 tables, survived Down twice and reapplication, and the foreign row stayed intact |
| Closed production | The production binary with an origin and secret answered `login/start` 200 with a `__Host-` login cookie and reduced `//evil.example/x` to `/`. `login/exchange` returned 503 `UNAVAILABLE`, `offline/keys` returned an empty set and nonce without a session returned 401. Fake provider, mailbox and test keys are referenced only from `_test.go` files |
| CSRF | A missing header, a foreign origin and a form post returned 403 `CSRF`. A cookie-bearing GraphQL request from a foreign origin returned 403 |
| Grant is not a credential | The published grant as `Authorization: Bearer` left `me` `UNAUTHENTICATED`. As the access cookie it returned HTTP 401 |
| Grant vectors | An independent Node WebCrypto verifier matched all 12 published vectors and both RFC 7638 installation thumbprints |

## Acceptance cases

All results below use the deterministic credential provider, mailbox and clock against real PostgreSQL through HTTP.

| ID | Result |
| --- | --- |
| AUTH-01 | Pass (simulated provider). No member before the code. One member and identity. Repeated callbacks rejected |
| AUTH-02 | Pass (simulated). Provider tokens never authenticate. A copied challenge or a proof from another browser is rejected |
| AUTH-03 | Pass (simulated). Accepted at 299 s, rejected at 300 s. Wrong purpose, stale resend, expired transaction, five durable failures, mail outage and six parallel valid submissions yield at most one session |
| AUTH-04 | Pass (simulated). No merge by email. Linking needs a primary sign-in within 5 minutes. Google cannot promote a pending password transaction |
| AUTH-05 | Pass (simulated). Identical 202 recovery responses. Credential change, deletion and suspension stop renewal. Provider outage fails closed. Real provider reset untested |
| AUTH-06 | Pass. CSRF, forged redirects and logs verified. Browser-level Safari `Secure` cookies on localhost untested |
| AUTH-07 | Pass. One of two racing renewals succeeds and the family is revoked. Replay revokes. Logout invalidates other tabs |
| AUTH-08 | Pass for the server boundary. Enrollment needs an active session, nonce and installation proof. No endpoint accepts the grant. Client lock behavior is WEB3's, and the live journey is G1's |
| PROFILE-01 to 03 | Pass |
| PROFILE-04 to 06 | Partial pass. Direct and nested reads, counts and `relationships.Access` enforce follow approval, removal and visibility. Posts, media, feed, search and saved links await BE4, and statistics data awaits BE3 |
| AUTH-09 | Not run. Requires an authorized isolated provider trial |

## Notes for integration

1. `offline_installations.id` is global. A second member enrolling the same installation ID receives `409 INSTALLATION_KEY_MISMATCH`. The web adapter must create one canonical UUID installation per member on each device.
2. Grant times are seconds and `exp` is already capped by the refresh family. The web adapter converts to milliseconds and checks `v`, `iss`, `typ` and `alg` before reporting a valid signature.
3. Per-address throttles use the TCP peer. Behind the Next proxy they are coarse until a trusted proxy header is configured. Family, send and exchange limits remain provisional.
4. Two tabs renewing with the same refresh secret revoke the family, as specified. The client needs one renewal leader across tabs.

## Rollback

Revert PR #10 through a new PR. On a database that matters, back up first, then run `go run ./cmd/migrate down` twice to remove 00003 and 00002. This discards sessions, challenges, identity links, follows and installations. Grants already on devices keep working locally until expiry and nothing on the server accepts them.
