-- name: GetActiveMember :one
-- Loads the viewer projection for an authenticated principal. Suspended or
-- missing members return no row so callers cannot tell the two apart.
SELECT id, handle, display_name, created_at
FROM members
WHERE id = $1 AND status = 'active';

-- name: CreateTransaction :exec
INSERT INTO auth_transactions (id, binding_digest, state, return_to, created_at, expires_at)
VALUES ($1, $2, 'started', $3, $4, $5);

-- name: GetTransactionForUpdate :one
-- Locks the login transaction bound to the browser cookie digest.
SELECT * FROM auth_transactions WHERE binding_digest = $1 FOR UPDATE;

-- name: SetTransactionProof :exec
UPDATE auth_transactions
SET state = $2, proof_issuer = $3, proof_subject = $4, proof_provider = $5,
    proof_email = $6, proof_auth_time = $7, proof_credential = $8, member_id = $9
WHERE id = $1;

-- name: SetTransactionState :exec
UPDATE auth_transactions SET state = $2 WHERE id = $1;

-- name: CompleteTransaction :exec
UPDATE auth_transactions SET state = 'completed', completed_at = $2 WHERE id = $1;

-- name: DeleteExpiredAuthRecords :exec
-- Housekeeping for rows that can no longer be used. Challenges cascade.
WITH proofs AS (DELETE FROM auth_proof_uses WHERE auth_proof_uses.expires_at < $1::timestamptz)
DELETE FROM auth_transactions WHERE auth_transactions.expires_at < $1::timestamptz - interval '1 day';

