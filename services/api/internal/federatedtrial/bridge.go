package federatedtrial

import (
	"context"
	"crypto/rand"
	"fmt"
	"sync"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// ticketTTL bounds how long a redeemed assertion waits for the BE2 exchange.
const ticketTTL = 60 * time.Second

// Bridge adapts redeemed assertions to the unchanged BE2 CredentialProvider.
// The callback redeems the code and mints a ticket. The ticket is the "proof"
// that /auth/login/exchange already accepts. BE2 keeps its own single-use
// reservation, freshness check and session issuance. Password proofs go to a
// separate provider and never touch federated state.
type Bridge struct {
	password identity.CredentialProvider
	now      func() time.Time

	mu      sync.Mutex
	tickets map[digest]ticket
	states  map[subjectKey]*bridgeState
}

type ticket struct {
	proof     identity.VerifiedProof
	expiresAt time.Time
}

type bridgeState struct {
	epoch   int
	deleted bool
}

var _ identity.CredentialProvider = (*Bridge)(nil)

// NewBridge wraps the provider that owns the password flow.
func NewBridge(password identity.CredentialProvider, now func() time.Time) *Bridge {
	return &Bridge{password: password, now: now, tickets: map[digest]ticket{}, states: map[subjectKey]*bridgeState{}}
}

// Mint stores an assertion and returns its short-lived ticket.
func (b *Bridge) Mint(a Assertion) string {
	t := rand.Text() + rand.Text()
	b.mu.Lock()
	defer b.mu.Unlock()
	st := b.state(subjectKey{a.Issuer, a.Subject})
	p := a.VerifiedProof
	p.CredentialVersion = st.version()
	b.tickets[sum(t)] = ticket{proof: p, expiresAt: b.now().Add(ticketTTL)}
	return t
}

func (b *Bridge) state(k subjectKey) *bridgeState {
	st, ok := b.states[k]
	if !ok {
		st = &bridgeState{}
		b.states[k] = st
	}
	return st
}

// version is the credential version BE2 compares at renewal. A federated
// identity has none, so a counter of revocation events takes its place.
func (st *bridgeState) version() string { return fmt.Sprintf("federated-%d", st.epoch) }

// Apply records a provider event. Existing sessions fail at their next
// renewal, at most 15 minutes later with the unchanged BE2 service.
func (b *Bridge) Apply(e Event) {
	b.mu.Lock()
	defer b.mu.Unlock()
	st := b.state(subjectKey{e.Issuer, e.Subject})
	switch e.Type {
	case EventEmailDisabled, EventEmailEnabled, EventAccountEnabled:
	case EventAccountDeleted:
		st.deleted = true
	default:
		st.epoch++
	}
}

// VerifyProof resolves a ticket, or delegates a password proof.
func (b *Bridge) VerifyProof(ctx context.Context, method identity.Method, proof string) (identity.VerifiedProof, error) {
	if method == identity.MethodPassword {
		return b.password.VerifyProof(ctx, method, proof)
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	t, ok := b.tickets[sum(proof)]
	if !ok || !b.now().Before(t.expiresAt) || b.state(subjectKey{t.proof.Issuer, t.proof.Subject}).deleted {
		delete(b.tickets, sum(proof))
		return identity.VerifiedProof{}, identity.ErrProofRejected
	}
	return t.proof, nil
}

// IdentityState answers BE2's reconciliation at renewal.
func (b *Bridge) IdentityState(ctx context.Context, issuer, subject string) (identity.ProviderState, error) {
	b.mu.Lock()
	st, ok := b.states[subjectKey{issuer, subject}]
	b.mu.Unlock()
	if !ok {
		return b.password.IdentityState(ctx, issuer, subject)
	}
	return identity.ProviderState{Exists: !st.deleted, CredentialVersion: st.version()}, nil
}

// SendPasswordReset belongs to the password provider alone.
func (b *Bridge) SendPasswordReset(ctx context.Context, email string) error {
	return b.password.SendPasswordReset(ctx, email)
}
