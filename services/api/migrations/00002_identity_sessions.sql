-- +goose Up
-- BE2 identity: verified email key, profile settings, bound identities, login
-- transactions, email challenges, durable throttling, session families with
-- rotating refresh secrets, and offline training installations.
-- No secret, code or token is stored in clear: only digests and keyed MACs.

ALTER TABLE members
    -- Lowercased verified address. Never exposed through GraphQL. Nullable so
    -- members created before BE2 stay valid; every BE2 signup sets it.
    ADD COLUMN email_normalized text,
    ADD COLUMN visibility text NOT NULL DEFAULT 'public',
    ADD COLUMN statistics_visibility text NOT NULL DEFAULT 'only_me',
    ADD COLUMN age_confirmed_at timestamptz,
    ADD CONSTRAINT members_visibility_known CHECK (visibility IN ('public', 'private')),
    ADD CONSTRAINT members_statistics_visibility_known CHECK (statistics_visibility IN ('audience', 'only_me')),
    ADD CONSTRAINT members_handle_normalized_format CHECK (handle_normalized ~ '^[a-z0-9_]{3,20}$' AND handle_normalized = lower(handle));

CREATE UNIQUE INDEX members_email_normalized_key ON members (email_normalized) WHERE email_normalized IS NOT NULL;

-- A primary credential bound to one member. Issuer and subject are immutable
-- provider identifiers. Binding is explicit: never inferred from email.
CREATE TABLE auth_identities (
    id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id          uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    issuer             text        NOT NULL,
    subject            text        NOT NULL,
    provider           text        NOT NULL,
    -- Address recorded at binding time. A bound Google identity may skip the
    -- inbox code only while its verified address still equals this value.
    email_normalized   text        NOT NULL,
    -- Opaque provider credential version captured at binding and refreshed at
    -- each primary sign-in. A change observed at renewal revokes sessions.
    credential_version text        NOT NULL,
    linked_at          timestamptz NOT NULL,
    revoked_at         timestamptz,
    CONSTRAINT auth_identities_issuer_subject_key UNIQUE (issuer, subject),
    CONSTRAINT auth_identities_provider_known CHECK (provider IN ('password', 'google'))
);
CREATE INDEX auth_identities_member_idx ON auth_identities (member_id);

-- A sign-in or signup attempt bound to one browser by a cookie secret.
CREATE TABLE auth_transactions (
    id                  uuid        PRIMARY KEY,
    binding_digest      bytea       NOT NULL,
    state               text        NOT NULL,
    return_to           text        NOT NULL,
    -- Filled when a primary proof is accepted. Never the proof itself.
    proof_issuer        text,
    proof_subject       text,
    proof_provider      text,
    proof_email         text,
    proof_auth_time     timestamptz,
    proof_credential    text,
    member_id           uuid        REFERENCES members (id) ON DELETE CASCADE,
    created_at          timestamptz NOT NULL,
    expires_at          timestamptz NOT NULL,
    completed_at        timestamptz,
    CONSTRAINT auth_transactions_binding_key UNIQUE (binding_digest),
    CONSTRAINT auth_transactions_state_known CHECK (state IN ('started', 'sign_in_code', 'verify_email', 'choose_handle', 'completed'))
);
CREATE INDEX auth_transactions_expiry_idx ON auth_transactions (expires_at);

-- One use of a primary proof, keyed by the original authentication. A
-- refreshed copy of the same authentication maps to the same row.
CREATE TABLE auth_proof_uses (
    issuer         text        NOT NULL,
    subject        text        NOT NULL,
    provider       text        NOT NULL,
    auth_time      timestamptz NOT NULL,
    transaction_id uuid        NOT NULL REFERENCES auth_transactions (id) ON DELETE CASCADE,
    expires_at     timestamptz NOT NULL,
    PRIMARY KEY (issuer, subject, provider, auth_time)
);

