package learn

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

type LessonViewer struct {
	Mark     *string
	Revision int
}

type PathWrite struct {
	AppliedRevision int
	Progress        *PathProgress
}

type MarkWrite struct {
	AppliedRevision int
	Viewer          LessonViewer
}

type WriteIntent struct {
	OperationID      string
	ExpectedRevision int
}

type PositionInput struct {
	LessonRevision int
	VariantKey     *string
	MoveIndex      int
}

// The digest includes the target and every intent field. Nil normalizes both
// omitted and explicit null inputs, while the opcode distinguishes clears.
type progressCommand struct {
	Operation string
	Target    uuid.UUID
	Step      uuid.UUID
	Expected  int
	Position  *PositionInput
	Done      bool
	Mark      *string
}

func (s *Service) SavePosition(ctx context.Context, intent WriteIntent, path, step string, pos PositionInput) (PathWrite, error) {
	if !validRevision(pos.LessonRevision) {
		return PathWrite{}, bad("INVALID_REVISION")
	}
	return s.writePath(ctx, intent, path, step, progressCommand{Operation: "POSITION", Position: &pos})
}

func (s *Service) SetStepDone(ctx context.Context, intent WriteIntent, path, step string, done bool) (PathWrite, error) {
	return s.writePath(ctx, intent, path, step, progressCommand{Operation: "STEP_DONE", Done: done})
}

func (s *Service) writePath(ctx context.Context, intent WriteIntent, path, step string, cmd progressCommand) (PathWrite, error) {
	if !ValidID(path) || !ValidID(step) {
		return PathWrite{}, bad("INVALID_ID")
	}
	cmd.Target, cmd.Step = uuid.MustParse(path), uuid.MustParse(step)
	result, err := s.write(ctx, intent, cmd)
	return PathWrite{AppliedRevision: result.applied, Progress: result.progress}, err
}

func (s *Service) SetMark(ctx context.Context, intent WriteIntent, lesson string, mark *string) (MarkWrite, error) {
	if !ValidID(lesson) {
		return MarkWrite{}, bad("INVALID_ID")
	}
	if mark != nil && *mark != "LEARNING" && *mark != "LEARNED" {
		return MarkWrite{}, bad("INVALID_POSITION")
	}
	result, err := s.write(ctx, intent, progressCommand{
		Operation: "MARK", Target: uuid.MustParse(lesson), Mark: mark,
	})
	return MarkWrite{AppliedRevision: result.applied, Viewer: result.viewer}, err
}

type progressResult struct {
	applied  int
	progress *PathProgress
	viewer   LessonViewer
}

