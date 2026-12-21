package identity

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/store"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// IssuedSession carries new cookie secrets. The secrets exist in clear
// only in this value and the Set-Cookie headers.
type IssuedSession struct {
	MemberID         uuid.UUID
	AccessSecret     string
	RefreshSecret    string
	AccessExpiresAt  time.Time
	RefreshExpiresAt time.Time
}

// ErrInvalidSession reports a presented session secret that is malformed,
// expired, revoked or replayed. The gate answers HTTP 401.
var ErrInvalidSession = apperror.New(apperror.Unauthenticated, "authentication required")

// issueSession creates a family with its first access and refresh secrets
// inside q. A refresh cookie left by a previous account on this browser is
// revoked (account switch), and the member keeps at most MaxLiveFamilies.
func (s *AuthService) issueSession(ctx context.Context, q store.DBTX, now time.Time, member, identity uuid.UUID, credential string, authTime time.Time, priorRefresh string) (IssuedSession, error) {
	if validSecret(priorRefresh) {
		if prior, err := s.q.GetRefreshSecret(ctx, q, digest(priorRefresh)); err == nil {
			if err := s.revokeFamily(ctx, q, prior.FamilyID, now, "replaced"); err != nil {
				return IssuedSession{}, err
			}
		} else if !isNoRows(err) {
			return IssuedSession{}, err
		}
	}
	live, err := s.q.LiveFamiliesOldestFirst(ctx, q, store.LiveFamiliesOldestFirstParams{MemberID: member, AbsoluteExpiresAt: now})
	if err != nil {
		return IssuedSession{}, err
	}
	for i := 0; i <= len(live)-MaxLiveFamilies; i++ {
		if err := s.revokeFamily(ctx, q, live[i], now, "limit"); err != nil {
			return IssuedSession{}, err
		}
	}
	family := uuid.New()
	expires := now.Add(FamilyTTL)
	if err := s.q.CreateFamily(ctx, q, store.CreateFamilyParams{
		ID: family, MemberID: member, IdentityID: identity, CredentialVersion: credential,
		AuthenticatedAt: authTime, CreatedAt: now, AbsoluteExpiresAt: expires,
	}); err != nil {
		return IssuedSession{}, err
	}
	return s.writeSecrets(ctx, q, now, member, family, 0, expires)
}

func (s *AuthService) writeSecrets(ctx context.Context, q store.DBTX, now time.Time, member, family uuid.UUID, generation int32, familyExpiry time.Time) (IssuedSession, error) {
	access, err := s.newSecret()
	if err != nil {
		return IssuedSession{}, err
	}
	refresh, err := s.newSecret()
	if err != nil {
		return IssuedSession{}, err
	}
	accessExpiry := now.Add(AccessTTL)
	if familyExpiry.Before(accessExpiry) {
		accessExpiry = familyExpiry
	}
	if err := s.q.InsertAccessSecret(ctx, q, store.InsertAccessSecretParams{
		Digest: digest(access), FamilyID: family, CreatedAt: now, ExpiresAt: accessExpiry,
	}); err != nil {
		return IssuedSession{}, err
	}
	if err := s.q.InsertRefreshSecret(ctx, q, store.InsertRefreshSecretParams{
		Digest: digest(refresh), FamilyID: family, Generation: generation, CreatedAt: now,
	}); err != nil {
		return IssuedSession{}, err
	}
	return IssuedSession{
		MemberID: member, AccessSecret: access, RefreshSecret: refresh,
		AccessExpiresAt: accessExpiry, RefreshExpiresAt: familyExpiry,
	}, nil
}

func (s *AuthService) revokeFamily(ctx context.Context, q store.DBTX, family uuid.UUID, now time.Time, reason string) error {
	if err := s.q.RevokeFamily(ctx, q, store.RevokeFamilyParams{ID: family, RevokedAt: &now, RevokeReason: &reason}); err != nil {
		return err
	}
	return s.q.RevokeFamilyInstallations(ctx, q, store.RevokeFamilyInstallationsParams{FamilyID: family, RevokedAt: &now})
}

