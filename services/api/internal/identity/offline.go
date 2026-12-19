package identity

import (
	"context"
	"encoding/base64"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/offlinegrant"
	"github.com/RenzoGT/cubecore/services/api/internal/identity/store"
)

// OfflineNonce is a one-use enrollment challenge for an installation.
type OfflineNonce struct {
	Nonce     string
	ExpiresAt time.Time
}

// NewOfflineNonce issues an enrollment nonce bound to the session family.
func (s *AuthService) NewOfflineNonce(ctx context.Context, p Principal) (OfflineNonce, error) {
	if s.grants == nil {
		return OfflineNonce{}, errUnavailable
	}
	nonce, err := s.newSecret()
	if err != nil {
		return OfflineNonce{}, err
	}
	now := s.clock()
	out := OfflineNonce{Nonce: nonce, ExpiresAt: now.Add(OfflineNonceTTL)}
	err = s.inTx(ctx, func(q store.DBTX) error {
		return s.q.InsertOfflineNonce(ctx, q, store.InsertOfflineNonceParams{
			Digest: digest(nonce), MemberID: p.MemberID, FamilyID: p.FamilyID, ExpiresAt: out.ExpiresAt,
		})
	})
	return out, err
}

// EnrollmentRequest is an installation's explicit enrollment.
type EnrollmentRequest struct {
	InstallationID uuid.UUID
	PublicKey      offlinegrant.JWK
	Nonce          string
	// Signature is base64url ES256 over offlinegrant.EnrollmentMessage.
	Signature string
}

// OfflineGrant is a signed grant for one installation.
type OfflineGrant struct {
	Grant     string
	KeyID     string
	ExpiresAt time.Time
}

// EnrollOffline verifies the installation's proof of possession, records the
// installation and signs a grant that expires at the earlier of seven days
// and the family's absolute expiry. Only an active online session reaches
// this method; the grant itself is never accepted by any endpoint.
func (s *AuthService) EnrollOffline(ctx context.Context, p Principal, req EnrollmentRequest) (OfflineGrant, error) {
	if s.grants == nil {
		return OfflineGrant{}, errUnavailable
	}
	pub, err := offlinegrant.ParseJWK(req.PublicKey)
	if err != nil || !validSecret(req.Nonce) || req.InstallationID == uuid.Nil {
		return OfflineGrant{}, errEnrollInvalid
	}
	jkt := offlinegrant.Thumbprint(pub)
	sig, err := base64.RawURLEncoding.DecodeString(req.Signature)
	if err != nil || !offlinegrant.VerifyES256(pub, offlinegrant.EnrollmentMessage(req.Nonce, req.InstallationID.String(), p.MemberID.String(), jkt), sig) {
		return OfflineGrant{}, errEnrollInvalid
	}
	now := s.clock()
	var out OfflineGrant
	err = s.inTx(ctx, func(q store.DBTX) error {
		f, err := s.q.LockFamily(ctx, q, p.FamilyID)
		if err != nil {
			return err
		}
		if f.RevokedAt != nil || !now.Before(f.AbsoluteExpiresAt) || f.MemberStatus != "active" || f.MemberID != p.MemberID {
			return ErrUnauthenticated
		}
		if _, err := s.q.ConsumeOfflineNonce(ctx, q, store.ConsumeOfflineNonceParams{
			Digest: digest(req.Nonce), MemberID: p.MemberID, FamilyID: p.FamilyID, UsedAt: &now,
		}); isNoRows(err) {
			return errEnrollInvalid
		} else if err != nil {
			return err
		}
		inst, err := s.q.GetInstallationForUpdate(ctx, q, req.InstallationID)
		switch {
		case isNoRows(err):
			err = s.q.InsertInstallation(ctx, q, store.InsertInstallationParams{
				ID: req.InstallationID, MemberID: p.MemberID, FamilyID: p.FamilyID, KeyThumbprint: jkt, EnrolledAt: now,
			})
		case err != nil:
		case inst.MemberID != p.MemberID || inst.KeyThumbprint != jkt:
			return errInstallKey
		default:
			err = s.q.RenewInstallation(ctx, q, store.RenewInstallationParams{ID: inst.ID, FamilyID: p.FamilyID, LastGrantAt: now})
		}
		if err != nil {
			return err
		}
		claims := offlinegrant.NewClaims(p.MemberID.String(), req.InstallationID.String(), jkt, uuid.NewString(), now, f.AbsoluteExpiresAt)
		grant, err := s.grants.Signer.Sign(claims)
		if err != nil {
			return err
		}
		out = OfflineGrant{Grant: grant, KeyID: s.grants.Signer.KeyID, ExpiresAt: time.Unix(claims.Exp, 0).UTC()}
		return nil
	})
	return out, err
}

// OfflineKeys returns the allowlisted verification keys, current first.
func (s *AuthService) OfflineKeys() []offlinegrant.JWK {
	if s.grants == nil {
		return []offlinegrant.JWK{}
	}
	keys := []offlinegrant.JWK{offlinegrant.PublicJWK(s.grants.Signer.KeyID, &s.grants.Signer.Key.PublicKey)}
	for _, k := range s.grants.Previous {
		keys = append(keys, offlinegrant.PublicJWK(k.KeyID, k.Public))
	}
	return keys
}