func (s *Service) write(ctx context.Context, intent WriteIntent, cmd progressCommand) (progressResult, error) {
	actor, ok := identity.PrincipalFrom(ctx)
	if !ok {
		return progressResult{}, identity.ErrUnauthenticated
	}
	if !ValidID(intent.OperationID) {
		return progressResult{}, bad("INVALID_ID")
	}
	if intent.ExpectedRevision < 0 || intent.ExpectedRevision > math.MaxInt32 {
		return progressResult{}, bad("INVALID_REVISION")
	}
	cmd.Expected = intent.ExpectedRevision
	body, err := json.Marshal(cmd)
	if err != nil {
		return progressResult{}, readError(err)
	}
	digest := sha256.Sum256(body)
	operation := uuid.MustParse(intent.OperationID)

	var result progressResult
	err = pgx.BeginTxFunc(ctx, s.db, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		current, mark, err := cmd.lockProgress(ctx, tx, actor.MemberID, s.now())
		missing := errors.Is(err, pgx.ErrNoRows)
		if err != nil && !missing {
			return err
		}

		var existing []byte
		err = tx.QueryRow(ctx, `
			SELECT digest, revision FROM learn_receipts WHERE member_id = $1 AND operation_id = $2
		`, actor.MemberID, operation).Scan(&existing, &result.applied)
		replay := err == nil
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		// Locks acquired while resolving the target can block. Revalidate the
		// session afterward, even for a replay, before returning state.
		var lesson uuid.UUID
		var validation error
		if !replay && !missing {
			lesson, validation = cmd.checkTarget(ctx, tx)
			if validation != nil && apperror.CodeOf(validation) == apperror.Internal {
				return validation
			}
		}
		if err := identity.LockActiveSession(ctx, tx, actor, s.now()); err != nil {
			return err
		}
		if replay {
			if !bytes.Equal(existing, digest[:]) {
				return conflict("ID_REUSED")
			}
		} else {
			if missing {
				return missingTarget()
			}
			if validation != nil {
				return validation
			}
			if current != cmd.Expected {
				return &apperror.Error{
					Code: apperror.Conflict, Reason: "STALE_REVISION", Message: "STALE_REVISION",
					CurrentRevision: &current,
				}
			}
			if current == math.MaxInt32 {
				return apperror.New(apperror.Internal, "learning revision exhausted")
			}
			now := s.now().UTC()
			result.applied = current + 1
			if err := cmd.apply(ctx, tx, actor.MemberID, lesson, result.applied, now); err != nil {
				return err
			}
			inserted, err := tx.Exec(ctx, `
				INSERT INTO learn_receipts (member_id, operation_id, digest, revision, created_at)
				VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING
			`, actor.MemberID, operation, digest[:], result.applied, now)
			if err != nil {
				return err
			}
			if inserted.RowsAffected() == 0 {
				// An identical command takes the same progress lock. A receipt
				// inserted while holding a different lock belongs to another
				// command. Roll back this write, including its provisional row.
				return conflict("ID_REUSED")
			}
			mark, current = cmd.Mark, result.applied
		}
		if cmd.Operation == "MARK" {
			result.viewer = LessonViewer{Mark: mark, Revision: current}
			return nil
		}
		path, _, err := readPath(ctx, tx, actor.MemberID, &cmd.Target, "EN")
		if err != nil {
			return err
		}
		if path == nil || path.Viewer == nil {
			return apperror.New(apperror.Internal, "learning progress unavailable")
		}
		result.progress = path.Viewer
		return nil
	})
	if err != nil {
		if _, safe := apperror.As(err); safe {
			return progressResult{}, err
		}
		return progressResult{}, readError(err)
	}
	return result, nil
}

