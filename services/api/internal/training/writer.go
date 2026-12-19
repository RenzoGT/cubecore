package training

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/training/store"
)

// writer applies one validated, non-replayed command inside the member's
// locked transaction.
type writer struct {
	s      *Service
	tx     pgx.Tx
	member uuid.UUID
	op     Operation
	cmd    command
	now    time.Time
	seq    int64
}

func (w writer) run(ctx context.Context) (Result, error) {
	entity := uuid.MustParse(w.op.EntityID)
	switch {
	case w.cmd.session != nil:
		return w.createSession(ctx, entity)
	case w.cmd.attempt != nil:
		return w.createAttempt(ctx, entity)
	default:
		return w.changeAttempt(ctx, entity)
	}
}

func (w writer) q() *store.Queries { return w.s.q }

func (w writer) createSession(ctx context.Context, id uuid.UUID) (Result, error) {
	existing, err := w.q().GetSession(ctx, w.tx, store.GetSessionParams{MemberID: w.member, ID: id})
	switch {
	case err == nil:
		return w.conflict(ctx, ReasonStaleRevision, int(existing.Revision))
	case !errors.Is(err, pgx.ErrNoRows):
		return Result{}, err
	}
	p := w.cmd.session
	created, _ := parseTimestamp(p.CreatedAt)
	if err := w.q().InsertSession(ctx, w.tx, store.InsertSessionParams{
		MemberID: w.member, ID: id, Event: p.Event, Mode: p.Mode, Name: p.Name,
		CreatedAt: created, CommittedAt: w.now,
	}); err != nil {
		return Result{}, err
	}
	return w.record(ctx, id, 1, p)
}

func (w writer) createAttempt(ctx context.Context, id uuid.UUID) (Result, error) {
	p := w.cmd.attempt
	parent, err := w.q().GetSession(ctx, w.tx, store.GetSessionParams{MemberID: w.member, ID: uuid.MustParse(p.SessionID)})
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		// Another member's session is indistinguishable from a missing one.
		return reject(w.op, CodeBadUserInput, ReasonParentMissing), nil
	case err != nil:
		return Result{}, err
	}
	if parent.Event != p.Event || parent.Mode != p.Mode {
		r := reject(w.op, CodeBadUserInput, ReasonInvalidInput)
		r.detail = "event and mode must match the session"
		return r, nil
	}
	existing, err := w.q().GetAttempt(ctx, w.tx, store.GetAttemptParams{MemberID: w.member, ID: id})
	switch {
	case err == nil:
		if existing.DeletedAt != nil {
			return w.conflict(ctx, ReasonDeleted, int(existing.Revision))
		}
		return w.conflict(ctx, ReasonStaleRevision, int(existing.Revision))
	case !errors.Is(err, pgx.ErrNoRows):
		return Result{}, err
	}
	row := attemptRow(*p)
	if row.PresentationID.Valid {
		used, err := w.q().PresentationUsed(ctx, w.tx, store.PresentationUsedParams{MemberID: w.member, PresentationID: row.PresentationID})
		if err != nil {
			return Result{}, err
		}
		if used {
			r := reject(w.op, CodeBadUserInput, ReasonInvalidInput)
			r.detail = "presentation already consumed"
			return r, nil
		}
	}
	occurred, _ := parseTimestamp(p.OccurredAt)
	incidents, _ := json.Marshal(p.Incidents)
	if err := w.q().InsertAttempt(ctx, w.tx, store.InsertAttemptParams{
		MemberID: w.member, ID: id, SessionID: uuid.MustParse(p.SessionID), Event: p.Event, Mode: p.Mode,
		OccurredAt: occurred, SourceOrder: p.SourceOrder, Source: p.Source, RawMs: p.RawMs,
		InspectionMs: p.InspectionMs, Interrupted: p.Interrupted, PresentationID: row.PresentationID,
		SetupSource: row.SetupSource, Notation: row.Notation, Generator: row.Generator,
		GeneratorVersion: row.GeneratorVersion, Incidents: incidents, Override: p.Override, CommittedAt: w.now,
	}); err != nil {
		return Result{}, err
	}
	return w.record(ctx, id, 1, p)
}

