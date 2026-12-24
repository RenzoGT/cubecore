package social

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/social/store"
	"github.com/RenzoGT/cubecore/services/api/internal/training"
)

const maxWireMs = 1<<53 - 1

var shareFields = []string{"SCRAMBLE", "METHOD", "EQUIPMENT", "AO5", "AO12"}

func normalizeCandidate(c Candidate) (Candidate, error) {
	var err error
	c.Caption, err = cleanText(c.Caption, 2000, false)
	if err != nil {
		return c, err
	}
	if !validAudience(c.Audience) {
		return c, invalid("INVALID_AUDIENCE", "choose a supported audience")
	}
	if _, err := optionalID(c.MediaID); err != nil {
		return c, err
	}
	if c.Attempt != nil {
		if _, err := parseID(c.Attempt.ID); err != nil {
			return c, err
		}
		if c.Attempt.Revision <= 0 || c.Attempt.Revision > 1<<31-1 {
			return c, errSync
		}
	}
	if c.Lesson != nil && (c.Lesson.ID == "" || len(c.Lesson.ID) > 100 || c.Lesson.Revision <= 0 || c.Lesson.Revision > 1<<31-1) {
		return c, invalid("LESSON_NOT_REVIEWED", "lesson revision unavailable")
	}
	if len(c.Share) > len(shareFields) || (len(c.Share) > 0 && c.Attempt == nil) {
		return c, invalid("SHARE_UNAVAILABLE", "select available attempt fields")
	}
	c.Share = append([]string{}, c.Share...)
	slices.Sort(c.Share)
	for i, field := range c.Share {
		if !slices.Contains(shareFields, field) || (i > 0 && c.Share[i-1] == field) {
			return c, invalid("SHARE_UNAVAILABLE", "select unique available attempt fields")
		}
	}
	return c, nil
}

func validAudience(audience string) bool {
	return audience == "APPROVED_FOLLOWERS" || audience == "MEMBERS"
}

func effectiveAudience(audience, visibility string) string {
	if visibility == "private" {
		return "APPROVED_FOLLOWERS"
	}
	return audience
}

func (s *Service) lesson(ctx context.Context, db learn.Queryer, ref *LessonReference) (*Lesson, error) {
	if ref == nil || s.lessons == nil || !learn.ValidID(ref.ID) {
		return nil, nil
	}
	available, fixture, err := s.lessons.Reviewed(ctx, db, ref.ID, ref.Revision)
	if err != nil || !available {
		return nil, err
	}
	return &Lesson{ref.ID, ref.Revision, fixture}, nil
}

type evidenceRevision struct {
	ID       uuid.UUID
	Revision int32
}

func payload(row store.TrainingAttempt) (training.AttemptPayload, error) {
	p := training.AttemptPayload{RawMs: row.RawMs, InspectionMs: row.InspectionMs, Override: row.Override}
	err := json.Unmarshal(row.Incidents, &p.Incidents)
	return p, err
}

