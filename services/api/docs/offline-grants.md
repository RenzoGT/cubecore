# Offline training grants · runbook

**BE2 · revision `be2-identity-1`** · [Contract](identity-contract.md#offline-training-enrollment) · [training-v1](../../../docs/harness/training-v1/README.md) · [Test vectors](offline-grant-vectors.json)

A grant lets one enrolled installation keep training locally for at most seven days, capped by the session family's 30-day absolute expiry. It is a local convenience boundary, never a network credential. No route reads it. The device clock can be tampered with, so expiry on the device protects nothing on the server.

## Format

Compact JWS, `ES256` (ECDSA P-256 with SHA-256, 64-byte `r||s` signature, the encoding WebCrypto produces and verifies natively). Header `{"alg":"ES256","kid":"<key ID>","typ":"cubecore-offline+jwt"}`. Claims are listed in the [contract](identity-contract.md#offline-training-enrollment). Signatures are deterministic (RFC 6979), so the same claims and key always yield the same grant.

`internal/identity/offlinegrant` is the Go reference for issuing and verifying. `Verify` applies the device checks in a fixed order and returns `LOCAL_ONLY` or `LOCKED` with a reason, and `apiAuthorized: false` in every case.

## Keys

The signing key is separate from session secrets and from `CUBECORE_API_AUTH_SECRET`. Without `CUBECORE_API_GRANT_SIGNING_KEY` the service starts normally and enrollment answers `UNAVAILABLE`.

Generate a key outside the repository and outside PostgreSQL:

```sh
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -outform DER | base64 -w0   # private PKCS#8
```

Set `CUBECORE_API_GRANT_SIGNING_KEY=<kid>:<that base64>`, for example `kid` `2027-01`. Store it in the deployment's secret manager. Never commit it, log it or reuse it across environments.

`GET /auth/offline/keys` publishes the public allowlist as a JWK set: the current key first, then any previous keys. Devices cache the set while online and verify only with listed key IDs.

### Rotation

1. Generate the new key. Export the current public key as SPKI: `openssl pkey -in current.der -inform DER -pubout -outform DER | base64 -w0`.
2. Deploy with the new signing key and `CUBECORE_API_GRANT_VERIFY_KEYS=<old kid>:<old SPKI base64>`. New grants use the new key; devices that refresh the key set accept both.
3. After seven days plus the longest expected offline period, remove the old key from `CUBECORE_API_GRANT_VERIFY_KEYS`. Grants signed with it lock on devices that refresh the set; they would have expired anyway.

For a suspected key compromise, skip step 2: deploy a new key with no previous keys. Every outstanding grant locks on the next key refresh, and members re-enroll online. Devices that stay offline keep trusting the old key until their grant expires; that window is at most seven days and cannot be shortened remotely.

## Enrollment and renewal

Only an active online session can enroll or renew, through `POST /auth/offline/nonce` then `POST /auth/offline/enroll`. The installation proves possession of its non-exportable key by signing the nonce, installation ID, member ID and key thumbprint. Re-enrolling the same installation with the same key renews; with a different key it is refused (`INSTALLATION_KEY_MISMATCH`).

Server-side revocation, recorded in `offline_installations.revoked_at`, happens at logout, account switch, replay revocation, family cap, suspension at renewal and provider disable or deletion. The device observes it only on reconnect, when renewal fails, or at grant expiry.

## Test vectors

[`offline-grant-vectors.json`](offline-grant-vectors.json) contains signed grants and the local state for valid, last-valid-second, expired (exactly at `exp`), family-capped, wrong device, wrong audience, wrong member, invalid signature, unknown key, clock rollback, not-yet-valid and logged-out cases, each with the expected mode and reason.

**Test only.** The signing and device keys are derived from public seeds in `internal/testsupport/testkeys`. Anyone can recompute the private keys, so they must never be configured in a running service. No production private key exists in the repository.

```sh
cd services/api
go test ./internal/identity/offlinegrant -run TestPublishedVectors          # checks the committed file
go test ./internal/identity/offlinegrant -run TestPublishedVectors -update  # regenerates it after a reviewed change
```

The same package runs `docs/harness/training-v1/enrollment.json` with real signing and verification, as the shared contract requires. During BE2 the vector signatures were also verified with Node 22 WebCrypto (`crypto.subtle.verify` with ECDSA P-256 and SHA-256), and the RFC 7638 thumbprint was recomputed independently. That check is not part of the suite.

## Threats this does not cover

A non-exportable installation key reduces casual copying of a grant to another device. It does not defend against malicious same-origin script or a compromised browser profile, which can use the key in place. Remote logout and suspension cannot reach a device that stays offline. Reauthentication of the same member is required before any queued work uploads.
