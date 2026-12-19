package identity

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"fmt"
	"log/slog"
	"math/big"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/store"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// Step names returned to the browser.
const (
	StepProof        = "PROOF"
	StepSignInCode   = "SIGN_IN_CODE"
	StepVerifyEmail  = "VERIFY_EMAIL"
	StepChooseHandle = "CHOOSE_HANDLE"
	StepSignedIn     = "SIGNED_IN"
)

// Transaction states stored in auth_transactions.state.
const (
	txStarted      = "started"
	txSignInCode   = "sign_in_code"
	txVerifyEmail  = "verify_email"
	txChooseHandle = "choose_handle"
	txCompleted    = "completed"
)

// ChallengeInfo is what the browser may know about a challenge.
type ChallengeInfo struct {
	ID                uuid.UUID
	ExpiresAt         time.Time
	ResendAvailableAt time.Time
}

// Step is the outcome of a sign-in request.
type Step struct {
	Name      string
	Challenge *ChallengeInfo
	Session   *IssuedSession
	ReturnTo  string
	ExpiresAt time.Time
}

// LoginStart is a new login transaction and its browser binding secret.
type LoginStart struct {
	Binding   string
	ExpiresAt time.Time
	ReturnTo  string
}

// Client describes the request origin for throttling. Address is the TCP
// peer; PriorRefresh is any refresh cookie the browser still carries.
type Client struct {
	Address      string
	PriorRefresh string
}

func (s *AuthService) requireSecret() error {
	if s.secret == nil {
		return errUnavailable
	}
	return nil
}

// StartLogin opens a login transaction bound to a new browser secret.
func (s *AuthService) StartLogin(ctx context.Context, returnTo string) (LoginStart, error) {
	if err := s.requireSecret(); err != nil {
		return LoginStart{}, err
	}
	binding, err := s.newSecret()
	if err != nil {
		return LoginStart{}, err
	}
	now := s.clock()
	out := LoginStart{Binding: binding, ExpiresAt: now.Add(LoginTTL), ReturnTo: SafeReturnTo(returnTo)}
	err = s.inTx(ctx, func(q store.DBTX) error {
		// Housekeeping: drop records that can no longer be used.
		if err := s.q.DeleteExpiredAuthRecords(ctx, q, now); err != nil {
			return err
		}
		if err := s.q.DeleteOldRateEvents(ctx, q, now.Add(-rateEventLifetime)); err != nil {
			return err
		}
		return s.q.CreateTransaction(ctx, q, store.CreateTransactionParams{
			ID: uuid.New(), BindingDigest: digest(binding), ReturnTo: out.ReturnTo,
			CreatedAt: now, ExpiresAt: out.ExpiresAt,
		})
	})
	return out, err
}

// lockTx loads and locks the caller's live transaction.
func (s *AuthService) lockTx(ctx context.Context, q store.DBTX, binding string, now time.Time) (store.AuthTransaction, error) {
	if !validSecret(binding) {
		return store.AuthTransaction{}, errLoginExpired
	}
	tx, err := s.q.GetTransactionForUpdate(ctx, q, digest(binding))
	if isNoRows(err) {
		return tx, errLoginExpired
	}
	if err != nil {
		return tx, err
	}
	if tx.State == txCompleted || !now.Before(tx.ExpiresAt) {
		return tx, errLoginExpired
	}
	return tx, nil
}

// pendingMail is a code to deliver after the transaction commits.
type pendingMail struct {
	msg         CodeMessage
	challengeID uuid.UUID
}

