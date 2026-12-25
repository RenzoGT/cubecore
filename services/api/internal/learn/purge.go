package learn

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

const ReceiptRetention = 30 * 24 * time.Hour
const ReceiptPurgeBatch = 1000

// PurgeReceipts deletes one bounded batch. Progress revisions are retained so
// an old operation without its receipt still has a stale expected revision.
func PurgeReceipts(ctx context.Context, db interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}, now time.Time) (int64, error) {
	tag, err := db.Exec(ctx, `
		WITH expired AS (
		    SELECT member_id, operation_id FROM learn_receipts WHERE created_at < $1
		    ORDER BY created_at LIMIT $2
		)
		DELETE FROM learn_receipts r USING expired e
		WHERE (r.member_id, r.operation_id) = (e.member_id, e.operation_id)
		  AND r.created_at < $1
	`, now.UTC().Add(-ReceiptRetention), ReceiptPurgeBatch)
	return tag.RowsAffected(), err
}