// Authenticate resolves an access secret to a principal. Every request
// rechecks the secret, the family and the member status.
func (s *AuthService) Authenticate(ctx context.Context, accessSecret string) (Principal, error) {
	if !validSecret(accessSecret) {
		return Principal{}, ErrInvalidSession
	}
	accessDigest := digest(accessSecret)
	row, err := s.q.AuthenticateAccess(ctx, s.db, store.AuthenticateAccessParams{Digest: accessDigest, ExpiresAt: s.clock()})
	if isNoRows(err) {
		return Principal{}, ErrInvalidSession
	}
	if err != nil {
		return Principal{}, mapDB(err)
	}
	return Principal{MemberID: row.MemberID, FamilyID: row.FamilyID, AccessDigest: [32]byte(accessDigest)}, nil
}

// Refresh rotates the family of refreshSecret. A spent secret revokes the
// whole family. The provider is asked for the identity's state first; a
// disabled, deleted or changed credential revokes sessions, and an
// unreachable provider fails closed.
func (s *AuthService) Refresh(ctx context.Context, refreshSecret string) (IssuedSession, error) {
	if !validSecret(refreshSecret) {
		return IssuedSession{}, ErrInvalidSession
	}
	fam, err := s.q.GetRefreshFamily(ctx, s.db, digest(refreshSecret))
	if isNoRows(err) {
		return IssuedSession{}, ErrInvalidSession
	}
	if err != nil {
		return IssuedSession{}, mapDB(err)
	}
	state, err := s.provider.IdentityState(ctx, fam.Issuer, fam.Subject)
	if err != nil {
		return IssuedSession{}, errUnavailable
	}
	now := s.clock()
	if !state.Exists || state.Disabled {
		if err := s.revokeMember(ctx, fam.MemberID, now, "provider_disabled"); err != nil {
			return IssuedSession{}, err
		}
		return IssuedSession{}, ErrInvalidSession
	}
	if state.CredentialVersion != fam.CredentialVersion {
		err := s.inTx(ctx, func(q store.DBTX) error {
			if err := s.q.RevokeStaleCredentialFamilies(ctx, q, store.RevokeStaleCredentialFamiliesParams{
				IdentityID: fam.IdentityID, CredentialVersion: state.CredentialVersion, RevokedAt: &now,
			}); err != nil {
				return err
			}
			return s.q.SupersedeMemberChallenges(ctx, q, store.SupersedeMemberChallengesParams{MemberID: uuid.NullUUID{UUID: fam.MemberID, Valid: true}, SupersededAt: &now})
		})
		if err != nil {
			return IssuedSession{}, err
		}
		return IssuedSession{}, ErrInvalidSession
	}

	var (
		out    IssuedSession
		denied bool
	)
	err = s.inTx(ctx, func(q store.DBTX) error {
		f, err := s.q.LockFamily(ctx, q, fam.FamilyID)
		if err != nil {
			return err
		}
		if f.RevokedAt != nil || !now.Before(f.AbsoluteExpiresAt) {
			denied = true
			return nil
		}
		if f.MemberStatus != "active" {
			denied = true
			return s.revokeFamily(ctx, q, f.ID, now, "suspended")
		}
		r, err := s.q.GetRefreshSecret(ctx, q, digest(refreshSecret))
		if err != nil {
			return err
		}
		if r.UsedAt != nil {
			// Replay of a spent secret: revoke the family and everything in it.
			denied = true
			if err := s.revokeFamily(ctx, q, f.ID, now, "refresh_replay"); err != nil {
				return err
			}
			return s.q.RevokeFamilyAccess(ctx, q, store.RevokeFamilyAccessParams{FamilyID: f.ID, RevokedAt: &now})
		}
		if err := s.q.MarkRefreshUsed(ctx, q, store.MarkRefreshUsedParams{Digest: r.Digest, UsedAt: &now}); err != nil {
			return err
		}
		if err := s.q.RevokeFamilyAccess(ctx, q, store.RevokeFamilyAccessParams{FamilyID: f.ID, RevokedAt: &now}); err != nil {
			return err
		}
		gen, err := s.q.IncrementRotation(ctx, q, f.ID)
		if err != nil {
			return err
		}
		out, err = s.writeSecrets(ctx, q, now, f.MemberID, f.ID, gen, f.AbsoluteExpiresAt)
		return err
	})
	if err != nil {
		return IssuedSession{}, err
	}
	if denied {
		return IssuedSession{}, ErrInvalidSession
	}
	return out, nil
}

