package federatedtrial

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// The session model below repeats the BE2 rules in memory: opaque secrets,
// digests at rest, single-use refresh and family revocation. It exists so the
// trial can exercise revocation and account switching. It is not a
// replacement for identity.AuthService.

type family struct {
	id       uuid.UUID
	member   uuid.UUID
	identity uuid.UUID
	// reauthAt is the last time a recent login was proven. Zero when the
	// session came from a silent provider round trip.
	reauthAt  time.Time
	expiresAt time.Time
	revoked   bool
}

func (f *family) recentlyReauthenticated(now time.Time) bool {
	return !f.reauthAt.IsZero() && now.Sub(f.reauthAt) <= identity.ReauthWindow
}

type accessSecret struct {
	family    *family
	expiresAt time.Time
	revoked   bool
}

type refreshSecret struct {
	family *family
	used   bool
}

// issue starts a session family. A refresh cookie left by another session on
// this browser is revoked, which makes an account switch complete.
func (s *Service) issue(m, ident uuid.UUID, a Assertion, priorRefresh string, now time.Time) (*identity.IssuedSession, error) {
	f := &family{id: uuid.New(), member: m, identity: ident, expiresAt: now.Add(identity.FamilyTTL)}
	if recentLogin(a, now) {
		f.reauthAt = now
	}
	sess, err := s.writeSecrets(f, now)
	if err != nil {
		return nil, err
	}
	if prior, ok := s.refresh[sum(priorRefresh)]; ok {
		prior.family.revoked = true
	}
	s.families[f.id] = f
	return sess, nil
}

func (s *Service) writeSecrets(f *family, now time.Time) (*identity.IssuedSession, error) {
	access, err := s.newSecret()
	if err != nil {
		return nil, err
	}
	refresh, err := s.newSecret()
	if err != nil {
		return nil, err
	}
	exp := now.Add(identity.AccessTTL)
	if f.expiresAt.Before(exp) {
		exp = f.expiresAt
	}
	s.access[sum(access)] = &accessSecret{family: f, expiresAt: exp}
	s.refresh[sum(refresh)] = &refreshSecret{family: f}
	return &identity.IssuedSession{
		MemberID: f.member, AccessSecret: access, RefreshSecret: refresh,
		AccessExpiresAt: exp, RefreshExpiresAt: f.expiresAt,
	}, nil
}

func (s *Service) liveFamily(access string, now time.Time) (*family, error) {
	a, ok := s.access[sum(access)]
	if !ok || a.revoked || !now.Before(a.expiresAt) || !s.usable(a.family, now) {
		return nil, errNoSession
	}
	return a.family, nil
}

func (s *Service) usable(f *family, now time.Time) bool {
	return !f.revoked && now.Before(f.expiresAt) && !s.members[f.member].suspended
}

// Authenticate resolves an access secret to a member.
func (s *Service) Authenticate(access string) (uuid.UUID, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	f, err := s.liveFamily(access, s.clock())
	if err != nil {
		return uuid.Nil, err
	}
	return f.member, nil
}

// Refresh rotates a session. A spent secret revokes the family. When the
// identity has a stored grant older than GrantCheckInterval, the provider is
// asked first and an outage fails closed.
func (s *Service) Refresh(ctx context.Context, secret string) (*identity.IssuedSession, error) {
	s.mu.Lock()
	f, ident, err := s.renewable(secret)
	if err != nil {
		s.mu.Unlock()
		return nil, err
	}
	if ident.grant != "" && s.clock().Sub(ident.checkedAt) >= GrantCheckInterval {
		p, grant := s.providers[ident.provider], ident.grant
		s.mu.Unlock()
		err := p.CheckGrant(ctx, grant)
		s.mu.Lock()
		switch {
		case err == ErrGrantRevoked:
			if ident.grant == grant { // unless a new sign-in replaced it meanwhile
				ident.grant = ""
				s.revokeWhere(func(f *family) bool { return f.identity == ident.id })
			}
			s.mu.Unlock()
			return nil, errNoSession
		case err != nil:
			s.mu.Unlock()
			return nil, errUnavailable
		}
		ident.checkedAt = s.clock()
		// State may have changed while the lock was released.
		if f, _, err = s.renewable(secret); err != nil {
			s.mu.Unlock()
			return nil, err
		}
	}
	defer s.mu.Unlock()
	s.refresh[sum(secret)].used = true
	for _, a := range s.access {
		if a.family == f {
			a.revoked = true
		}
	}
	return s.writeSecrets(f, s.clock())
}

func (s *Service) renewable(secret string) (*family, *boundIdentity, error) {
	r, ok := s.refresh[sum(secret)]
	if !ok {
		return nil, nil, errNoSession
	}
	if r.used {
		r.family.revoked = true
		return nil, nil, errNoSession
	}
	if !s.usable(r.family, s.clock()) {
		return nil, nil, errNoSession
	}
	for _, i := range s.identities {
		if i.id == r.family.identity && !i.deleted && !i.disabled {
			return r.family, i, nil
		}
	}
	return nil, nil, errNoSession
}

// Logout ends the family behind either cookie.
func (s *Service) Logout(br Browser) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if a, ok := s.access[sum(br.Access)]; ok {
		a.family.revoked = true
	}
	if r, ok := s.refresh[sum(br.Refresh)]; ok {
		r.family.revoked = true
	}
}

func (s *Service) revokeWhere(match func(*family) bool) {
	for _, f := range s.families {
		if match(f) {
			f.revoked = true
		}
	}
}
