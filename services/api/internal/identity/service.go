package identity

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"io"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/offlinegrant"
	"github.com/RenzoGT/cubecore/services/api/internal/identity/store"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
)

// Policy values from specs/authentication/README.md. Provisional for beta.
const (
	ChallengeTTL      = 300 * time.Second
	MaxCodeFailures   = 5
	ResendInterval    = 60 * time.Second
	ThrottleWindow    = 15 * time.Minute
	LoginTTL          = 10 * time.Minute
	ProofMaxAge       = 300 * time.Second
	proofFutureSkew   = 60 * time.Second
	AccessTTL         = 15 * time.Minute
	FamilyTTL         = 30 * 24 * time.Hour
	MaxLiveFamilies   = 10
	ReauthWindow      = 300 * time.Second
	OfflineNonceTTL   = 300 * time.Second
	sendsPerAccount   = 3
	sendsPerAddress   = 10
	exchangesPerAddr  = 20
	recoveryPerEmail  = 3
	recoveryPerAddr   = 10
	rateEventLifetime = 24 * time.Hour
)

// Client-facing errors. Messages are identical across causes so a response
// reveals nothing about accounts, codes or other browsers.
var (
	errProofRejected = apperror.WithReason(apperror.Unauthenticated, "PROOF_REJECTED", "sign-in could not be completed")
	errLoginExpired  = apperror.WithReason(apperror.BadUserInput, "LOGIN_EXPIRED", "the sign-in attempt expired; start again")
	errCodeRejected  = apperror.WithReason(apperror.BadUserInput, "CODE_REJECTED", "the code is invalid or expired")
	errHandleInvalid = apperror.WithReason(apperror.BadUserInput, "HANDLE_INVALID", "handles use 3 to 20 letters, digits or underscores")
	errNameInvalid   = apperror.WithReason(apperror.BadUserInput, "DISPLAY_NAME_INVALID", "display names use 1 to 50 characters")
	errAgeRequired   = apperror.WithReason(apperror.BadUserInput, "AGE_REQUIRED", "confirm that you meet the minimum age")
	errHandleTaken   = apperror.WithReason(apperror.Conflict, "HANDLE_TAKEN", "that handle is taken")
	errAccountExists = apperror.WithReason(apperror.Conflict, "ACCOUNT_EXISTS", "an account already uses this address; sign in and link this method")
	errIdentityInUse = apperror.WithReason(apperror.Conflict, "IDENTITY_IN_USE", "this sign-in method is already linked to an account")
	errReauth        = apperror.WithReason(apperror.Forbidden, "REAUTH_REQUIRED", "sign in again to continue")
	errInstallKey    = apperror.WithReason(apperror.Conflict, "INSTALLATION_KEY_MISMATCH", "this installation is enrolled with another key")
	errEnrollInvalid = apperror.WithReason(apperror.BadUserInput, "ENROLLMENT_REJECTED", "the enrollment proof is invalid or expired")
	errUnavailable   = apperror.New(apperror.Unavailable, "service temporarily unavailable")
)

// Secret is the versioned server secret behind challenge MACs, throttle
// digests and cursors. Each use derives its own key.
type Secret struct {
	Version string
	Key     []byte
}

// Derive returns a purpose-specific key.
func (s Secret) Derive(purpose string) []byte {
	m := hmac.New(sha256.New, s.Key)
	m.Write([]byte("cubecore/" + s.Version + "/" + purpose))
	return m.Sum(nil)
}

// DB is the transaction-capable handle, normally *pgxpool.Pool.
type DB interface {
	store.DBTX
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Config wires the AuthService. Secret and Grants may be nil, which keeps
// the dependent routes closed.
type Config struct {
	DB       DB
	Provider CredentialProvider
	Mailer   Mailer
	Secret   *Secret
	Grants   *GrantKeys
	Logger   *slog.Logger
	// Now and Random are injectable for deterministic tests.
	Now    func() time.Time
	Random io.Reader
}

// GrantKeys signs offline grants and lists the keys devices may trust.
type GrantKeys struct {
	Signer offlinegrant.Signer
	// Previous public keys still accepted on devices during rotation.
	Previous []offlinegrant.Key
}

// AuthService owns login transactions, challenges, sessions and offline
// enrollment.
type AuthService struct {
	db       DB
	q        *store.Queries
	provider CredentialProvider
	mailer   Mailer
	secret   *Secret
	grants   *GrantKeys
	logger   *slog.Logger
	now      func() time.Time
	random   io.Reader
}

// NewAuthService returns a service. Missing adapters default to closed.
func NewAuthService(c Config) *AuthService {
	s := &AuthService{
		db: c.DB, q: store.New(), provider: c.Provider, mailer: c.Mailer,
		secret: c.Secret, grants: c.Grants, logger: c.Logger, now: c.Now, random: c.Random,
	}
	if s.provider == nil {
		s.provider = ClosedProvider{}
	}
	if s.mailer == nil {
		s.mailer = ClosedMailer{}
	}
	if s.logger == nil {
		s.logger = slog.New(slog.DiscardHandler)
	}
	if s.now == nil {
		s.now = time.Now
	}
	if s.random == nil {
		s.random = rand.Reader
	}
	return s
}

// clock returns the current time at PostgreSQL precision.
func (s *AuthService) clock() time.Time { return s.now().UTC().Truncate(time.Microsecond) }

func (s *AuthService) newSecret() (string, error) {
	var b [32]byte
	if _, err := io.ReadFull(s.random, b[:]); err != nil {
		return "", apperror.Wrap(apperror.Internal, "internal error", err)
	}
	return base64.RawURLEncoding.EncodeToString(b[:]), nil
}

// digest hashes a high-entropy secret for storage and lookup.
func digest(secret string) []byte {
	sum := sha256.Sum256([]byte(secret))
	return sum[:]
}

// validSecret rejects values that cannot be one of our 256-bit secrets
// before any database access.
func validSecret(v string) bool {
	if len(v) != 43 {
		return false
	}
	_, err := base64.RawURLEncoding.DecodeString(v)
	return err == nil
}

func (s *AuthService) inTx(ctx context.Context, fn func(q store.DBTX) error) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return mapDB(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx); err != nil {
		return mapDB(err)
	}
	return mapDB(tx.Commit(ctx))
}

// mapDB keeps client-safe errors and classifies database failures.
func mapDB(err error) error {
	if err == nil {
		return nil
	}
	if _, ok := apperror.As(err); ok {
		return err
	}
	if database.IsUnavailable(err) {
		return apperror.Wrap(apperror.Unavailable, "service temporarily unavailable", err)
	}
	return apperror.Wrap(apperror.Internal, "internal error", err)
}

func isNoRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

// uniqueViolation returns the violated constraint name, if any.
func uniqueViolation(err error) string {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return pgErr.ConstraintName
	}
	return ""
}
