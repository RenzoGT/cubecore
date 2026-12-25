package learn

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

const MaxPaths = 20

type PathCard struct {
	ID                   uuid.UUID
	Slug, Title, Summary string
	Revision, TotalSteps int
	DoneSteps            int
	Started              bool
}

type Step struct {
	ID, LessonID uuid.UUID
	Position     int
	Title, Kind  string
	Minutes      *int
	Available    bool
	Done         bool
}

type PathPosition struct {
	StepID, LessonID uuid.UUID
	LessonRevision   *int
	VariantKey       *string
	MoveIndex        int
	ContentChanged   bool
	SavedAt          time.Time
}

type PathProgress struct {
	Revision   int
	StartedAt  time.Time
	DoneSteps  int
	Completed  bool
	NextStepID *uuid.UUID
	Position   *PathPosition
}

type Path struct {
	PathCard
	Steps  []Step
	Viewer *PathProgress
}

type Resume struct {
	Path        PathCard
	StepTitle   string
	LessonTitle *string
	MoveCount   *int
	Position    *PathPosition
}

func (s *Service) Paths(ctx context.Context, locale string) ([]PathCard, error) {
	actor, ok := identity.PrincipalFrom(ctx)
	if !ok {
		return nil, identity.ErrUnauthenticated
	}
	rows, err := s.db.Query(ctx, `
		SELECT p.id, p.slug, r.revision, r.texts->$2::text->>'title',
		       r.texts->$2::text->>'summary', r.step_count, g.member_id IS NOT NULL,
		       (SELECT count(*)
		          FROM learn_path_revision_steps rs
		          JOIN learn_steps_done d
		            ON (d.member_id, d.path_id, d.step_id) = ($1, rs.path_id, rs.step_id)
		         WHERE (rs.path_id, rs.revision) = (p.id, r.revision))
		  FROM learn_paths p
		  JOIN learn_path_revisions r ON (r.path_id, r.revision) = (p.id, p.current_revision)
		  LEFT JOIN learn_path_progress g ON (g.member_id, g.path_id) = ($1, p.id)
		 ORDER BY p.position, p.id LIMIT $3
	`, actor.MemberID, locale, MaxPaths)
	if err != nil {
		return nil, readError(err)
	}
	defer rows.Close()
	cards := make([]PathCard, 0, MaxPaths)
	for rows.Next() {
		var card PathCard
		if err := rows.Scan(&card.ID, &card.Slug, &card.Revision, &card.Title, &card.Summary,
			&card.TotalSteps, &card.Started, &card.DoneSteps); err != nil {
			return nil, readError(err)
		}
		cards = append(cards, card)
	}
	if err := rows.Err(); err != nil {
		return nil, readError(err)
	}
	return cards, nil
}

func (s *Service) Path(ctx context.Context, id, locale string) (*Path, error) {
	actor, ok := identity.PrincipalFrom(ctx)
	if !ok {
		return nil, identity.ErrUnauthenticated
	}
	if !ValidID(id) {
		return nil, bad("INVALID_ID")
	}
	key := uuid.MustParse(id)
	path, _, err := readPath(ctx, s.db, actor.MemberID, &key, locale)
	if err == nil && path == nil {
		return nil, apperror.New(apperror.NotFound, "path unavailable")
	}
	return path, err
}

func (s *Service) Resume(ctx context.Context, locale string) (*Resume, error) {
	actor, ok := identity.PrincipalFrom(ctx)
	if !ok {
		return nil, identity.ErrUnauthenticated
	}
	_, resume, err := readPath(ctx, s.db, actor.MemberID, nil, locale)
	return resume, err
}

