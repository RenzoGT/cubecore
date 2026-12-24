package federatedtrial

import (
	"context"
	"errors"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// Proposed additions to the BE2 method and provider sets. BE2 itself still
// accepts only PASSWORD and GOOGLE.
const (
	MethodApple   identity.Method = "APPLE"
	ProviderApple                 = "apple"
)

// EmailTrust says what a provider's address claim is worth. It never decides
// which member an identity belongs to.
type EmailTrust string

// Trust levels, strongest first.
const (
	// EmailAuthoritative: the provider controls the mailbox (Gmail, or a
	// Google Workspace domain reported in the hd claim).
	EmailAuthoritative EmailTrust = "authoritative"
	// EmailAsserted: the provider verified the address at some point, but the
	// mailbox may have changed hands since.
	EmailAsserted EmailTrust = "asserted"
	// EmailRelay: an Apple private relay address, unique to our team. Mail
	// arrives only from registered senders while forwarding stays enabled.
	EmailRelay EmailTrust = "relay"
	// EmailUnverified: missing, malformed or not verified.
	EmailUnverified EmailTrust = "unverified"
)

// AuthorizationRequest carries the values bound to one browser transaction.
type AuthorizationRequest struct {
	State string
	Nonce string
	// PKCEVerifier is a RFC 7636 verifier. Adapters send S256 only where the
	// provider documents support.
	PKCEVerifier string
	// Interactive asks the provider to show an account chooser instead of
	// reusing its session silently. Used for linking and reauthentication.
	Interactive bool
}

// Redemption exchanges an authorization code from the callback.
type Redemption struct {
	Code         string
	Nonce        string
	PKCEVerifier string
}

// Assertion is what an adapter vouches for after redeeming a code and
// checking the ID token signature, issuer, audience, expiry and nonce.
type Assertion struct {
	// VerifiedProof keeps the BE2 shape. For redirect sign-in AuthTime is the
	// ID token issue time: the moment the provider answered this transaction.
	identity.VerifiedProof
	EmailTrust EmailTrust
	// ProviderAuthTime is when the person last authenticated at the provider,
	// if the provider disclosed it. Only this value proves a recent login.
	ProviderAuthTime time.Time
	// NameHint is an optional display name suggestion. Never an identifier.
	NameHint string
	// Grant is a provider refresh token kept only for health checks and
	// revocation. Empty for Google. Secret: encrypt at rest in production.
	Grant string
}

// EventType is a normalized provider security event.
type EventType string

// Events mapped from Apple server notifications and Google Cross-Account
// Protection.
const (
	EventSessionsRevoked EventType = "sessions_revoked"
	EventConsentRevoked  EventType = "consent_revoked"
	EventAccountDisabled EventType = "account_disabled"
	EventAccountHijacked EventType = "account_hijacked"
	EventAccountEnabled  EventType = "account_enabled"
	EventAccountDeleted  EventType = "account_deleted"
	EventEmailDisabled   EventType = "email_disabled"
	EventEmailEnabled    EventType = "email_enabled"
)

// Event is a verified provider notification.
type Event struct {
	ID         string
	Type       EventType
	Issuer     string
	Subject    string
	OccurredAt time.Time
}

// Provider is one federated identity provider. Implementations return
// identity.ErrProofRejected, identity.ErrProviderUnavailable or
// ErrGrantRevoked and never include tokens in an error.
type Provider interface {
	Issuer() string
	AuthorizationURL(AuthorizationRequest) string
	Redeem(ctx context.Context, r Redemption) (Assertion, error)
	// CheckGrant asks whether a stored grant is still valid.
	CheckGrant(ctx context.Context, grant string) error
	// RevokeGrant withdraws the member's authorization at the provider.
	RevokeGrant(ctx context.Context, grant string) error
	// ParseEvents verifies a raw notification body.
	ParseEvents(ctx context.Context, raw []byte) ([]Event, error)
}

// ErrGrantRevoked means the provider definitively refused a stored grant.
var ErrGrantRevoked = errors.New("federatedtrial: provider grant revoked")
