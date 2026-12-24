package federatedtrial

import (
	"context"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// HandleEvents verifies and applies a provider notification. Unknown subjects
// and repeated deliveries succeed silently, so the endpoint reveals nothing
// about membership and a retry is harmless.
func (s *Service) HandleEvents(ctx context.Context, provider string, raw []byte) error {
	p, ok := s.providers[provider]
	if !ok {
		return errUnsupported
	}
	events, err := p.ParseEvents(ctx, raw)
	if err == identity.ErrProviderUnavailable {
		return errUnavailable // ask for redelivery
	}
	if err != nil {
		return errProofRejected
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, e := range events {
		id := provider + "|" + e.ID + "|" + string(e.Type) + "|" + e.Subject
		if e.Issuer != p.Issuer() || e.ID == "" || s.events[id] {
			continue
		}
		s.events[id] = true
		if ident, ok := s.identities[subjectKey{e.Issuer, e.Subject}]; ok {
			s.apply(ident, e)
		}
	}
	return nil
}

func (s *Service) apply(ident *boundIdentity, e Event) {
	m := s.members[ident.member]
	switch e.Type {
	case EventEmailDisabled, EventEmailEnabled:
		// Mail delivery only. Sign-in and sessions are unaffected.
		if m.email == ident.email {
			m.mailBlocked = e.Type == EventEmailDisabled
		}
		return
	case EventAccountEnabled:
		ident.disabled = false
		return
	case EventAccountDeleted:
		ident.deleted = true
	default:
		// Late delivery: a sign-in after the event already replaced the
		// authorization it talks about. Event times have whole seconds, so a
		// close call still revokes.
		if e.OccurredAt.Add(clockSkew).Before(ident.lastProofAt) {
			return
		}
		ident.disabled = e.Type == EventAccountDisabled || e.Type == EventAccountHijacked
	}
	ident.grant = ""
	// A hijacked provider account may have been used to read mail, so every
	// session of the member ends. Otherwise other methods keep working.
	whole := e.Type == EventAccountHijacked
	s.revokeWhere(func(f *family) bool {
		return f.identity == ident.id || (whole && f.member == ident.member)
	})
}