func (s *Service) result(ctx context.Context, tx pgx.Tx, owner uuid.UUID, c Candidate) (*Result, []evidenceRevision, error) {
	if c.Attempt == nil {
		return nil, nil, nil
	}
	// Training writers take this same head exclusively before any write,
	// including inserts that can shift a selected average window.
	if _, err := s.q.LockTrainingHead(ctx, tx, owner); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, errSync
		}
		return nil, nil, err
	}
	anchor, err := s.q.GetAttempt(ctx, tx, store.GetAttemptParams{
		MemberID: owner, ID: uuid.MustParse(c.Attempt.ID),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, errSync
	}
	if err != nil {
		return nil, nil, err
	}
	if anchor.DeletedAt != nil || int(anchor.Revision) != c.Attempt.Revision {
		return nil, nil, errStale
	}
	if anchor.Event != "333" || anchor.Mode != "REGULAR" {
		return nil, nil, invalid("ATTEMPT_INELIGIBLE", "attempt cannot be shared")
	}
	p, err := payload(anchor)
	if err != nil {
		return nil, nil, err
	}
	score, plusTwos := training.EffectiveWithPenaltyCount(p)
	result := &Result{Event: anchor.Event, Source: anchor.Source, RawMs: anchor.RawMs, Penalty: "OK"}
	switch {
	case score.DNF:
		result.Penalty = "DNF"
	case plusTwos > 1 || score.Ms > maxWireMs:
		return nil, nil, invalid("ATTEMPT_INELIGIBLE", "attempt cannot be shared")
	case plusTwos == 1:
		result.Penalty = "PLUS_TWO"
	}
	if !score.DNF {
		result.EffectiveMs = &score.Ms
	}
	dependencies := []evidenceRevision{{anchor.ID, anchor.Revision}}
	unavailable := invalid("SHARE_UNAVAILABLE", "selected attempt field is unavailable")
	for _, field := range c.Share {
		switch field {
		case "SCRAMBLE":
			if anchor.Notation == nil {
				return nil, nil, unavailable
			}
			result.Scramble = anchor.Notation
		case "AO5", "AO12":
			count := 5
			if field == "AO12" {
				count = 12
			}
			average, revisions, err := s.average(ctx, tx, anchor, count)
			if err != nil {
				return nil, nil, err
			}
			dependencies = append(dependencies, revisions...)
			if field == "AO12" {
				result.Ao12 = average
			} else {
				result.Ao5 = average
			}
		default:
			return nil, nil, unavailable
		}
	}
	return result, dependencies, nil
}

func (s *Service) average(ctx context.Context, tx pgx.Tx, anchor store.TrainingAttempt, count int) (*Average, []evidenceRevision, error) {
	rows, err := s.q.GetAverageWindow(ctx, tx, store.GetAverageWindowParams{
		MemberID: anchor.MemberID, SessionID: anchor.SessionID,
		At: anchor.OccurredAt, OrderKey: anchor.SourceOrder, AttemptID: anchor.ID,
	})
	if err != nil {
		return nil, nil, err
	}
	if len(rows) < count {
		return nil, nil, invalid("SHARE_UNAVAILABLE", "selected average is unavailable")
	}
	rows = rows[:count]
	attempts := make([]training.AttemptPayload, 0, count)
	deps := make([]evidenceRevision, 0, count)
	for _, row := range rows {
		p, err := payload(row)
		if err != nil {
			return nil, nil, err
		}
		attempts = append(attempts, p)
		deps = append(deps, evidenceRevision{row.ID, row.Revision})
	}
	score, _ := training.Average(attempts, count)
	if score.DNF {
		return &Average{DNF: true}, deps, nil
	}
	if score.Ms > maxWireMs {
		return nil, nil, invalid("SHARE_UNAVAILABLE", "selected average is unavailable")
	}
	return &Average{EffectiveMs: &score.Ms}, deps, nil
}

func (s *Service) createCard(ctx context.Context, tx pgx.Tx, member store.LockMemberRow, c Candidate) (Card, []byte, error) {
	card := Card{Caption: c.Caption, Audience: effectiveAudience(c.Audience, member.Visibility), RequestFeedback: c.RequestFeedback}
	if c.Lesson != nil {
		lesson, err := s.lesson(ctx, tx, c.Lesson)
		if err != nil {
			return card, nil, err
		}
		card.Lesson = lesson
		if card.Lesson == nil {
			return card, nil, invalid("LESSON_NOT_REVIEWED", "lesson revision unavailable")
		}
	}
	if c.MediaID != nil {
		m, err := s.q.LockOwnedMedia(ctx, tx, store.LockOwnedMediaParams{ID: uuid.MustParse(*c.MediaID), OwnerID: member.ID})
		if err != nil {
			return card, nil, err
		}
		switch m.State {
		case "READY":
			card.Media = mediaProjection(m)
		case "FAILED", "EXPIRED":
			return card, nil, errMediaFailed
		default:
			return card, nil, errMediaPending
		}
	}
	result, deps, err := s.result(ctx, tx, member.ID, c)
	if err != nil {
		return card, nil, err
	}
	card.Result = result
	if card.Caption == "" && card.Media == nil && card.Lesson == nil && card.Result == nil {
		return card, nil, invalid("CONTENT_REQUIRED", "add text, a result, a ready video or a reviewed lesson")
	}
	return card, digest(struct {
		Candidate Candidate
		Card      Card
		Profile   time.Time
		Revisions []evidenceRevision
	}{c, card, member.UpdatedAt, deps}), nil
}

