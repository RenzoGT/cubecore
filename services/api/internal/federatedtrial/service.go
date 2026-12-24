package federatedtrial

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// Purpose is why a browser visits a provider. It is fixed at Start.
type Purpose string

// Purposes.
const (
	PurposeSignIn Purpose = "SIGN_IN"
	PurposeLink   Purpose = "LINK"
	PurposeReauth Purpose = "REAUTH"
)

// Steps added to the BE2 step names.
const (
	StepCancelled = "CANCELLED"
	StepLinked    = "LINKED"
	StepReauthed  = "REAUTHENTICATED"
	// StepReauthCode means the provider could not prove a recent login, so
	// the BE2 inbox code is required before a sensitive change.
	StepReauthCode = "REAUTH_CODE"
)

// GrantCheckInterval is how often a stored Apple grant may be verified.
const GrantCheckInterval = 24 * time.Hour

const clockSkew = 60 * time.Second

// Client-facing errors. Existing BE2 reasons keep their meaning.
var (
	errProofRejected = apperror.WithReason(apperror.Unauthenticated, "PROOF_REJECTED", "sign-in could not be completed")
	errLoginExpired  = apperror.WithReason(apperror.BadUserInput, "LOGIN_EXPIRED", "the sign-in attempt expired; start again")
	errHandleInvalid = apperror.WithReason(apperror.BadUserInput, "HANDLE_INVALID", "handles use 3 to 20 letters, digits or underscores")
	errNameInvalid   = apperror.WithReason(apperror.BadUserInput, "DISPLAY_NAME_INVALID", "display names use 1 to 50 characters")
	errAgeRequired   = apperror.WithReason(apperror.BadUserInput, "AGE_REQUIRED", "confirm that you meet the minimum age")
	errHandleTaken   = apperror.WithReason(apperror.Conflict, "HANDLE_TAKEN", "that handle is taken")
	errAccountExists = apperror.WithReason(apperror.Conflict, "ACCOUNT_EXISTS", "an account already uses this address; sign in and link this method")
	errIdentityInUse = apperror.WithReason(apperror.Conflict, "IDENTITY_IN_USE", "this sign-in method is already linked to an account")
	errReauth        = apperror.WithReason(apperror.Forbidden, "REAUTH_REQUIRED", "sign in again to continue")
	errUnsupported   = apperror.WithReason(apperror.BadUserInput, "PROVIDER_UNSUPPORTED", "this sign-in method is not available")
	// One identity per provider keeps settings and unlinking unambiguous.
	errProviderLinked = apperror.WithReason(apperror.Conflict, "PROVIDER_ALREADY_LINKED", "remove the linked account of this provider first")
	errLastMethod     = apperror.WithReason(apperror.Conflict, "LAST_METHOD", "add another sign-in method first")
	errUnavailable    = apperror.New(apperror.Unavailable, "service temporarily unavailable")
	errNoSession      = identity.ErrInvalidSession
)

// Config wires the trial service.
type Config struct {
	Providers map[string]Provider
	Now       func() time.Time
	Random    io.Reader
}

// Service models federated sign-in, onboarding, linking and revocation. One
// mutex stands in for the row locks and unique constraints of PostgreSQL.
type Service struct {
	providers map[string]Provider
	now       func() time.Time
	random    io.Reader

	mu         sync.Mutex
	byBinding  map[digest]*transaction
	byState    map[digest]*transaction
	members    map[uuid.UUID]*member
	identities map[subjectKey]*boundIdentity
	families   map[uuid.UUID]*family
	access     map[digest]*accessSecret
	refresh    map[digest]*refreshSecret
	events     map[string]bool
}

type digest [32]byte

type subjectKey struct{ issuer, subject string }

type member struct {
	id               uuid.UUID
	handle           string
	handleNormalized string
	displayName      string
	email            string
	emailTrust       EmailTrust
	mailBlocked      bool
	suspended        bool
	ageConfirmedAt   time.Time
}

type boundIdentity struct {
	id          uuid.UUID
	member      uuid.UUID
	provider    string
	email       string // last address the provider asserted
	grant       string
	checkedAt   time.Time
	lastProofAt time.Time
	disabled    bool
	deleted     bool
}

type txState int

const (
	txAwaiting txState = iota
	txParked
	txRedeeming
	txChooseHandle
	txDone
)