CREATE TABLE auth_challenges (
    id             uuid        PRIMARY KEY,
    transaction_id uuid        NOT NULL REFERENCES auth_transactions (id) ON DELETE CASCADE,
    member_id      uuid        REFERENCES members (id) ON DELETE CASCADE,
    purpose        text        NOT NULL,
    mac            bytea       NOT NULL,
    key_version    text        NOT NULL,
    issued_at      timestamptz NOT NULL,
    expires_at     timestamptz NOT NULL,
    failed_attempts int        NOT NULL DEFAULT 0,
    consumed_at    timestamptz,
    superseded_at  timestamptz,
    CONSTRAINT auth_challenges_purpose_known CHECK (purpose IN ('sign_in', 'signup')),
    CONSTRAINT auth_challenges_attempts_range CHECK (failed_attempts BETWEEN 0 AND 5),
    CONSTRAINT auth_challenges_expiry_after_issue CHECK (expires_at > issued_at)
);
CREATE INDEX auth_challenges_transaction_idx ON auth_challenges (transaction_id, issued_at DESC);
CREATE INDEX auth_challenges_member_idx ON auth_challenges (member_id, purpose, issued_at DESC);

-- Durable rolling-window counters. key_digest is an HMAC of the account,
-- address or IP, so no clear identifier is stored.
CREATE TABLE auth_rate_events (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    action      text        NOT NULL,
    key_digest  bytea       NOT NULL,
    occurred_at timestamptz NOT NULL
);
CREATE INDEX auth_rate_events_lookup_idx ON auth_rate_events (action, key_digest, occurred_at DESC);

CREATE TABLE session_families (
    id                  uuid        PRIMARY KEY,
    member_id           uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    identity_id         uuid        NOT NULL REFERENCES auth_identities (id) ON DELETE CASCADE,
    credential_version  text        NOT NULL,
    authenticated_at    timestamptz NOT NULL,
    created_at          timestamptz NOT NULL,
    absolute_expires_at timestamptz NOT NULL,
    rotation_counter    int         NOT NULL DEFAULT 0,
    revoked_at          timestamptz,
    revoke_reason       text,
    CONSTRAINT session_families_expiry_after_create CHECK (absolute_expires_at > created_at)
);
CREATE INDEX session_families_member_idx ON session_families (member_id, created_at);

CREATE TABLE session_access_secrets (
    digest      bytea       PRIMARY KEY,
    family_id   uuid        NOT NULL REFERENCES session_families (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL,
    expires_at  timestamptz NOT NULL,
    revoked_at  timestamptz
);
CREATE INDEX session_access_family_idx ON session_access_secrets (family_id);

-- Spent digests stay until the family expires so a replay is detected.
CREATE TABLE session_refresh_secrets (
    digest      bytea       PRIMARY KEY,
    family_id   uuid        NOT NULL REFERENCES session_families (id) ON DELETE CASCADE,
    generation  int         NOT NULL,
    created_at  timestamptz NOT NULL,
    used_at     timestamptz,
    CONSTRAINT session_refresh_family_generation_key UNIQUE (family_id, generation)
);
-- Only one live refresh secret per family.
CREATE UNIQUE INDEX session_refresh_live_key ON session_refresh_secrets (family_id) WHERE used_at IS NULL;

-- Offline training installations (training-v1 enrollment).
CREATE TABLE offline_nonces (
    digest      bytea       PRIMARY KEY,
    member_id   uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    family_id   uuid        NOT NULL REFERENCES session_families (id) ON DELETE CASCADE,
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz
);

CREATE TABLE offline_installations (
    id              uuid        PRIMARY KEY,
    member_id       uuid        NOT NULL REFERENCES members (id) ON DELETE CASCADE,
    family_id       uuid        NOT NULL REFERENCES session_families (id) ON DELETE CASCADE,
    key_thumbprint  text        NOT NULL,
    enrolled_at     timestamptz NOT NULL,
    last_grant_at   timestamptz NOT NULL,
    revoked_at      timestamptz
);
CREATE INDEX offline_installations_family_idx ON offline_installations (family_id);

-- +goose Down
DROP TABLE offline_installations;
DROP TABLE offline_nonces;
DROP TABLE session_refresh_secrets;
DROP TABLE session_access_secrets;
DROP TABLE session_families;
DROP TABLE auth_rate_events;
DROP TABLE auth_challenges;
DROP TABLE auth_proof_uses;
DROP TABLE auth_transactions;
DROP TABLE auth_identities;
DROP INDEX members_email_normalized_key;
ALTER TABLE members
    DROP CONSTRAINT members_handle_normalized_format,
    DROP CONSTRAINT members_statistics_visibility_known,
    DROP CONSTRAINT members_visibility_known,
    DROP COLUMN age_confirmed_at,
    DROP COLUMN statistics_visibility,
    DROP COLUMN visibility,
    DROP COLUMN email_normalized;