func (s *Service) savePreview(ctx context.Context, tx pgx.Tx, owner uuid.UUID, card Card, hash []byte, share []string) (Preview, error) {
	now := s.now()
	n, err := s.q.CountPreviews(ctx, tx, store.CountPreviewsParams{MemberID: owner, CreatedAt: now.Add(-time.Minute)})
	if err != nil {
		return Preview{}, err
	}
	if n >= 30 {
		return Preview{}, apperror.Throttled(time.Minute)
	}
	p := Preview{Card: card, ID: uuid.New(), ExpiresAt: now.Add(previewLifetime), Shared: append([]string{}, share...), Excluded: []string{}}
	// Use the contract's field order in both preview lists.
	p.Shared = p.Shared[:0]
	for _, field := range shareFields {
		if slices.Contains(share, field) {
			p.Shared = append(p.Shared, field)
		} else {
			p.Excluded = append(p.Excluded, field)
		}
	}
	err = s.q.InsertPreview(ctx, tx, store.InsertPreviewParams{ID: p.ID, MemberID: owner, Digest: hash, CreatedAt: now, ExpiresAt: p.ExpiresAt})
	return p, err
}

func (s *Service) Preview(ctx context.Context, c Candidate) (Preview, error) {
	c, err := normalizeCandidate(c)
	if err != nil {
		return Preview{}, err
	}
	var p Preview
	err = s.write(ctx, func(tx pgx.Tx, _ identity.Principal, member store.LockMemberRow) error {
		card, hash, err := s.createCard(ctx, tx, member, c)
		if err != nil {
			return err
		}
		p, err = s.savePreview(ctx, tx, member.ID, card, hash, c.Share)
		return err
	})
	return p, err
}

func (s *Service) previewHash(ctx context.Context, tx pgx.Tx, member, preview uuid.UUID) ([]byte, error) {
	hash, err := s.q.GetPreview(ctx, tx, store.GetPreviewParams{ID: preview, MemberID: member, ExpiresAt: s.now()})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errStale
	}
	return hash, err
}

func staleOnChanged(err error) error {
	if err != nil {
		if _, ok := apperror.As(err); ok || errors.Is(err, pgx.ErrNoRows) {
			return errStale
		}
	}
	return err
}