type transaction struct {
	provider  string
	purpose   Purpose
	state     txState
	returnTo  string
	nonce     string
	verifier  string
	createdAt time.Time
	expiresAt time.Time
	family    uuid.UUID // the session that asked to link or reauthenticate
	callback  Callback
	pending   Assertion
}

// New returns an empty trial service.
func New(c Config) *Service {
	s := &Service{
		providers: c.Providers, now: c.Now, random: c.Random,
		byBinding: map[digest]*transaction{}, byState: map[digest]*transaction{},
		members: map[uuid.UUID]*member{}, identities: map[subjectKey]*boundIdentity{},
		families: map[uuid.UUID]*family{}, access: map[digest]*accessSecret{},
		refresh: map[digest]*refreshSecret{}, events: map[string]bool{},
	}
	if s.now == nil {
		s.now = time.Now
	}
	if s.random == nil {
		s.random = rand.Reader
	}
	return s
}

func (s *Service) clock() time.Time { return s.now().UTC().Truncate(time.Microsecond) }

func (s *Service) newSecret() (string, error) {
	var b [32]byte
	if _, err := io.ReadFull(s.random, b[:]); err != nil {
		return "", apperror.Wrap(apperror.Internal, "internal error", err)
	}
	return base64.RawURLEncoding.EncodeToString(b[:]), nil
}

func sum(secret string) digest { return sha256.Sum256([]byte(secret)) }

// Browser carries the session cookies the browser sent, if any.
type Browser struct{ Access, Refresh string }

// StartInput opens a provider round trip.
type StartInput struct {
	Provider string
	Purpose  Purpose
	ReturnTo string
	Browser  Browser
}

// Started is a new transaction. Binding goes to an HttpOnly cookie only.
type Started struct {
	Binding     string
	RedirectURL string
	ExpiresAt   time.Time
}

// Start creates a transaction bound to one browser and returns the provider
// URL. Linking also needs a recent reauthentication of the current account.
func (s *Service) Start(_ context.Context, in StartInput) (Started, error) {
	p, ok := s.providers[in.Provider]
	if !ok {
		return Started{}, errUnsupported
	}
	var secrets [4]string
	for i := range secrets {
		v, err := s.newSecret()
		if err != nil {
			return Started{}, err
		}
		secrets[i] = v
	}
	binding, state, nonce, verifier := secrets[0], secrets[1], secrets[2], secrets[3]

	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.clock()
	tx := &transaction{
		provider: in.Provider, purpose: in.Purpose, returnTo: identity.SafeReturnTo(in.ReturnTo),
		nonce: nonce, verifier: verifier, createdAt: now, expiresAt: now.Add(identity.LoginTTL),
	}
	switch in.Purpose {
	case PurposeSignIn:
	case PurposeLink, PurposeReauth:
		fam, err := s.liveFamily(in.Browser.Access, now)
		if err != nil {
			return Started{}, err
		}
		if in.Purpose == PurposeLink && !fam.recentlyReauthenticated(now) {
			return Started{}, errReauth
		}
		tx.family = fam.id
		tx.expiresAt = now.Add(identity.ReauthWindow)
	default:
		return Started{}, errUnsupported
	}
	s.dropExpired(now)
	s.byBinding[sum(binding)] = tx
	s.byState[sum(state)] = tx
	return Started{
		Binding: binding, ExpiresAt: tx.expiresAt,
		RedirectURL: p.AuthorizationURL(AuthorizationRequest{
			State: state, Nonce: nonce, PKCEVerifier: verifier, Interactive: in.Purpose != PurposeSignIn,
		}),
	}, nil
}

func (s *Service) dropExpired(now time.Time) {
	for k, tx := range s.byBinding {
		if !now.Before(tx.expiresAt) {
			delete(s.byBinding, k)
		}
	}
	for k, tx := range s.byState {
		if !now.Before(tx.expiresAt) {
			delete(s.byState, k)
		}
	}
}

// Callback is the provider's front-channel answer.
type Callback struct {
	Provider string
	State    string
	Code     string
	Error    string
	// Issuer is the RFC 9207 iss parameter, when the provider sends it.
	Issuer string
	// UserJSON is Apple's first-time "user" field. The browser delivers it
	// unsigned, so it is only ever a display name suggestion.
	UserJSON string
}