// Exchange accepts a primary proof for the caller's login transaction.
func (s *AuthService) Exchange(ctx context.Context, binding string, client Client, method Method, proof string) (Step, error) {
	if err := s.requireSecret(); err != nil {
		return Step{}, err
	}
	providerName, ok := method.provider()
	if !ok || proof == "" || len(proof) > 8192 {
		return Step{}, errProofRejected
	}
	now := s.clock()
	// Count every exchange, including failures, in its own transaction.
	if err := s.inTx(ctx, func(q store.DBTX) error {
		if _, err := s.lockTx(ctx, q, binding, now); err != nil {
			return err
		}
		return s.throttle(ctx, q, now, rateKey{"exchange:address", client.Address, exchangesPerAddr})
	}); err != nil {
		return Step{}, err
	}

	// The provider call happens outside any database transaction.
	vp, err := s.provider.VerifyProof(ctx, method, proof)
	switch {
	case err == nil:
	case err == ErrProviderUnavailable:
		return Step{}, errUnavailable
	default:
		return Step{}, errProofRejected
	}
	email, emailOK := NormalizeEmail(vp.Email)
	switch {
	case vp.Provider != providerName, vp.Issuer == "", vp.Subject == "", !emailOK:
		return Step{}, errProofRejected
	case now.Sub(vp.AuthTime) > ProofMaxAge, vp.AuthTime.Sub(now) > proofFutureSkew:
		return Step{}, errProofRejected
	case providerName == ProviderGoogle && !vp.EmailVerified:
		return Step{}, errProofRejected
	}
	authTime := vp.AuthTime.UTC().Truncate(time.Microsecond)

	var (
		step Step
		mail *pendingMail
	)
	err = s.inTx(ctx, func(q store.DBTX) error {
		tx, err := s.lockTx(ctx, q, binding, now)
		if err != nil {
			return err
		}
		useKey := store.GetProofUseParams{Issuer: vp.Issuer, Subject: vp.Subject, Provider: vp.Provider, AuthTime: authTime}
		if tx.State != txStarted {
			// Only the same authentication can resume this transaction; a
			// different proof can never promote or replace it.
			owner, err := s.q.GetProofUse(ctx, q, useKey)
			if err != nil || owner != tx.ID {
				return errProofRejected
			}
			step, err = s.currentStep(ctx, q, tx, now)
			return err
		}
		owner, err := s.q.ReserveProofUse(ctx, q, store.ReserveProofUseParams{
			Issuer: vp.Issuer, Subject: vp.Subject, Provider: vp.Provider, AuthTime: authTime,
			TransactionID: tx.ID, ExpiresAt: authTime.Add(LoginTTL),
		})
		if err != nil {
			return err
		}
		if owner != tx.ID {
			return errProofRejected // the proof belongs to another browser
		}

		ident, err := s.q.GetIdentityBySubject(ctx, q, store.GetIdentityBySubjectParams{Issuer: vp.Issuer, Subject: vp.Subject})
		switch {
		case isNoRows(err):
			// Unbound identity: start signup with an inbox check. Nothing is
			// merged by email, whatever members already use this address.
			if err := s.setProof(ctx, q, tx.ID, txVerifyEmail, vp, email, authTime, nil); err != nil {
				return err
			}
			step, mail, err = s.newChallenge(ctx, q, tx.ID, nil, PurposeSignup, email, client, now)
			if err == nil {
				step.Name = StepVerifyEmail
			}
			return err
		case err != nil:
			return err
		}
		if ident.RevokedAt != nil || ident.MemberStatus != "active" || ident.Provider != vp.Provider || ident.EmailNormalized != email {
			return errProofRejected
		}
		member := ident.MemberID
		if providerName == ProviderGoogle {
			// Trusted Google binding with an unchanged verified address.
			if err := s.setProof(ctx, q, tx.ID, txCompleted, vp, email, authTime, &member); err != nil {
				return err
			}
			if err := s.q.UpdateIdentityCredential(ctx, q, store.UpdateIdentityCredentialParams{ID: ident.ID, CredentialVersion: vp.CredentialVersion}); err != nil {
				return err
			}
			sess, err := s.issueSession(ctx, q, now, member, ident.ID, vp.CredentialVersion, authTime, client.PriorRefresh)
			if err != nil {
				return err
			}
			if err := s.q.CompleteTransaction(ctx, q, store.CompleteTransactionParams{ID: tx.ID, CompletedAt: &now}); err != nil {
				return err
			}
			step = Step{Name: StepSignedIn, Session: &sess, ReturnTo: tx.ReturnTo}
			return nil
		}
		to := email
		if ident.MemberEmail != nil {
			to = *ident.MemberEmail
		}
		if err := s.setProof(ctx, q, tx.ID, txSignInCode, vp, email, authTime, &member); err != nil {
			return err
		}
		step, mail, err = s.newChallenge(ctx, q, tx.ID, &member, PurposeSignIn, to, client, now)
		if err == nil {
			step.Name = StepSignInCode
		}
		return err
	})
	if err != nil {
		return Step{}, err
	}
	if err := s.deliver(ctx, mail); err != nil {
		return Step{}, err
	}
	return step, nil
}