func (s *AuthService) revokeMember(ctx context.Context, member uuid.UUID, now time.Time, reason string) error {
	return s.inTx(ctx, func(q store.DBTX) error {
		if err := s.q.RevokeMemberFamilies(ctx, q, store.RevokeMemberFamiliesParams{MemberID: member, RevokedAt: &now, RevokeReason: &reason}); err != nil {
			return err
		}
		if err := s.q.RevokeMemberInstallations(ctx, q, store.RevokeMemberInstallationsParams{MemberID: member, RevokedAt: &now}); err != nil {
			return err
		}
		return s.q.SupersedeMemberChallenges(ctx, q, store.SupersedeMemberChallengesParams{MemberID: uuid.NullUUID{UUID: member, Valid: true}, SupersededAt: &now})
	})
}

// Logout revokes the family behind the presented cookies and its offline
// installations. Unknown or missing cookies are not an error.
func (s *AuthService) Logout(ctx context.Context, accessSecret, refreshSecret string) error {
	now := s.clock()
	return s.inTx(ctx, func(q store.DBTX) error {
		families := map[uuid.UUID]bool{}
		if validSecret(refreshSecret) {
			if r, err := s.q.GetRefreshSecret(ctx, q, digest(refreshSecret)); err == nil {
				families[r.FamilyID] = true
			} else if !isNoRows(err) {
				return err
			}
		}
		if validSecret(accessSecret) {
			if f, err := s.q.GetFamilyByAccess(ctx, q, digest(accessSecret)); err == nil {
				families[f] = true
			} else if !isNoRows(err) {
				return err
			}
		}
		for f := range families {
			if err := s.revokeFamily(ctx, q, f, now, "logout"); err != nil {
				return err
			}
			if err := s.q.RevokeFamilyAccess(ctx, q, store.RevokeFamilyAccessParams{FamilyID: f, RevokedAt: &now}); err != nil {
				return err
			}
		}
		return nil
	})
}

// LinkGoogle binds a freshly proven Google subject to the signed-in member.
// It requires a primary sign-in within ReauthWindow and never matches by
// email (AUTH-04).
func (s *AuthService) LinkGoogle(ctx context.Context, p Principal, proof string) error {
	if err := s.requireSecret(); err != nil {
		return err
	}
	now := s.clock()
	fam, err := s.q.LockFamily(ctx, s.db, p.FamilyID)
	if err != nil {
		return mapDB(err)
	}
	if now.Sub(fam.AuthenticatedAt) > ReauthWindow {
		return errReauth
	}
	vp, err := s.provider.VerifyProof(ctx, MethodGoogle, proof)
	switch {
	case err == ErrProviderUnavailable:
		return errUnavailable
	case err != nil, vp.Provider != ProviderGoogle, !vp.EmailVerified, vp.Subject == "", vp.Issuer == "",
		now.Sub(vp.AuthTime) > ProofMaxAge, vp.AuthTime.Sub(now) > proofFutureSkew:
		return errProofRejected
	}
	email, ok := NormalizeEmail(vp.Email)
	if !ok {
		return errProofRejected
	}
	err = s.inTx(ctx, func(q store.DBTX) error {
		f, err := s.q.LockFamily(ctx, q, p.FamilyID)
		if err != nil {
			return err
		}
		if f.RevokedAt != nil || f.MemberStatus != "active" || f.MemberID != p.MemberID {
			return ErrUnauthenticated
		}
		return s.q.InsertIdentity(ctx, q, store.InsertIdentityParams{
			ID: uuid.New(), MemberID: p.MemberID, Issuer: vp.Issuer, Subject: vp.Subject,
			Provider: ProviderGoogle, EmailNormalized: email, CredentialVersion: vp.CredentialVersion, LinkedAt: now,
		})
	})
	if uniqueViolation(unwrapCause(err)) == "auth_identities_issuer_subject_key" {
		return errIdentityInUse
	}
	return err
}
