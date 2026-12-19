package identity

import (
	"context"
	"errors"
	"time"
)

// Method is the primary credential a browser presents at exchange.
type Method string

// Supported primary methods.
const (
	MethodPassword Method = "PASSWORD"
	MethodGoogle   Method = "GOOGLE"
)

// Provider names stored on identities. They match what the credential
// adapter reports as the actual sign-in provider.
const (
	ProviderPassword = "password"
	ProviderGoogle   = "google"
)

func (m Method) provider() (string, bool) {
	switch m {
	case MethodPassword:
		return ProviderPassword, true
	case MethodGoogle:
		return ProviderGoogle, true
	}
	return "", false
}

// VerifiedProof is what the credential adapter vouches for after checking a
// provider token: signature, issuer, audience, project, expiry and revocation.
// The proof string itself never leaves the adapter.
type VerifiedProof struct {
	Issuer        string
	Subject       string
	Provider      string
	Email         string
	EmailVerified bool
	// AuthTime is the original authentication time. A refreshed provider
	// token keeps it, so it cannot reset the freshness window.
	AuthTime time.Time
	// CredentialVersion changes when the provider-side credential changes,
	// for example after a password reset. Opaque to CubeCore.
	CredentialVersion string
}

// ProviderState is the provider's current view of a bound identity.
type ProviderState struct {
	Exists            bool
	Disabled          bool
	CredentialVersion string
}

// CredentialProvider verifies primary credentials. Production has no
// provider in BE2 and uses ClosedProvider. Tests use a deterministic fake.
type CredentialProvider interface {
	VerifyProof(ctx context.Context, method Method, proof string) (VerifiedProof, error)
	IdentityState(ctx context.Context, issuer, subject string) (ProviderState, error)
	// SendPasswordReset asks the provider to mail its own reset link. It must
	// behave the same for unknown addresses.
	SendPasswordReset(ctx context.Context, email string) error
}

// Errors a CredentialProvider or Mailer returns.
var (
	ErrProofRejected       = errors.New("identity: proof rejected")
	ErrProviderUnavailable = errors.New("identity: provider unavailable")
)

// Purpose separates sign-in, signup and future verification challenges.
type Purpose string

// Challenge purposes.
const (
	PurposeSignIn Purpose = "sign_in"
	PurposeSignup Purpose = "signup"
)

// CodeMessage is one email challenge delivery.
type CodeMessage struct {
	To        string
	Purpose   Purpose
	Code      string
	ExpiresAt time.Time
}

// Mailer delivers challenge codes. Production has no mail transport in BE2
// and uses ClosedMailer, so no code is ever delivered.
type Mailer interface {
	SendCode(ctx context.Context, m CodeMessage) error
}

// ClosedProvider rejects every request as unavailable.
type ClosedProvider struct{}

// VerifyProof always fails closed.
func (ClosedProvider) VerifyProof(context.Context, Method, string) (VerifiedProof, error) {
	return VerifiedProof{}, ErrProviderUnavailable
}

// IdentityState always fails closed, so renewal cannot succeed.
func (ClosedProvider) IdentityState(context.Context, string, string) (ProviderState, error) {
	return ProviderState{}, ErrProviderUnavailable
}

// SendPasswordReset does nothing and reports the outage.
func (ClosedProvider) SendPasswordReset(context.Context, string) error {
	return ErrProviderUnavailable
}

// ClosedMailer never delivers.
type ClosedMailer struct{}

// SendCode always fails closed.
func (ClosedMailer) SendCode(context.Context, CodeMessage) error { return ErrProviderUnavailable }