func (s *AuthService) setProof(ctx context.Context, q store.DBTX, txID uuid.UUID, state string, vp VerifiedProof, email string, authTime time.Time, member *uuid.UUID) error {
	p := store.SetTransactionProofParams{
		ID: txID, State: state, ProofIssuer: &vp.Issuer, ProofSubject: &vp.Subject,
		ProofProvider: &vp.Provider, ProofEmail: &email, ProofAuthTime: &authTime,
		ProofCredential: &vp.CredentialVersion,
	}
	if member != nil {
		p.MemberID = uuid.NullUUID{UUID: *member, Valid: true}
	}
	return s.q.SetTransactionProof(ctx, q, p)
}

// currentStep describes a transaction that already accepted its proof.
func (s *AuthService) currentStep(ctx context.Context, q store.DBTX, tx store.AuthTransaction, now time.Time) (Step, error) {
	switch tx.State {
	case txChooseHandle:
		return Step{Name: StepChooseHandle}, nil
	case txSignInCode, txVerifyEmail:
		latest, err := s.q.LatestChallengeIssuedAt(ctx, q, tx.ID)
		if err != nil {
			return Step{}, err
		}
		name := StepSignInCode
		if tx.State == txVerifyEmail {
			name = StepVerifyEmail
		}
		// The challenge ID was returned when it was issued; resuming does
		// not repeat it. The browser can resend once the interval passes.
		return Step{Name: name, Challenge: &ChallengeInfo{ResendAvailableAt: latest.Add(ResendInterval)}}, nil
	}
	return Step{}, errLoginExpired
}

// newChallenge throttles, stores a new challenge and returns the code to
// mail after commit.
func (s *AuthService) newChallenge(ctx context.Context, q store.DBTX, txID uuid.UUID, member *uuid.UUID, purpose Purpose, to string, client Client, now time.Time) (Step, *pendingMail, error) {
	account := "email:" + to
	if member != nil {
		account = "member:" + member.String()
	}
	if err := s.throttle(ctx, q, now,
		rateKey{"send:account", account, sendsPerAccount},
		rateKey{"send:address", client.Address, sendsPerAddress},
	); err != nil {
		return Step{}, nil, err
	}
	if err := s.q.SupersedeTransactionChallenges(ctx, q, store.SupersedeTransactionChallengesParams{TransactionID: txID, SupersededAt: &now}); err != nil {
		return Step{}, nil, err
	}
	code, err := s.newCode()
	if err != nil {
		return Step{}, nil, err
	}
	id := uuid.New()
	p := store.CreateChallengeParams{
		ID: id, TransactionID: txID, Purpose: string(purpose),
		Mac: s.codeMAC(purpose, txID, id, code), KeyVersion: s.secret.Version,
		IssuedAt: now, ExpiresAt: now.Add(ChallengeTTL),
	}
	if member != nil {
		p.MemberID = uuid.NullUUID{UUID: *member, Valid: true}
	}
	if err := s.q.CreateChallenge(ctx, q, p); err != nil {
		return Step{}, nil, err
	}
	info := &ChallengeInfo{ID: id, ExpiresAt: p.ExpiresAt, ResendAvailableAt: now.Add(ResendInterval)}
	return Step{Challenge: info}, &pendingMail{
		msg:         CodeMessage{To: to, Purpose: purpose, Code: code, ExpiresAt: p.ExpiresAt},
		challengeID: id,
	}, nil
}