func (s *Service) Create(ctx context.Context, c Candidate, previewID, key string) (Receipt, error) {
	c, err := normalizeCandidate(c)
	if err != nil {
		return Receipt{}, err
	}
	preview, err := parseID(previewID)
	if err != nil {
		return Receipt{}, err
	}
	op, err := newOperation("create", key, struct {
		Input   Candidate
		Preview uuid.UUID
	}{c, preview})
	if err != nil {
		return Receipt{}, err
	}
	var receipt Receipt
	err = s.write(ctx, func(tx pgx.Tx, _ identity.Principal, member store.LockMemberRow) error {
		old, err := s.replay(ctx, tx, member.ID, op)
		if err != nil {
			return err
		}
		if old != nil {
			if _, err := s.readPost(ctx, tx, member.ID, old.EntityID); err != nil {
				return err
			}
			receipt = Receipt{ID: old.EntityID, Revision: old.Revision}
			return nil
		}
		if err := s.limit(ctx, tx, member.ID, op.name, 10); err != nil {
			return err
		}
		expected, err := s.previewHash(ctx, tx, member.ID, preview)
		if err != nil {
			return err
		}
		card, actual, err := s.createCard(ctx, tx, member, c)
		if err != nil {
			return staleOnChanged(err)
		}
		if !bytes.Equal(expected, actual) {
			return errStale
		}
		receipt = Receipt{ID: uuid.New(), Revision: 1}
		args := store.InsertPostParams{
			ID: receipt.ID, AuthorID: member.ID, PublishedAt: s.now(), Caption: card.Caption,
			Audience: card.Audience, RequestFeedback: card.RequestFeedback,
		}
		if card.Result != nil {
			args.Snapshot, err = json.Marshal(card.Result)
			if err != nil {
				return err
			}
		}
		if card.Media != nil {
			args.MediaID = uuid.NullUUID{UUID: card.Media.ID, Valid: true}
		}
		if card.Lesson != nil {
			args.LessonID = &card.Lesson.ID
			args.LessonRevision = pgtype.Int4{Int32: int32(card.Lesson.Revision), Valid: true}
		}
		if err := s.q.InsertPost(ctx, tx, args); err != nil {
			return err
		}
		if err := s.q.DeletePreview(ctx, tx, preview); err != nil {
			return err
		}
		if err := s.record(ctx, tx, member.ID, op, receipt.ID, receipt.Revision); err != nil {
			return err
		}
		return s.emit(ctx, tx, member.ID, receipt.ID, "PUBLISHED")
	})
	return receipt, err
}

func editInput(id string, revision int, edit Edit) (uuid.UUID, Edit, error) {
	post, err := parseID(id)
	if err != nil {
		return post, edit, err
	}
	if !validAudience(edit.Audience) {
		return post, edit, invalid("INVALID_AUDIENCE", "choose a supported audience")
	}
	if revision <= 0 || revision >= 1<<31-1 {
		return post, edit, invalid("INVALID_REVISION", "provide the current revision")
	}
	edit.Caption, err = cleanText(edit.Caption, 2000, false)
	return post, edit, err
}

func (s *Service) ownedPost(ctx context.Context, tx pgx.Tx, owner, id uuid.UUID, revision int) (store.SocialPost, error) {
	row, err := s.q.LockPost(ctx, tx, id)
	if err != nil {
		return row, err
	}
	if row.AuthorID != owner {
		return row, errUnavailable
	}
	if int(row.Revision) != revision {
		return row, errStale
	}
	return row, nil
}

func (s *Service) editCard(ctx context.Context, tx pgx.Tx, member store.LockMemberRow, id uuid.UUID, rev int, edit Edit) (Card, []byte, error) {
	if _, err := s.ownedPost(ctx, tx, member.ID, id, rev); err != nil {
		return Card{}, nil, err
	}
	post, err := s.readPost(ctx, tx, member.ID, id)
	if err != nil {
		return Card{}, nil, err
	}
	card := post.Card
	card.Caption = edit.Caption
	card.Audience = effectiveAudience(edit.Audience, member.Visibility)
	if card.Caption == "" && card.Media == nil && card.Lesson == nil && card.Result == nil {
		return card, nil, invalid("CONTENT_REQUIRED", "add text or retain existing content")
	}
	return card, digest(struct {
		ID      uuid.UUID
		Rev     int
		Edit    Edit
		Card    Card
		Profile time.Time
	}{id, rev, edit, card, member.UpdatedAt}), nil
}

func selected(result *Result) []string {
	if result == nil {
		return nil
	}
	var out []string
	if result.Scramble != nil {
		out = append(out, "SCRAMBLE")
	}
	if result.Ao5 != nil {
		out = append(out, "AO5")
	}
	if result.Ao12 != nil {
		out = append(out, "AO12")
	}
	return out
}

