package identity

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/store"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// rateKey is one rolling-window counter. value is the account, address or
// client key; only its keyed digest is stored.
type rateKey struct {
	action string
	value  string
	max    int
}

func (s *AuthService) rateDigest(action, value string) []byte {
	m := hmac.New(sha256.New, s.secret.Derive("throttle"))
	m.Write([]byte(action + "\x00" + value))
	return m.Sum(nil)
}

// throttle checks every key and, when all are within their limit, records
// one event per key in q. The events commit with the caller's transaction,
// so counters survive failed responses. It returns RateLimited with the
// time until the oldest event in the fullest window expires.
func (s *AuthService) throttle(ctx context.Context, q store.DBTX, now time.Time, keys ...rateKey) error {
	since := now.Add(-ThrottleWindow)
	var wait time.Duration
	for _, k := range keys {
		row, err := s.q.RateWindow(ctx, q, store.RateWindowParams{
			Action: k.action, KeyDigest: s.rateDigest(k.action, k.value), Since: since,
		})
		if err != nil {
			return err
		}
		if int(row.Events) >= k.max {
			if w := row.Oldest.Add(ThrottleWindow).Sub(now); w > wait {
				wait = w
			}
		}
	}
	if wait > 0 {
		return apperror.Throttled(wait)
	}
	for _, k := range keys {
		if err := s.q.InsertRateEvent(ctx, q, store.InsertRateEventParams{
			Action: k.action, KeyDigest: s.rateDigest(k.action, k.value), OccurredAt: now,
		}); err != nil {
			return err
		}
	}
	return nil
}