// One snapshot for the path, its current steps and all viewer data. A nil ID
// selects the last saved position that still belongs to a current path.
func readPath(ctx context.Context, db Reader, member uuid.UUID, id *uuid.UUID, locale string) (*Path, *Resume, error) {
	rows, err := db.Query(ctx, `
		WITH chosen AS (
		    SELECT p.id, p.slug, p.current_revision, g.revision AS viewer_revision, g.started_at,
		           g.position_step_id, g.position_revision, g.position_variant, g.position_move, g.position_at
		      FROM learn_paths p
		      LEFT JOIN learn_path_progress g ON (g.member_id, g.path_id) = ($1, p.id)
		     WHERE p.current_revision IS NOT NULL
		       AND (p.id = $2 OR ($2::uuid IS NULL AND g.position_at IS NOT NULL AND EXISTS (
		           SELECT FROM learn_path_revision_steps rs
		            WHERE (rs.path_id, rs.revision, rs.step_id) = (p.id, p.current_revision, g.position_step_id))))
		     ORDER BY g.position_at DESC, p.position, p.id LIMIT 1
		)
		SELECT p.id, p.slug, r.revision, r.texts->$3::text->>'title', r.texts->$3::text->>'summary',
		       rs.position, rs.titles->>$3::text, rs.minutes, s.id, s.lesson_id, l.kind, l.current_revision,
		       d.step_id IS NOT NULL, p.viewer_revision, p.started_at,
		       CASE WHEN p.position_step_id = s.id THEN p.position_at END,
		       p.position_revision, p.position_variant, p.position_move, lr.content
		  FROM chosen p
		  JOIN learn_path_revisions r ON (r.path_id, r.revision) = (p.id, p.current_revision)
		  JOIN learn_path_revision_steps rs ON (rs.path_id, rs.revision) = (p.id, r.revision)
		  JOIN learn_steps s ON s.id = rs.step_id
		  JOIN learn_lessons l ON l.id = s.lesson_id
		  LEFT JOIN learn_steps_done d ON (d.member_id, d.path_id, d.step_id) = ($1, p.id, s.id)
		  LEFT JOIN learn_lesson_revisions lr ON p.position_step_id = s.id
		       AND (lr.lesson_id, lr.revision) = (l.id, l.current_revision)
		 ORDER BY rs.position LIMIT 50
	`, member, id, locale)
	if err != nil {
		return nil, nil, readError(err)
	}
	defer rows.Close()

	var path Path
	var resume *Resume
	for rows.Next() {
		var step Step
		var current, viewerRevision, savedRevision, savedMove *int
		var started, saved *time.Time
		var savedVariant *string
		var body []byte
		err := rows.Scan(&path.ID, &path.Slug, &path.Revision, &path.Title, &path.Summary,
			&step.Position, &step.Title, &step.Minutes, &step.ID, &step.LessonID, &step.Kind, &current,
			&step.Done, &viewerRevision, &started, &saved, &savedRevision, &savedVariant, &savedMove, &body)
		if err != nil {
			return nil, nil, readError(err)
		}
		step.Available = current != nil
		path.Steps = append(path.Steps, step)
		if step.Done {
			path.DoneSteps++
		}
		if viewerRevision == nil {
			continue
		}
		if path.Viewer == nil {
			path.Viewer = &PathProgress{Revision: *viewerRevision, StartedAt: started.UTC()}
		}
		if path.Viewer.NextStepID == nil && step.Available && !step.Done {
			path.Viewer.NextStepID = &step.ID
		}
		if saved != nil {
			resume, err = resolvePosition(step, current, *savedRevision, *savedMove, savedVariant, *saved, body, locale)
			if err != nil {
				return nil, nil, readError(err)
			}
			path.Viewer.Position = resume.Position
		}
	}
	if err := rows.Err(); err != nil {
		return nil, nil, readError(err)
	}
	if len(path.Steps) == 0 {
		return nil, nil, nil
	}
	path.TotalSteps = len(path.Steps)
	path.Started = path.Viewer != nil
	if path.Viewer != nil {
		path.Viewer.DoneSteps = path.DoneSteps
		path.Viewer.Completed = path.DoneSteps > 0 && path.Viewer.NextStepID == nil
	}
	if resume != nil {
		resume.Path = path.PathCard
	}
	return &path, resume, nil
}

func resolvePosition(step Step, current *int, savedRevision, move int, key *string, savedAt time.Time, body []byte, locale string) (*Resume, error) {
	pos := &PathPosition{
		StepID: step.ID, LessonID: step.LessonID, LessonRevision: current, SavedAt: savedAt.UTC(),
	}
	resume := &Resume{Position: pos, StepTitle: step.Title}
	if current == nil {
		return resume, nil
	}
	var c content
	if err := json.Unmarshal(body, &c); err != nil {
		return nil, err
	}
	title := c.Texts[locale].Title
	resume.LessonTitle = &title
	pos.ContentChanged = *current != savedRevision
	pos.VariantKey, pos.MoveIndex = key, move
	if pos.ContentChanged {
		pos.VariantKey, pos.MoveIndex = nil, 0
		if len(c.Variants) > 0 {
			pos.VariantKey = &c.Variants[0].Key
		}
	}
	resume.MoveCount = variantMoves(c, pos.VariantKey)
	return resume, nil
}

func variantMoves(c content, key *string) *int {
	if key != nil {
		for _, v := range c.Variants {
			if v.Key == *key {
				count := strings.Count(v.Algorithm, " ") + 1
				return &count
			}
		}
	}
	return nil
}
