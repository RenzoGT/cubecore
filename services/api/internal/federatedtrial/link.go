package federatedtrial

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// link binds a proven identity to the member whose session started the
// transaction. A matching or different address plays no part.
func (s *Service) link(tx *transaction, a Assertion, br Browser, now time.Time) (Result, error) {
	fam, err := s.sameFamily(tx, br, now)
	if err != nil {
		return Result{}, err
	}
	key := subjectKey{a.Issuer, a.Subject}
	if ident, taken := s.identities[key]; taken {
		if ident.member != fam.member || ident.deleted {
			return Result{}, errIdentityInUse
		}
		s.recordProof(ident, a, now) // linking twice changes nothing else
		return Result{Step: StepLinked, ReturnTo: tx.returnTo}, nil
	}
	for k, other := range s.identities {
		if other.member != fam.member || other.provider != a.Provider {
			continue
		}
		if !other.deleted {
			return Result{}, errProviderLinked
		}
		delete(s.identities, k) // the old provider account no longer exists
	}
	ident := &boundIdentity{id: uuid.New(), member: fam.member, provider: a.Provider}
	s.identities[key] = ident
	s.recordProof(ident, a, now)
	return Result{Step: StepLinked, ReturnTo: tx.returnTo}, nil
}

// reauthenticate marks the current session as recently authenticated only
// when the provider shows a recent login. A silent round trip proves that a
// provider session exists, not that the person is present.
func (s *Service) reauthenticate(tx *transaction, a Assertion, br Browser, now time.Time) (Result, error) {
	fam, err := s.sameFamily(tx, br, now)
	if err != nil {
		return Result{}, err
	}
	ident, ok := s.identities[subjectKey{a.Issuer, a.Subject}]
	if !ok || ident.member != fam.member || ident.deleted {
		return Result{}, errProofRejected
	}
	s.recordProof(ident, a, now)
	if !recentLogin(a, now) {
		return Result{Step: StepReauthCode, ReturnTo: tx.returnTo}, nil
	}
	fam.reauthAt = now
	return Result{Step: StepReauthed, ReturnTo: tx.returnTo}, nil
}

// sameFamily requires the browser to still hold the session that started the
// transaction, so an account switch in between cannot redirect a link.
func (s *Service) sameFamily(tx *transaction, br Browser, now time.Time) (*family, error) {
	fam, err := s.liveFamily(br.Access, now)
	if err != nil {
		return nil, err
	}
	if fam.id != tx.family {
		return nil, errProofRejected
	}
	return fam, nil
}

func recentLogin(a Assertion, now time.Time) bool {
	return !a.ProviderAuthTime.IsZero() &&
		now.Sub(a.ProviderAuthTime) <= identity.ProofMaxAge &&
		a.ProviderAuthTime.Sub(now) <= clockSkew
}

// Unlink removes a method after a recent reauthentication. The last method
// cannot be removed. Sessions opened with it end. It reports whether the
// provider confirmed the revocation, so a caller can retry later.
func (s *Service) Unlink(ctx context.Context, br Browser, provider string) (revoked bool, err error) {
	s.mu.Lock()
	now := s.clock()
	fam, err := s.liveFamily(br.Access, now)
	if err != nil {
		s.mu.Unlock()
		return false, err
	}
	if !fam.recentlyReauthenticated(now) {
		s.mu.Unlock()
		return false, errReauth
	}
	var target subjectKey
	others := 0
	for k, i := range s.identities {
		switch {
		case i.member != fam.member:
		case i.provider == provider:
			target = k
		case !i.deleted && !i.disabled:
			others++
		}
	}
	ident := s.identities[target]
	if ident == nil {
		s.mu.Unlock()
		return false, errUnsupported
	}
	if others == 0 {
		s.mu.Unlock()
		return false, errLastMethod
	}
	delete(s.identities, target)
	s.revokeWhere(func(f *family) bool { return f.identity == ident.id })
	p := s.providers[provider]
	s.mu.Unlock()

	if ident.grant == "" || p == nil {
		return true, nil
	}
	return p.RevokeGrant(ctx, ident.grant) == nil, nil
}
