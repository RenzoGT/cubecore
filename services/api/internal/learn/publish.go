package learn

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Editorial commands use a publisher connection. The GraphQL API only has
// catalog read permissions and cannot call these commands through the schema.
type Publisher struct {
	DB interface {
		Queryer
		Begin(context.Context) (pgx.Tx, error)
	}
}

type LessonIdentity struct {
	ID       string `json:"id"`
	Slug     string `json:"slug"`
	Kind     string `json:"kind"`
	Event    string `json:"event"`
	Category string `json:"category"`
	Number   *int32 `json:"number"`
	Position int32  `json:"position"`
}

func (p Publisher) Create(ctx context.Context, lesson LessonIdentity) error {
	if !ValidID(lesson.ID) || !slugPattern.MatchString(lesson.Slug) || len(lesson.Slug) > 80 ||
		(lesson.Kind != "CASE" && lesson.Kind != "GUIDE") || lesson.Event != "333" ||
		!validCategory(lesson.Category) || lesson.Position < 1 || (lesson.Number != nil && *lesson.Number < 1) {
		return errors.New("invalid lesson identity")
	}
	// No upsert: neither a duplicate slug nor a duplicate ID replaces a lesson.
	var id uuid.UUID
	return p.DB.QueryRow(ctx, `
		INSERT INTO learn_lessons (id, slug, kind, event, category, case_number, position)
		VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id
	`, uuid.MustParse(lesson.ID), lesson.Slug, lesson.Kind, lesson.Event, lesson.Category, lesson.Number, lesson.Position).Scan(&id)
}

func (p Publisher) Publish(ctx context.Context, id string, revision int, raw json.RawMessage, reviewedAt, publishedAt time.Time) error {
	if !ValidID(id) || !validRevision(revision) || reviewedAt.IsZero() || publishedAt.IsZero() {
		return errors.New("invalid revision metadata")
	}
	key := uuid.MustParse(id)
	return pgx.BeginFunc(ctx, p.DB, func(tx pgx.Tx) error {
		var kind string
		if err := tx.QueryRow(ctx, `SELECT kind FROM learn_lessons WHERE id = $1 FOR NO KEY UPDATE`, key).Scan(&kind); err != nil {
			return err
		}
		canonical, digest, err := validateContent(kind, raw)
		if err != nil {
			return err
		}
		var existing []byte
		err = tx.QueryRow(ctx, `SELECT digest FROM learn_lesson_revisions WHERE lesson_id = $1 AND revision = $2`, key, revision).Scan(&existing)
		if err == nil {
			if bytes.Equal(existing, digest[:]) {
				return nil
			}
			return errors.New("immutable lesson revision")
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO learn_lesson_revisions (lesson_id, revision, content, digest, reviewed_at, published_at)
			VALUES ($1, $2, $3, $4, $5, $6)
		`, key, revision, canonical, digest[:], reviewedAt, publishedAt)
		return err
	})
}

func (p Publisher) Withdraw(ctx context.Context, id string, revision int, at time.Time) error {
	if !ValidID(id) || !validRevision(revision) || at.IsZero() {
		return errors.New("invalid withdrawal metadata")
	}
	return pgx.BeginFunc(ctx, p.DB, func(tx pgx.Tx) error {
		var current *time.Time
		key := uuid.MustParse(id)
		// The UPDATE only targets open rows. PostgreSQL rechecks this predicate
		// if two editors withdraw the same revision, preserving the first date.
		err := tx.QueryRow(ctx, `
			UPDATE learn_lesson_revisions SET withdrawn_at = $3
			WHERE lesson_id = $1 AND revision = $2 AND withdrawn_at IS NULL
			RETURNING withdrawn_at
		`, key, revision, at).Scan(&current)
		if errors.Is(err, pgx.ErrNoRows) {
			return tx.QueryRow(ctx, `
				SELECT withdrawn_at FROM learn_lesson_revisions WHERE lesson_id = $1 AND revision = $2
			`, key, revision).Scan(&current)
		}
		return err
	})
}
