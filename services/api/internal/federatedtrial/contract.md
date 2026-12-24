# Proposed contract evolution · Google and Apple

**Proposal for coordinator review. Not a published revision.** The accepted contract remains [`be2-identity-1`](../../docs/identity-contract.md). Suggested label once approved: `be2-identity-2`.

## Where BE2 stands

The [bridge tests](be2_test.go) run the unchanged BE2 API. Returning Google members already sign in with one proof and no code, and provider events already end sessions at the next renewal. These gaps remain:

| Gap | BE2 today                                                                                     | Needed                                                              |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1   | Every new Google member receives an emailed code                                              | Skip the code when the provider verified the address                |
| 2   | A changed Google address answers `PROOF_REJECTED`, which locks the member out                 | The subject decides. Report the change and keep the contact address |
| 3   | No `APPLE` method, and the provider constraint in the database excludes it                    | Add the method and the stored value                                 |
| 4   | An address is mandatory on every exchange                                                     | Optional for a bound identity                                       |
| 5   | Linking accepts any session from the last five minutes, even one from a silent provider visit | Require a proven recent login                                       |
| 6   | Events take effect at renewal, up to 15 minutes later                                         | Revoke at once                                                      |
| 7   | Cookie and CSRF rules exclude Apple's cross-site POST                                         | A narrow callback exception                                         |
| 8   | A disabled provider identity ends every session of the member                                 | End that identity's sessions, and all of them only for hijacking    |

## Routes

`start`, `pending`, `signup` and `unlink` follow the BE2 origin, `X-CubeCore-CSRF` and JSON rules. All responses are `no-store`.