// Park stores a callback without acting on it. Apple returns with a
// cross-site POST that carries no SameSite=Lax cookie, so this step cannot
// know which browser is calling. It creates no session and contacts nobody.
// Finish does the work once the browser proves its binding.
func (s *Service) Park(_ context.Context, cb Callback) error {
	if len(cb.Code) > 4096 || len(cb.UserJSON) > 4096 {
		return errLoginExpired
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, ok := s.byState[sum(cb.State)]
	if !ok || tx.state != txAwaiting || tx.provider != cb.Provider || !s.clock().Before(tx.expiresAt) {
		return errLoginExpired
	}
	if cb.Issuer != "" && cb.Issuer != s.providers[cb.Provider].Issuer() {
		return errLoginExpired
	}
	if cb.Error == "" && cb.Code == "" {
		return errLoginExpired
	}
	delete(s.byState, sum(cb.State)) // one use
	tx.state, tx.callback = txParked, cb
	return nil
}

// Result is the outcome of a completed round trip.
type Result struct {
	Step     string
	Session  *identity.IssuedSession
	ReturnTo string
	// SuggestedName prefills onboarding and may be empty.
	SuggestedName string
	// EmailChanged reports that the provider's address differs from the one
	// recorded earlier. The contact address is not updated automatically.
	EmailChanged bool
}

// Finish redeems a parked callback for the browser that started it.
func (s *Service) Finish(ctx context.Context, binding string, br Browser) (Result, error) {
	s.mu.Lock()
	now := s.clock()
	tx, err := s.liveTx(binding, now)
	if err != nil || tx.state != txParked {
		s.mu.Unlock()
		return Result{}, errLoginExpired
	}
	cb, p := tx.callback, s.providers[tx.provider]
	tx.callback = Callback{}
	if cb.Error != "" {
		tx.state = txDone
		s.mu.Unlock()
		switch cb.Error {
		case "access_denied", "user_cancelled_authorize":
			return Result{Step: StepCancelled, ReturnTo: tx.returnTo}, nil
		case "server_error", "temporarily_unavailable":
			return Result{}, errUnavailable
		}
		return Result{}, errProofRejected
	}
	tx.state = txRedeeming // the code is spent whatever happens next
	s.mu.Unlock()

	// The provider call happens outside the lock, as BE2 does.
	a, err := p.Redeem(ctx, Redemption{Code: cb.Code, Nonce: tx.nonce, PKCEVerifier: tx.verifier})

	s.mu.Lock()
	defer s.mu.Unlock()
	now = s.clock()
	tx.state = txDone
	switch {
	case err == identity.ErrProviderUnavailable:
		return Result{}, errUnavailable
	case err != nil:
		return Result{}, errProofRejected
	case !now.Before(tx.expiresAt):
		return Result{}, errLoginExpired
	case a.Provider != tx.provider, a.Issuer != p.Issuer(), a.Subject == "",
		a.AuthTime.Before(tx.createdAt.Add(-clockSkew)), a.AuthTime.After(now.Add(clockSkew)):
		return Result{}, errProofRejected
	}
	if email, ok := identity.NormalizeEmail(a.Email); ok && a.EmailVerified {
		a.Email = email
	} else {
		a.Email, a.EmailTrust = "", EmailUnverified
	}
	if a.NameHint == "" {
		a.NameHint = appleName(cb.UserJSON)
	}
	a.NameHint, _ = identity.CleanDisplayName(a.NameHint)

	switch tx.purpose {
	case PurposeLink:
		return s.link(tx, a, br, now)
	case PurposeReauth:
		return s.reauthenticate(tx, a, br, now)
	}
	return s.signIn(tx, a, br, now)
}

func (s *Service) signIn(tx *transaction, a Assertion, br Browser, now time.Time) (Result, error) {
	key := subjectKey{a.Issuer, a.Subject}
	if ident, ok := s.identities[key]; ok {
		if ident.deleted || ident.provider != a.Provider || s.members[ident.member].suspended {
			return Result{}, errProofRejected
		}
		changed := s.recordProof(ident, a, now)
		sess, err := s.issue(ident.member, ident.id, a, br.Refresh, now)
		if err != nil {
			return Result{}, err
		}
		return Result{Step: identity.StepSignedIn, Session: sess, ReturnTo: tx.returnTo, EmailChanged: changed}, nil
	}
	if a.EmailTrust == EmailUnverified {
		// Exceptional path: no usable address, so BE2's inbox check is needed
		// before an account can exist. The trial stops here.
		return Result{Step: identity.StepVerifyEmail, ReturnTo: tx.returnTo}, nil
	}
	if s.emailTaken(a.Email) {
		// Never merged and never named: the member signs in with a method
		// they already have and links this one from settings.
		return Result{}, errAccountExists
	}
	tx.state, tx.pending = txChooseHandle, a
	return Result{Step: identity.StepChooseHandle, ReturnTo: tx.returnTo, SuggestedName: a.NameHint}, nil
}

// recordProof stores what a fresh proof changes and reports an address change.
func (s *Service) recordProof(ident *boundIdentity, a Assertion, now time.Time) bool {
	changed := a.Email != "" && a.Email != ident.email
	if a.Email != "" {
		ident.email = a.Email
	}
	if a.Grant != "" {
		ident.grant, ident.checkedAt = a.Grant, now
	}
	// A proof newer than a disable event shows the account works again.
	ident.lastProofAt, ident.disabled = now, false
	return changed
}

// Pending lets a reloaded onboarding page recover its suggestion.
func (s *Service) Pending(binding string) (Result, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, err := s.liveTx(binding, s.clock())
	if err != nil || tx.state != txChooseHandle {
		return Result{}, errLoginExpired
	}
	return Result{Step: identity.StepChooseHandle, ReturnTo: tx.returnTo, SuggestedName: tx.pending.NameHint}, nil
}

// CompleteSignup creates the member, the bound identity and the first
// session together. It asks only for the BE2 fields: handle, display name
// and the age statement.
func (s *Service) CompleteSignup(_ context.Context, binding string, br Browser, in identity.SignupInput) (Result, error) {
	normalized, ok := identity.NormalizeHandle(in.Handle)
	if !ok {
		return Result{}, errHandleInvalid
	}
	name, ok := identity.CleanDisplayName(in.DisplayName)
	if !ok {
		return Result{}, errNameInvalid
	}
	if !in.AgeConfirmed {
		return Result{}, errAgeRequired
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.clock()
	tx, err := s.liveTx(binding, now)
	if err != nil || tx.state != txChooseHandle {
		return Result{}, errLoginExpired
	}
	a := tx.pending
	key := subjectKey{a.Issuer, a.Subject}
	for _, m := range s.members {
		if m.handleNormalized == normalized {
			return Result{}, errHandleTaken // the transaction stays usable
		}
	}
	// Another tab or device may have finished first.
	if _, taken := s.identities[key]; taken {
		tx.state = txDone
		return Result{}, errIdentityInUse
	}
	if s.emailTaken(a.Email) {
		tx.state = txDone
		return Result{}, errAccountExists
	}
	m := &member{
		id: uuid.New(), handle: in.Handle, handleNormalized: normalized, displayName: name,
		email: a.Email, emailTrust: a.EmailTrust, ageConfirmedAt: now,
	}
	ident := &boundIdentity{id: uuid.New(), member: m.id, provider: a.Provider}
	s.members[m.id] = m
	s.identities[key] = ident
	s.recordProof(ident, a, now)
	sess, err := s.issue(m.id, ident.id, a, br.Refresh, now)
	if err != nil {
		return Result{}, err
	}
	tx.state, tx.pending = txDone, Assertion{}
	return Result{Step: identity.StepSignedIn, Session: sess, ReturnTo: tx.returnTo}, nil
}

func (s *Service) liveTx(binding string, now time.Time) (*transaction, error) {
	tx, ok := s.byBinding[sum(binding)]
	if !ok || tx.state == txDone || !now.Before(tx.expiresAt) {
		return nil, errLoginExpired
	}
	return tx, nil
}

func (s *Service) emailTaken(email string) bool {
	for _, m := range s.members {
		if m.email != "" && m.email == email {
			return true
		}
	}
	return false
}

func appleName(raw string) string {
	var u struct {
		Name struct {
			FirstName string `json:"firstName"`
			LastName  string `json:"lastName"`
		} `json:"name"`
	}
	if raw == "" || json.Unmarshal([]byte(raw), &u) != nil {
		return ""
	}
	return u.Name.FirstName + " " + u.Name.LastName
}