func (s *Service) PreviewEdit(ctx context.Context, id string, rev int, edit Edit) (Preview, error) {
	post, edit, err := editInput(id, rev, edit)
	if err != nil {
		return Preview{}, err
	}
	var p Preview
	err = s.write(ctx, func(tx pgx.Tx, _ identity.Principal, member store.LockMemberRow) error {
		card, hash, err := s.editCard(ctx, tx, member, post, rev, edit)
		if err != nil {
			return err
		}
		p, err = s.savePreview(ctx, tx, member.ID, card, hash, selected(card.Result))
		return err
	})
	return p, err
}

func (s *Service) Edit(ctx context.Context, id string, rev int, edit Edit, previewID, operationID string) (Receipt, error) {
	post, edit, err := editInput(id, rev, edit)
	if err != nil {
		return Receipt{}, err
	}
	preview, err := parseID(previewID)
	if err != nil {
		return Receipt{}, err
	}
	op, err := newOperation("edit", operationID, struct {
		ID      uuid.UUID
		Rev     int
		Edit    Edit
		Preview uuid.UUID
	}{post, rev, edit, preview})
	if err != nil {
		return Receipt{}, err
	}
	receipt := Receipt{ID: post, Revision: int32(rev + 1)}
	err = s.write(ctx, func(tx pgx.Tx, _ identity.Principal, member store.LockMemberRow) error {
		old, err := s.replay(ctx, tx, member.ID, op)
		if err != nil {
			return err
		}
		if old != nil {
			if _, err := s.readPost(ctx, tx, member.ID, post); err != nil {
				return err
			}
			receipt.Revision = old.Revision
			return nil
		}
		if err := s.limit(ctx, tx, member.ID, op.name, 20); err != nil {
			return err
		}
		expected, err := s.previewHash(ctx, tx, member.ID, preview)
		if err != nil {
			return err
		}
		card, actual, err := s.editCard(ctx, tx, member, post, rev, edit)
		if err != nil {
			return staleOnChanged(err)
		}
		if !bytes.Equal(expected, actual) {
			return errStale
		}
		if err := s.q.EditPost(ctx, tx, store.EditPostParams{ID: post, Caption: card.Caption, Audience: card.Audience, EditedAt: timePointer(s.now())}); err != nil {
			return err
		}
		if err := s.q.DeletePreview(ctx, tx, preview); err != nil {
			return err
		}
		if err := s.record(ctx, tx, member.ID, op, post, receipt.Revision); err != nil {
			return err
		}
		return s.emit(ctx, tx, member.ID, post, "EDITED")
	})
	return receipt, err
}

func (s *Service) Delete(ctx context.Context, id string, rev int, operationID string) (Receipt, error) {
	post, _, err := editInput(id, rev, Edit{Audience: "MEMBERS"})
	if err != nil {
		return Receipt{}, err
	}
	op, err := newOperation("delete", operationID, struct {
		ID  uuid.UUID
		Rev int
	}{post, rev})
	if err != nil {
		return Receipt{}, err
	}
	receipt := Receipt{ID: post, Revision: int32(rev + 1), Deleted: true}
	err = s.write(ctx, func(tx pgx.Tx, _ identity.Principal, member store.LockMemberRow) error {
		old, err := s.replay(ctx, tx, member.ID, op)
		if err != nil {
			return err
		}
		if old != nil {
			receipt.Revision = old.Revision
			return nil
		}
		row, err := s.ownedPost(ctx, tx, member.ID, post, rev)
		if err != nil {
			return err
		}
		if row.MediaID.Valid {
			if err := s.extendRetention(ctx, tx, row.MediaID.UUID); err != nil {
				return err
			}
		}
		if err := s.q.DeletePost(ctx, tx, store.DeletePostParams{ID: post, DeletedAt: timePointer(s.now())}); err != nil {
			return err
		}
		if err := s.q.DeletePostInteractions(ctx, tx, post); err != nil {
			return err
		}
		if err := s.record(ctx, tx, member.ID, op, post, receipt.Revision); err != nil {
			return err
		}
		return s.emit(ctx, tx, member.ID, post, "DELETED")
	})
	return receipt, err
}

func timePointer(t time.Time) *time.Time { return &t }