| Route                                    | Behavior                                                                                                                                                                                           |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/federated/start`             | Body `provider` (`google` or `apple`), `purpose` (`SIGN_IN`, `LINK`, `REAUTH`) and `returnTo`. Sets `__Host-cubecore_federated` and returns `redirectUrl`. The page navigates to it. Never a popup |
| `GET /auth/federated/google/callback`    | Stores the answer for its state once and redirects with 303                                                                                                                                        |
| `POST /auth/federated/apple/callback`    | The same, for a form body from Apple's origin. **The only POST without the CSRF rules.** It creates no session, contacts nobody and sets no cookie                                                 |
| `GET /auth/federated/finish`             | Requires the transaction cookie. Redeems the code, then redirects to `returnTo` or `/login?auth=<code>`                                                                                            |
| `POST /auth/federated/pending`           | Returns the onboarding step and `suggestedDisplayName` after a reload                                                                                                                              |
| `POST /auth/federated/signup`            | Body `handle`, `displayName` and `ageConfirmed`, as in BE2                                                                                                                                         |
| `POST /auth/federated/unlink`            | Body `provider`. Returns `unlinked` and `providerRevoked`                                                                                                                                          |
| `POST /auth/federated/{provider}/events` | Signed notifications. 202 for accepted, repeated and unknown subjects, 400 for a bad signature, 503 to request redelivery                                                                          |

`/auth/login/*` keeps its shape and its emailed code. It should then accept only `PASSWORD`, so there is one federated path. `/auth/link/google` gives way to `purpose: LINK`. Next must proxy the new routes, and the service worker must never handle `/auth/*`.

New step codes: `CANCELLED`, `LINKED`, `REAUTHENTICATED`, `REAUTH_CODE`. New reasons: `PROVIDER_UNSUPPORTED`, `PROVIDER_ALREADY_LINKED`, `LAST_METHOD`. Existing reasons keep their meaning.

## Rules

1. **Identity.** Issuer and subject select the member. An email never does. A collision answers `ACCOUNT_EXISTS` without naming the member or the method. The person signs in with a known method and links from settings.
2. **Address trust.** Store `authoritative`, `asserted`, `relay` or `unverified`. No code for the first three. Without a verified address, use the BE2 inbox check before creating a member. An `asserted` address may have changed owner, so confirm it with a code before using it for password recovery.
3. **Proof time.** `AuthTime` for a redirect is the ID token issue time and must fall inside the transaction. Google's `auth_time` can be weeks old for a valid sign-in, so it must not feed the five-minute freshness check. Keep it separately as evidence of a recent login.
4. **Single use.** The transaction, state, nonce and code replace the `auth_proof_uses` reservation for this path. PKCE S256 for Google. Apple's documentation and discovery document list no PKCE support.
5. **Reauthentication.** Linking and unlinking need a login proven within five minutes: password plus code, a disclosed provider login time, or the inbox code. The transaction for a link lasts five minutes and only the session that opened it can finish it.
6. **Revocation.** Consent, session and disable events end that identity's sessions. Hijacking ends every session of the member. Deletion retires the subject permanently. An event older than a later sign-in changes nothing. Offline grants keep their existing limit of at most seven days.
7. **Apple grant.** Check on renewal when the last check is at least 24 hours old. Unavailable fails closed. `invalid_grant` ends that identity's sessions. Revoke at unlink and account deletion, and retry failures.
8. **Name.** A suggestion the person can edit. Apple's arrives unsigned through the browser and only once.

## Storage sketch

For the backend task to refine. No migration is included here.

| Table                             | Change                                                                                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth_identities`                 | Allow `apple`. Make the address nullable. Add trust, last proof time, disabled and deleted times, encrypted grant, key version and last check time                |
| New `auth_federated_transactions` | Digests of cookie and state, provider, purpose, nonce, PKCE verifier, encrypted callback, requesting family, status and expiry. Delete the callback on redemption |
| New `auth_provider_events`        | Unique provider, event ID and type, with retention                                                                                                                |
| `session_families`                | Add the last proven login time                                                                                                                                    |
| `members`                         | Add address trust and a mail blocked time                                                                                                                         |

Apply the BE2 limits per client address to `start` and `finish`. That needs the trusted proxy header still open from BE2. Never log callback queries or bodies, including at the reverse proxy and in Next.

## Decisions needed

| Decision                                                    | Owner                                  | Recommendation                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Direct OIDC for Google and Apple                            | Renzo, then a successor to ADR 0004    | Yes                                                                                                                                                                                                                                                                                                          |
| Skip the first emailed code for provider-verified addresses | Renzo. Relaxes the authentication spec | Yes, with rule 2                                                                                                                                                                                                                                                                                             |
| Accept a changed provider address                           | Coordinator. The spec now rejects it   | Yes, with rule 1                                                                                                                                                                                                                                                                                             |
| Inbox code before linking when the login time is unknown    | Renzo                                  | Yes. Rare, and only for this sensitive change                                                                                                                                                                                                                                                                |
| One account per provider and member                         | Renzo                                  | Yes for the first release                                                                                                                                                                                                                                                                                    |
| Age rule and text                                           | Renzo with legal advice                | Open. Brazil's ECA Digital has applied since 17 March 2026. The [Senate summary](https://www12.senado.leg.br/noticias/materias/2026/03/17/eca-digital-para-protecao-on-line-de-criancas-e-adolescentes-entra-em-vigor) says accounts up to age 16 must be linked to a guardian. A checkbox may not be enough |
| New dependencies in `services/api/go.mod`                   | Coordinator                            | go-oidc v3.22.0, go-jose v4.1.9, x/oauth2 v0.38.0                                                                                                                                                                                                                                                            |

## Incremental plan

Each slice can be reviewed and reverted alone. Buttons stay hidden until their provider works.

| Slice                                   | Work                                                                                                                  | Exit evidence                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| F0 · Decisions                          | Settle the table above. Record the ADR successor and spec changes. Ask Apple the open question                        | Approved contract text                                                                |
| F1 · Contract and storage               | Publish `be2-identity-2`, the migration and synthetic vectors for the web team                                        | Upgrade and rollback on PostgreSQL 17, readiness checks, existing BE2 tests unchanged |
| F2 · Google backend                     | Move the Google adapter and flow into `internal/identity`, with configuration that stays closed by default            | This suite ported to PostgreSQL with real concurrent transactions                     |
| F3 · Web                                | A list of enabled providers from the API, the Google button, onboarding, cancel and error states in pt-BR and English | Browser tests with the synthetic issuer. No button when the provider is closed        |
| F4 · Settings                           | Linked methods, reauthentication, link and unlink                                                                     | AUTH-04 end to end                                                                    |
| F5 · Google live                        | Staging project and domain, then AUTH-09                                                                              | Recorded real sign-in, cancel, revoke, Safari and Chrome on phones                    |
| F6 · Apple                              | Adapter, callback exception, grant encryption, events and relay mail                                                  | The same live record with relay, hidden email and consent removal                     |
| F7 · Account deletion and Google events | Token revocation on deletion, Cross-Account Protection                                                                | Verified against test accounts                                                        |
| F8 · Native                             | Platform clients and an audience list per provider                                                                    | With the native app decision                                                          |

F1 to F3 make Google usable without waiting for Apple. If the App Store question blocks Apple on the web, F6 moves next to F8 and nothing else changes.