-- name: ReserveProofUse :one
-- Reserves a primary proof for one transaction. Returns the owning
-- transaction, which differs from $5 when the proof was already used.
WITH inserted AS (
    INSERT INTO auth_proof_uses (issuer, subject, provider, auth_time, transaction_id, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT DO NOTHING
    RETURNING transaction_id
)
SELECT transaction_id FROM inserted
UNION ALL
SELECT p.transaction_id FROM auth_proof_uses p
WHERE p.issuer = $1 AND p.subject = $2 AND p.provider = $3 AND p.auth_time = $4
LIMIT 1;

-- name: GetProofUse :one
SELECT transaction_id FROM auth_proof_uses
WHERE issuer = $1 AND subject = $2 AND provider = $3 AND auth_time = $4;

-- name: GetIdentityBySubject :one
SELECT i.id, i.member_id, i.provider, i.email_normalized, i.credential_version, i.revoked_at,
       m.status AS member_status, m.email_normalized AS member_email
FROM auth_identities i
JOIN members m ON m.id = i.member_id
WHERE i.issuer = $1 AND i.subject = $2;

-- name: GetIdentity :one
SELECT * FROM auth_identities WHERE id = $1;

-- name: InsertIdentity :exec
INSERT INTO auth_identities (id, member_id, issuer, subject, provider, email_normalized, credential_version, linked_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8);

-- name: UpdateIdentityCredential :exec
UPDATE auth_identities SET credential_version = $2 WHERE id = $1;

-- name: MemberEmailExists :one
SELECT EXISTS (SELECT 1 FROM members WHERE email_normalized = $1);

-- name: InsertMember :exec
INSERT INTO members (id, handle, handle_normalized, display_name, email_normalized, age_confirmed_at, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $7);

-- name: GetMemberStatus :one
SELECT status, email_normalized FROM members WHERE id = $1;

-- name: CreateChallenge :exec
INSERT INTO auth_challenges (id, transaction_id, member_id, purpose, mac, key_version, issued_at, expires_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8);

-- name: GetChallengeForUpdate :one
SELECT * FROM auth_challenges WHERE id = $1 FOR UPDATE;

-- name: LatestChallengeIssuedAt :one
SELECT COALESCE(max(issued_at), 'epoch'::timestamptz)::timestamptz AS issued_at
FROM auth_challenges WHERE transaction_id = $1;

-- name: SupersedeTransactionChallenges :exec
UPDATE auth_challenges SET superseded_at = $2
WHERE transaction_id = $1 AND consumed_at IS NULL AND superseded_at IS NULL;

-- name: SupersedeMemberChallenges :exec
UPDATE auth_challenges SET superseded_at = $2
WHERE member_id = $1 AND consumed_at IS NULL AND superseded_at IS NULL;

-- name: SupersedeChallenge :exec
UPDATE auth_challenges SET superseded_at = $2 WHERE id = $1 AND superseded_at IS NULL;

-- name: RecordChallengeFailure :exec
UPDATE auth_challenges SET failed_attempts = failed_attempts + 1 WHERE id = $1 AND failed_attempts < 5;

-- name: ConsumeChallenge :exec
UPDATE auth_challenges SET consumed_at = $2 WHERE id = $1;

-- name: InsertRateEvent :exec
INSERT INTO auth_rate_events (action, key_digest, occurred_at) VALUES ($1, $2, $3);

-- name: RateWindow :one
-- Events for one key since $3, and the oldest of them for Retry-After.
SELECT count(*)::int AS events, COALESCE(min(occurred_at), sqlc.arg('since')::timestamptz)::timestamptz AS oldest
FROM auth_rate_events WHERE action = $1 AND key_digest = $2 AND occurred_at > sqlc.arg('since')::timestamptz;

-- name: DeleteOldRateEvents :exec
DELETE FROM auth_rate_events WHERE occurred_at < $1;

-- name: CreateFamily :exec
INSERT INTO session_families (id, member_id, identity_id, credential_version, authenticated_at, created_at, absolute_expires_at)
VALUES ($1, $2, $3, $4, $5, $6, $7);

-- name: InsertAccessSecret :exec
INSERT INTO session_access_secrets (digest, family_id, created_at, expires_at) VALUES ($1, $2, $3, $4);

-- name: InsertRefreshSecret :exec
INSERT INTO session_refresh_secrets (digest, family_id, generation, created_at) VALUES ($1, $2, $3, $4);

-- name: LiveFamiliesOldestFirst :many
SELECT id FROM session_families
WHERE member_id = $1 AND revoked_at IS NULL AND absolute_expires_at > $2
ORDER BY created_at, id
FOR UPDATE;

-- name: RevokeFamily :exec
UPDATE session_families SET revoked_at = $2, revoke_reason = $3 WHERE id = $1 AND revoked_at IS NULL;

-- name: RevokeMemberFamilies :exec
UPDATE session_families SET revoked_at = $2, revoke_reason = $3 WHERE member_id = $1 AND revoked_at IS NULL;

-- name: RevokeStaleCredentialFamilies :exec
-- Revokes the identity's families created under another credential version.
UPDATE session_families SET revoked_at = $3, revoke_reason = 'credential_changed'
WHERE identity_id = $1 AND credential_version <> $2 AND revoked_at IS NULL;

-- name: AuthenticateAccess :one
-- Resolves a live access secret to its member and family. Every condition
-- is checked on every request.
SELECT f.member_id, f.id AS family_id, f.authenticated_at, f.absolute_expires_at
FROM session_access_secrets a
JOIN session_families f ON f.id = a.family_id
JOIN members m ON m.id = f.member_id
WHERE a.digest = $1 AND a.revoked_at IS NULL AND a.expires_at > $2
  AND f.revoked_at IS NULL AND f.absolute_expires_at > $2
  AND m.status = 'active';

-- name: GetRefreshFamily :one
-- Unlocked lookup used before the provider check.
SELECT f.id AS family_id, f.member_id, f.credential_version, i.issuer, i.subject, i.id AS identity_id
FROM session_refresh_secrets r
JOIN session_families f ON f.id = r.family_id
JOIN auth_identities i ON i.id = f.identity_id
WHERE r.digest = $1;

-- name: GetFamilyByAccess :one
SELECT family_id FROM session_access_secrets WHERE digest = $1;

-- name: LockFamily :one
SELECT f.*, m.status AS member_status
FROM session_families f JOIN members m ON m.id = f.member_id
WHERE f.id = $1
FOR UPDATE OF f;

-- name: GetRefreshSecret :one
SELECT * FROM session_refresh_secrets WHERE digest = $1;

-- name: MarkRefreshUsed :exec
UPDATE session_refresh_secrets SET used_at = $2 WHERE digest = $1;

-- name: RevokeFamilyAccess :exec
UPDATE session_access_secrets SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL;

-- name: IncrementRotation :one
UPDATE session_families SET rotation_counter = rotation_counter + 1 WHERE id = $1 RETURNING rotation_counter;

-- name: InsertOfflineNonce :exec
INSERT INTO offline_nonces (digest, member_id, family_id, expires_at) VALUES ($1, $2, $3, $4);

-- name: ConsumeOfflineNonce :one
UPDATE offline_nonces SET used_at = $4
WHERE digest = $1 AND member_id = $2 AND family_id = $3 AND used_at IS NULL AND expires_at > $4
RETURNING digest;

-- name: GetInstallationForUpdate :one
SELECT * FROM offline_installations WHERE id = $1 FOR UPDATE;

-- name: InsertInstallation :exec
INSERT INTO offline_installations (id, member_id, family_id, key_thumbprint, enrolled_at, last_grant_at)
VALUES ($1, $2, $3, $4, $5, $5);

-- name: RenewInstallation :exec
UPDATE offline_installations SET family_id = $2, last_grant_at = $3, revoked_at = NULL WHERE id = $1;

-- name: RevokeFamilyInstallations :exec
UPDATE offline_installations SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL;

-- name: RevokeMemberInstallations :exec
UPDATE offline_installations SET revoked_at = $2 WHERE member_id = $1 AND revoked_at IS NULL;