// deliver sends a committed challenge. On failure the challenge is
// superseded so no undeliverable code stays valid, and the caller gets
// UNAVAILABLE. Nothing about the message is logged.
func (s *AuthService) deliver(ctx context.Context, m *pendingMail) error {
	if m == nil {
		return nil
	}
	if err := s.mailer.SendCode(ctx, m.msg); err != nil {
		now := s.clock()
		_ = s.inTx(context.WithoutCancel(ctx), func(q store.DBTX) error {
			return s.q.SupersedeChallenge(ctx, q, store.SupersedeChallengeParams{ID: m.challengeID, SupersededAt: &now})
		})
		s.logger.WarnContext(ctx, "challenge delivery failed", slog.String("purpose", string(m.msg.Purpose)))
		return errUnavailable
	}
	return nil
}

func (s *AuthService) newCode() (string, error) {
	n, err := rand.Int(s.random, big.NewInt(1_000_000))
	if err != nil {
		return "", apperror.Wrap(apperror.Internal, "internal error", err)
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func (s *AuthService) codeMAC(purpose Purpose, txID, challengeID uuid.UUID, code string) []byte {
	m := hmac.New(sha256.New, s.secret.Derive("challenge"))
	fmt.Fprintf(m, "%s|%s|%s|%s", purpose, txID, challengeID, code)
	return m.Sum(nil)
}

// Resend replaces the transaction's challenge with a new code. It needs no
// challenge ID, so a browser whose first delivery failed can still recover.
func (s *AuthService) Resend(ctx context.Context, binding string, client Client) (Step, error) {
	if err := s.requireSecret(); err != nil {
		return Step{}, err
	}
	now := s.clock()
	var (
		step Step
		mail *pendingMail
	)
	err := s.inTx(ctx, func(q store.DBTX) error {
		tx, err := s.lockTx(ctx, q, binding, now)
		if err != nil {
			return err
		}
		var purpose Purpose
		var member *uuid.UUID
		var to string
		switch tx.State {
		case txSignInCode:
			purpose, member = PurposeSignIn, &tx.MemberID.UUID
			st, err := s.q.GetMemberStatus(ctx, q, tx.MemberID.UUID)
			if err != nil || st.Status != "active" {
				return errLoginExpired
			}
			to = *tx.ProofEmail
			if st.EmailNormalized != nil {
				to = *st.EmailNormalized
			}
		case txVerifyEmail:
			purpose, to = PurposeSignup, *tx.ProofEmail
		default:
			return errLoginExpired
		}
		latest, err := s.q.LatestChallengeIssuedAt(ctx, q, tx.ID)
		if err != nil {
			return err
		}
		if wait := latest.Add(ResendInterval).Sub(now); wait > 0 {
			return apperror.Throttled(wait)
		}
		step, mail, err = s.newChallenge(ctx, q, tx.ID, member, purpose, to, client, now)
		if err == nil {
			step.Name = StepSignInCode
			if purpose == PurposeSignup {
				step.Name = StepVerifyEmail
			}
		}
		return err
	})
	if err != nil {
		return Step{}, err
	}
	if err := s.deliver(ctx, mail); err != nil {
		return Step{}, err
	}
	return step, nil
}

// redeem checks a code inside q with the challenge locked. On a wrong code
// it returns errWrongCode; the caller records the failure in the same
// transaction and commits it before answering, so the counter survives the
// rejected response and parallel guesses serialize on the row lock.
func (s *AuthService) redeem(ctx context.Context, q store.DBTX, tx store.AuthTransaction, purpose Purpose, challengeID uuid.UUID, code string, now time.Time) (store.AuthChallenge, error) {
	ch, err := s.q.GetChallengeForUpdate(ctx, q, challengeID)
	if isNoRows(err) {
		return ch, errCodeRejected
	}
	if err != nil {
		return ch, err
	}
	if ch.TransactionID != tx.ID || ch.Purpose != string(purpose) || ch.ConsumedAt != nil ||
		ch.SupersededAt != nil || !now.Before(ch.ExpiresAt) || ch.FailedAttempts >= MaxCodeFailures ||
		ch.KeyVersion != s.secret.Version {
		return ch, errCodeRejected
	}
	if len(code) != 6 || subtle.ConstantTimeCompare(ch.Mac, s.codeMAC(purpose, tx.ID, ch.ID, code)) != 1 {
		return ch, errWrongCode
	}
	return ch, s.q.ConsumeChallenge(ctx, q, store.ConsumeChallengeParams{ID: ch.ID, ConsumedAt: &now})
}

// errWrongCode marks a guess to count; callers answer errCodeRejected.
var errWrongCode = apperror.WithReason(apperror.BadUserInput, "CODE_REJECTED", "the code is invalid or expired")

// VerifySignIn redeems a sign-in code and issues exactly one session.
func (s *AuthService) VerifySignIn(ctx context.Context, binding string, client Client, challengeID uuid.UUID, code string) (Step, error) {
	if err := s.requireSecret(); err != nil {
		return Step{}, err
	}
	now := s.clock()
	var (
		step  Step
		wrong bool
	)
	err := s.inTx(ctx, func(q store.DBTX) error {
		tx, err := s.lockTx(ctx, q, binding, now)
		if err != nil {
			return err
		}
		if tx.State != txSignInCode || !tx.MemberID.Valid {
			return errCodeRejected
		}
		if _, err := s.redeem(ctx, q, tx, PurposeSignIn, challengeID, code, now); err == errWrongCode {
			wrong = true
			return s.q.RecordChallengeFailure(ctx, q, challengeID)
		} else if err != nil {
			return err
		}
		// Recheck account state before completing the pending login.
		ident, err := s.q.GetIdentityBySubject(ctx, q, store.GetIdentityBySubjectParams{Issuer: *tx.ProofIssuer, Subject: *tx.ProofSubject})
		if err != nil || ident.MemberID != tx.MemberID.UUID || ident.RevokedAt != nil || ident.MemberStatus != "active" {
			return errProofRejected
		}
		if err := s.q.UpdateIdentityCredential(ctx, q, store.UpdateIdentityCredentialParams{ID: ident.ID, CredentialVersion: *tx.ProofCredential}); err != nil {
			return err
		}
		sess, err := s.issueSession(ctx, q, now, ident.MemberID, ident.ID, *tx.ProofCredential, *tx.ProofAuthTime, client.PriorRefresh)
		if err != nil {
			return err
		}
		if err := s.q.CompleteTransaction(ctx, q, store.CompleteTransactionParams{ID: tx.ID, CompletedAt: &now}); err != nil {
			return err
		}
		step = Step{Name: StepSignedIn, Session: &sess, ReturnTo: tx.ReturnTo}
		return nil
	})
	if err == nil && wrong {
		return Step{}, errCodeRejected
	}
	return step, err
}

// VerifySignup redeems a signup code, proving inbox ownership.
func (s *AuthService) VerifySignup(ctx context.Context, binding string, challengeID uuid.UUID, code string) (Step, error) {
	if err := s.requireSecret(); err != nil {
		return Step{}, err
	}
	now := s.clock()
	var (
		step   Step
		exists bool
		wrong  bool
	)
	err := s.inTx(ctx, func(q store.DBTX) error {
		tx, err := s.lockTx(ctx, q, binding, now)
		if err != nil {
			return err
		}
		if tx.State != txVerifyEmail {
			return errCodeRejected
		}
		if _, err := s.redeem(ctx, q, tx, PurposeSignup, challengeID, code, now); err == errWrongCode {
			wrong = true
			return s.q.RecordChallengeFailure(ctx, q, challengeID)
		} else if err != nil {
			return err
		}
		exists, err = s.q.MemberEmailExists(ctx, q, tx.ProofEmail)
		if err != nil {
			return err
		}
		if exists {
			// Disclosed only to someone who just proved control of the inbox.
			return s.q.CompleteTransaction(ctx, q, store.CompleteTransactionParams{ID: tx.ID, CompletedAt: &now})
		}
		step = Step{Name: StepChooseHandle}
		return s.q.SetTransactionState(ctx, q, store.SetTransactionStateParams{ID: tx.ID, State: txChooseHandle})
	})
	if err == nil && wrong {
		return Step{}, errCodeRejected
	}
	if err == nil && exists {
		return Step{}, errAccountExists
	}
	return step, err
}

// SignupInput is the profile chosen at the end of signup.
type SignupInput struct {
	Handle       string
	DisplayName  string
	AgeConfirmed bool
}

// CompleteSignup atomically creates the member, its profile defaults, the
// bound identity and the first session (AUTH-01, PROFILE-01).
func (s *AuthService) CompleteSignup(ctx context.Context, binding string, client Client, in SignupInput) (Step, error) {
	if err := s.requireSecret(); err != nil {
		return Step{}, err
	}
	normalized, ok := NormalizeHandle(in.Handle)
	if !ok {
		return Step{}, errHandleInvalid
	}
	name, ok := CleanDisplayName(in.DisplayName)
	if !ok {
		return Step{}, errNameInvalid
	}
	if !in.AgeConfirmed {
		return Step{}, errAgeRequired
	}
	now := s.clock()
	var step Step
	err := s.inTx(ctx, func(q store.DBTX) error {
		tx, err := s.lockTx(ctx, q, binding, now)
		if err != nil {
			return err
		}
		if tx.State != txChooseHandle {
			return errLoginExpired
		}
		member, identity := uuid.New(), uuid.New()
		if err := s.q.InsertMember(ctx, q, store.InsertMemberParams{
			ID: member, Handle: in.Handle, HandleNormalized: normalized, DisplayName: name,
			EmailNormalized: tx.ProofEmail, AgeConfirmedAt: &now, CreatedAt: now,
		}); err != nil {
			return err
		}
		if err := s.q.InsertIdentity(ctx, q, store.InsertIdentityParams{
			ID: identity, MemberID: member, Issuer: *tx.ProofIssuer, Subject: *tx.ProofSubject,
			Provider: *tx.ProofProvider, EmailNormalized: *tx.ProofEmail,
			CredentialVersion: *tx.ProofCredential, LinkedAt: now,
		}); err != nil {
			return err
		}
		sess, err := s.issueSession(ctx, q, now, member, identity, *tx.ProofCredential, *tx.ProofAuthTime, client.PriorRefresh)
		if err != nil {
			return err
		}
		if err := s.q.CompleteTransaction(ctx, q, store.CompleteTransactionParams{ID: tx.ID, CompletedAt: &now}); err != nil {
			return err
		}
		step = Step{Name: StepSignedIn, Session: &sess, ReturnTo: tx.ReturnTo}
		return nil
	})
	switch uniqueViolation(unwrapCause(err)) {
	case "":
	case "members_handle_normalized_key":
		return Step{}, errHandleTaken
	case "members_email_normalized_key":
		return Step{}, errAccountExists
	case "auth_identities_issuer_subject_key":
		return Step{}, errIdentityInUse
	}
	return step, err
}

func unwrapCause(err error) error {
	if appErr, ok := apperror.As(err); ok && appErr.Unwrap() != nil {
		return appErr.Unwrap()
	}
	return err
}

// Recovery asks the provider to send a reset link. The result is the same
// for every address, throttled or not.
func (s *AuthService) Recovery(ctx context.Context, client Client, email string) {
	if s.secret == nil {
		return
	}
	normalized, ok := NormalizeEmail(email)
	if !ok {
		return
	}
	now := s.clock()
	err := s.inTx(ctx, func(q store.DBTX) error {
		return s.throttle(ctx, q, now,
			rateKey{"recovery:email", normalized, recoveryPerEmail},
			rateKey{"recovery:address", client.Address, recoveryPerAddr},
		)
	})
	if err != nil {
		return
	}
	if err := s.provider.SendPasswordReset(ctx, normalized); err != nil {
		s.logger.WarnContext(ctx, "recovery request not forwarded", slog.String("cause", "provider"))
	}
}