// changeAttempt applies UPDATE or DELETE to an existing attempt.
func (w writer) changeAttempt(ctx context.Context, id uuid.UUID) (Result, error) {
	row, err := w.q().GetAttempt(ctx, w.tx, store.GetAttemptParams{MemberID: w.member, ID: id})
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		zero := 0
		r := reject(w.op, CodeConflict, ReasonStaleRevision)
		r.CurrentRevision = &zero
		return r, nil
	case err != nil:
		return Result{}, err
	}
	current := int(row.Revision)
	if row.DeletedAt != nil {
		return w.conflict(ctx, ReasonDeleted, current)
	}
	if current != w.op.ExpectedRevision {
		return w.conflict(ctx, ReasonStaleRevision, current)
	}
	next := current + 1
	if w.op.Action == ActionDelete {
		if err := w.q().DeleteAttempt(ctx, w.tx, store.DeleteAttemptParams{
			MemberID: w.member, ID: id, Revision: int32(next), CommittedAt: w.now,
		}); err != nil {
			return Result{}, err
		}
		return w.record(ctx, id, next, nil)
	}
	c := w.cmd.correction
	if row.Interrupted && (c.Override == nil || *c.Override != "DNF") {
		r := reject(w.op, CodeBadUserInput, ReasonInvalidInput)
		r.detail = "a confirmed interruption stays DNF"
		return r, nil
	}
	incidents, _ := json.Marshal(c.Incidents)
	if err := w.q().UpdateAttemptScoring(ctx, w.tx, store.UpdateAttemptScoringParams{
		MemberID: w.member, ID: id, Incidents: incidents, Override: c.Override,
		Revision: int32(next), CommittedAt: w.now,
	}); err != nil {
		return Result{}, err
	}
	p, err := attemptPayload(row)
	if err != nil {
		return Result{}, err
	}
	p.Incidents, p.Override = c.Incidents, c.Override
	return w.record(ctx, id, next, &p)
}

// record appends the immutable change for the new state and returns the
// receipt. payload nil records a deletion.
func (w writer) record(ctx context.Context, id uuid.UUID, revision int, payload any) (Result, error) {
	params := store.InsertChangeParams{
		MemberID: w.member, Sequence: w.seq, Kind: w.op.Kind, EntityID: id,
		Revision: int32(revision), CommittedAt: w.now,
	}
	switch p := payload.(type) {
	case nil:
		params.DeletedAt = &w.now
	case *AttemptPayload:
		if p == nil {
			params.DeletedAt = &w.now
			break
		}
		params.Payload, _ = json.Marshal(p)
	default:
		params.Payload, _ = json.Marshal(p)
	}
	if err := w.q().InsertChange(ctx, w.tx, params); err != nil {
		return Result{}, err
	}
	return Result{OperationID: w.op.OperationID, Applied: true, EntityID: id, Revision: revision, Sequence: w.seq}, nil
}

// conflict reports the member's own current record or tombstone.
func (w writer) conflict(ctx context.Context, reason string, current int) (Result, error) {
	r := reject(w.op, CodeConflict, reason)
	r.CurrentRevision = &current
	latest, err := w.q().LatestChange(ctx, w.tx, store.LatestChangeParams{
		MemberID: w.member, Kind: w.op.Kind, EntityID: uuid.MustParse(w.op.EntityID),
	})
	if err != nil {
		return Result{}, err
	}
	c := toChange(store.ListChangesRow(latest))
	r.Current = &c
	return r, nil
}

type setupColumns struct {
	PresentationID   uuid.NullUUID
	SetupSource      *string
	Notation         *string
	Generator        *string
	GeneratorVersion *string
}

func attemptRow(p AttemptPayload) setupColumns {
	if p.Setup == nil {
		return setupColumns{}
	}
	s := p.Setup
	return setupColumns{
		PresentationID: uuid.NullUUID{UUID: uuid.MustParse(s.PresentationID), Valid: true},
		SetupSource:    &s.Source, Notation: &s.Notation, Generator: s.Generator, GeneratorVersion: s.Version,
	}
}

// attemptPayload rebuilds the wire record from the stored columns.
func attemptPayload(r store.GetAttemptRow) (AttemptPayload, error) {
	p := AttemptPayload{
		SessionID: r.SessionID.String(), Event: r.Event, Mode: r.Mode,
		OccurredAt: formatTimestamp(r.OccurredAt), SourceOrder: r.SourceOrder, Source: r.Source,
		RawMs: r.RawMs, InspectionMs: r.InspectionMs, Override: r.Override, Interrupted: r.Interrupted,
		Incidents: []Incident{},
	}
	if err := json.Unmarshal(r.Incidents, &p.Incidents); err != nil {
		return AttemptPayload{}, err
	}
	if r.PresentationID.Valid {
		p.Setup = &Setup{
			PresentationID: r.PresentationID.UUID.String(), Source: deref(r.SetupSource),
			Notation: deref(r.Notation), Generator: r.Generator, Version: r.GeneratorVersion,
		}
	}
	return p, nil
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func toChange(r store.ListChangesRow) Change {
	c := Change{
		Sequence: r.Sequence, Kind: r.Kind, EntityID: r.EntityID, Revision: int(r.Revision),
		DeletedAt: r.DeletedAt, CommittedAt: r.CommittedAt.UTC(),
	}
	if r.Payload != nil {
		c.Payload = json.RawMessage(r.Payload)
	}
	if c.DeletedAt != nil {
		t := c.DeletedAt.UTC()
		c.DeletedAt = &t
	}
	return c
}
