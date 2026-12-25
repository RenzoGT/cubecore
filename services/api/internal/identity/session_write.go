package identity

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// LockActiveSession checks the exact access cookie in the write transaction.
// Revocation and rotation take conflicting locks on the family or cookie.
func LockActiveSession(ctx context.Context, tx pgx.Tx, actor Principal, now time.Time) error {
	var id uuid.UUID
	err := tx.QueryRow(ctx, `
		SELECT f.id FROM session_families f
		JOIN session_access_secrets a ON a.family_id = f.id
		JOIN members m ON m.id = f.member_id
		WHERE f.id = $1 AND f.member_id = $2 AND a.digest = $3
		  AND f.revoked_at IS NULL AND f.absolute_expires_at > $4
		  AND a.revoked_at IS NULL AND a.expires_at > $4 AND m.status = 'active'
		FOR SHARE OF f, a
	`, actor.FamilyID, actor.MemberID, actor.AccessDigest[:], now).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrUnauthenticated
	}
	return err
}
