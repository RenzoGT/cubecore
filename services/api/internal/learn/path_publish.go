package learn

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type PathIdentity struct {
	ID       string `json:"id"`
	Slug     string `json:"slug"`
	Position int32  `json:"position"`
}

func (p Publisher) CreatePath(ctx context.Context, path PathIdentity) error {
	if !ValidID(path.ID) || !validSlug(path.Slug) || path.Position < 1 {
		return errors.New("invalid path identity")
	}
	var id uuid.UUID
	return p.DB.QueryRow(ctx, `
		INSERT INTO learn_paths (id, slug, position) VALUES ($1, $2, $3) RETURNING id
	`, uuid.MustParse(path.ID), path.Slug, path.Position).Scan(&id)
}

type pathText struct {
	Title   string `json:"title"`
	Summary string `json:"summary"`
}

type pathStepDraft struct {
	ID       string            `json:"id"`
	LessonID string            `json:"lessonId"`
	Minutes  *int16            `json:"minutes"`
	Titles   map[string]string `json:"titles"`
}

type pathDraft struct {
	Texts map[string]pathText `json:"texts"`
	Steps []pathStepDraft     `json:"steps"`
}

func validatePath(raw json.RawMessage) (pathDraft, error) {
	var draft pathDraft
	var given, normalized any
	if !utf8.Valid(raw) || json.Unmarshal(raw, &draft) != nil || json.Unmarshal(raw, &given) != nil {
		return draft, errors.New("invalid path JSON")
	}
	body, err := json.Marshal(draft)
	if err != nil || json.Unmarshal(body, &normalized) != nil || !reflect.DeepEqual(given, normalized) {
		return draft, errors.New("path contains missing or unknown keys")
	}
	if len(draft.Texts) != 2 || len(draft.Steps) < 1 || len(draft.Steps) > 50 {
		return draft, errors.New("invalid path languages or step count")
	}
	for _, locale := range []string{"EN", "PT_BR"} {
		text := draft.Texts[locale]
		if !plain(text.Title, 120) || !plain(text.Summary, 2000) {
			return draft, errors.New("invalid path text")
		}
	}
	seen := make(map[string]bool, len(draft.Steps))
	for _, step := range draft.Steps {
		if !ValidID(step.ID) || !ValidID(step.LessonID) || seen[step.ID] ||
			(step.Minutes != nil && *step.Minutes < 1) || len(step.Titles) != 2 ||
			!plain(step.Titles["EN"], 120) || !plain(step.Titles["PT_BR"], 120) {
			return draft, errors.New("invalid or repeated path step")
		}
		seen[step.ID] = true
	}
	return draft, nil
}

func (p Publisher) PublishPath(ctx context.Context, id string, revision int, raw json.RawMessage, at time.Time) error {
	if !ValidID(id) || !validRevision(revision) || at.IsZero() {
		return errors.New("invalid path revision metadata")
	}
	draft, err := validatePath(raw)
	if err != nil {
		return err
	}
	path := uuid.MustParse(id)
	return pgx.BeginFunc(ctx, p.DB, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `
			INSERT INTO learn_path_revisions (path_id, revision, texts, step_count, published_at)
			VALUES ($1, $2, $3, $4, $5)
		`, path, revision, draft.Texts, len(draft.Steps), at); err != nil {
			return err
		}
		for i, step := range draft.Steps {
			key, lesson := uuid.MustParse(step.ID), uuid.MustParse(step.LessonID)
			if _, err := tx.Exec(ctx, `
				INSERT INTO learn_steps (id, path_id, lesson_id) VALUES ($1, $2, $3)
				ON CONFLICT DO NOTHING
			`, key, path, lesson); err != nil {
				return err
			}
			inserted, err := tx.Exec(ctx, `
				INSERT INTO learn_path_revision_steps (path_id, revision, position, step_id, minutes, titles)
				SELECT $1, $2, $3, id, $5, $6 FROM learn_steps
				WHERE (path_id, id, lesson_id) = ($1, $4, $7)
			`, path, revision, i+1, key, step.Minutes, step.Titles, lesson)
			if err != nil {
				return err
			}
			if inserted.RowsAffected() != 1 {
				return errors.New("a step keeps its original path and lesson")
			}
		}
		return nil
	})
}