func (cmd progressCommand) lockProgress(ctx context.Context, tx pgx.Tx, member uuid.UUID, now time.Time) (int, *string, error) {
	var current int
	var mark *string
	if cmd.Operation == "MARK" {
		err := tx.QueryRow(ctx, `
			SELECT revision, mark FROM learn_marks WHERE member_id = $1 AND lesson_id = $2 FOR UPDATE
		`, member, cmd.Target).Scan(&current, &mark)
		if !errors.Is(err, pgx.ErrNoRows) {
			return current, mark, err
		}
		// On first use take the lesson share lock before the insert's foreign
		// key lock. Publication can upgrade its lesson lock to FOR UPDATE.
		var lessonRevision *int
		if err := tx.QueryRow(ctx, "SELECT learn_lock_lesson($1)", cmd.Target).Scan(&lessonRevision); err != nil {
			return 0, nil, err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO learn_marks (member_id, lesson_id, revision, updated_at)
			SELECT $1, id, 0, $3 FROM learn_lessons WHERE id = $2 ON CONFLICT DO NOTHING
		`, member, cmd.Target, now); err != nil {
			return 0, nil, err
		}
		err = tx.QueryRow(ctx, `
			SELECT revision, mark FROM learn_marks WHERE member_id = $1 AND lesson_id = $2 FOR UPDATE
		`, member, cmd.Target).Scan(&current, &mark)
		return current, mark, err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO learn_path_progress (member_id, path_id, revision, started_at)
		SELECT $1, id, 0, $3 FROM learn_paths WHERE id = $2 AND current_revision IS NOT NULL
		ON CONFLICT DO NOTHING
	`, member, cmd.Target, now); err != nil {
		return 0, nil, err
	}
	err := tx.QueryRow(ctx, `
		SELECT revision FROM learn_path_progress WHERE member_id = $1 AND path_id = $2 FOR UPDATE
	`, member, cmd.Target).Scan(&current)
	return current, nil, err
}

func (cmd progressCommand) checkTarget(ctx context.Context, tx pgx.Tx) (uuid.UUID, error) {
	lesson := cmd.Target
	if cmd.Operation != "MARK" {
		err := tx.QueryRow(ctx, `
			SELECT s.lesson_id FROM learn_paths p
			JOIN learn_path_revision_steps rs ON (rs.path_id, rs.revision) = (p.id, p.current_revision)
			JOIN learn_steps s ON s.id = rs.step_id
			WHERE p.id = $1 AND rs.step_id = $2
		`, cmd.Target, cmd.Step).Scan(&lesson)
		if errors.Is(err, pgx.ErrNoRows) {
			return lesson, missingTarget()
		}
		if err != nil {
			return lesson, err
		}
	}
	var current *int
	if err := tx.QueryRow(ctx, "SELECT learn_lock_lesson($1)", lesson).Scan(&current); err != nil {
		return lesson, err
	}
	if cmd.Operation == "MARK" {
		var knownCase bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (
			    SELECT FROM learn_lessons l JOIN learn_lesson_revisions r ON r.lesson_id = l.id
			    WHERE l.id = $1 AND l.kind = 'CASE')
		`, lesson).Scan(&knownCase); err != nil {
			return lesson, err
		}
		if !knownCase {
			return lesson, missingTarget()
		}
	}
	if current == nil && (cmd.Position != nil || cmd.Done || cmd.Mark != nil) {
		return lesson, conflict("LESSON_WITHDRAWN")
	}
	if cmd.Position == nil {
		return lesson, nil
	}
	pos := cmd.Position
	var c content
	err := tx.QueryRow(ctx, `
		SELECT content FROM learn_lesson_revisions WHERE lesson_id = $1 AND revision = $2
	`, lesson, pos.LessonRevision).Scan(&c)
	if errors.Is(err, pgx.ErrNoRows) {
		return lesson, missingTarget()
	}
	if err != nil {
		return lesson, err
	}
	if pos.LessonRevision != *current {
		return lesson, conflict("LESSON_CHANGED")
	}
	moves := variantMoves(c, pos.VariantKey)
	limit := 0
	if moves != nil {
		limit = *moves
	}
	if (len(c.Variants) > 0 && moves == nil) || (len(c.Variants) == 0 && pos.VariantKey != nil) ||
		pos.MoveIndex < 0 || pos.MoveIndex > limit {
		return lesson, bad("INVALID_POSITION")
	}
	return lesson, nil
}

func (cmd progressCommand) apply(ctx context.Context, tx pgx.Tx, member, lesson uuid.UUID, revision int, now time.Time) error {
	if cmd.Operation == "MARK" {
		_, err := tx.Exec(ctx, `
			UPDATE learn_marks SET revision = $3, mark = $4, updated_at = $5
			WHERE member_id = $1 AND lesson_id = $2
		`, member, lesson, revision, cmd.Mark, now)
		return err
	}
	if pos := cmd.Position; pos != nil {
		_, err := tx.Exec(ctx, `
			UPDATE learn_path_progress SET revision = $3, position_step_id = $4, position_lesson_id = $5,
			    position_revision = $6, position_variant = $7, position_move = $8, position_at = $9
			WHERE member_id = $1 AND path_id = $2
		`, member, cmd.Target, revision, cmd.Step, lesson, pos.LessonRevision, pos.VariantKey, pos.MoveIndex, now)
		return err
	}
	var err error
	if cmd.Done {
		_, err = tx.Exec(ctx, `
			INSERT INTO learn_steps_done (member_id, path_id, step_id, done_at)
			VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING
		`, member, cmd.Target, cmd.Step, now)
	} else {
		_, err = tx.Exec(ctx, `
			DELETE FROM learn_steps_done WHERE member_id = $1 AND path_id = $2 AND step_id = $3
		`, member, cmd.Target, cmd.Step)
	}
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
		UPDATE learn_path_progress SET revision = $3 WHERE member_id = $1 AND path_id = $2
	`, member, cmd.Target, revision)
	return err
}

func conflict(reason string) error {
	return apperror.WithReason(apperror.Conflict, reason, reason)
}

func missingTarget() error {
	return apperror.New(apperror.NotFound, "learning target unavailable")
}
