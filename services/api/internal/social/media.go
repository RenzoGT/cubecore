package social

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/social/store"
)

const (
	maxUploadBytes   = 32 << 20
	maxDurationMS    = 600_000
	uploadLifetime   = 15 * time.Minute
	grantLifetime    = time.Minute
	draftRetention   = 24 * time.Hour
	mediaLease       = 30 * time.Second
	maxMediaAttempts = 3
)

type mediaToken struct {
	ID          uuid.UUID
	Purpose     string
	Expires     int64
	Owner       uuid.UUID
	Bytes       int32
	ContentType string
}

func mediaProjection(m store.SocialMedium) *Media {
	return &Media{m.ID, m.DurationMs.Int32, m.Width.Int32, m.Height.Int32}
}

func mimeType(t string) string {
	switch t {
	case "MP4":
		return "video/mp4"
	case "WEBM":
		return "video/webm"
	default:
		return ""
	}
}

func (s *Service) status(m store.SocialMedium) Upload {
	state := m.State
	if state == "UPLOADING" && !s.now().Before(m.UploadExpiresAt) {
		state = "EXPIRED"
	}
	return Upload{m.ID, state, m.BytesExpected, m.BytesReceived, m.UploadExpiresAt.UTC(), m.Failure}
}

func (s *Service) url(path string, token mediaToken) string {
	return path + "?grant=" + url.QueryEscape(s.sign("be4-media-grant", token))
}

func (s *Service) BeginUpload(ctx context.Context, in UploadInput) (Upload, *Grant, error) {
	if s == nil || s.processor == nil {
		return Upload{}, nil, ErrClosed
	}
	if in.Bytes <= 0 || in.Bytes > maxUploadBytes || mimeType(in.MediaType) == "" ||
		(in.DurationMs != nil && (*in.DurationMs <= 0 || *in.DurationMs > maxDurationMS)) {
		return Upload{}, nil, invalid("UPLOAD_LIMIT", "unsupported media type, size or duration")
	}
	op, err := newOperation("begin-upload", in.OperationID, in)
	if err != nil {
		return Upload{}, nil, err
	}
	var media store.SocialMedium
	err = s.write(ctx, func(tx pgx.Tx, p identity.Principal, _ store.LockMemberRow) error {
		old, err := s.replay(ctx, tx, p.MemberID, op)
		if err != nil {
			return err
		}
		if old != nil {
			media, err = s.q.ReadOwnedMedia(ctx, tx, store.ReadOwnedMediaParams{ID: old.EntityID, OwnerID: p.MemberID})
			return err
		}
		if err := s.limit(ctx, tx, p.MemberID, op.name, 8); err != nil {
			return err
		}
		n, err := s.q.CountOpenMedia(ctx, tx, p.MemberID)
		if err != nil {
			return err
		}
		if n >= 8 {
			return apperror.Throttled(time.Minute)
		}
		now := s.now().Truncate(time.Second)
		media, err = s.q.InsertMedia(ctx, tx, store.InsertMediaParams{
			ID: uuid.New(), OwnerID: p.MemberID, MediaType: in.MediaType, BytesExpected: int32(in.Bytes),
			UploadExpiresAt: now.Add(uploadLifetime), RetainUntil: now.Add(draftRetention),
		})
		if err != nil {
			return err
		}
		return s.record(ctx, tx, p.MemberID, op, media.ID, 0)
	})
	if err != nil {
		return Upload{}, nil, err
	}
	status := s.status(media)
	if status.State != "UPLOADING" {
		return status, nil, nil
	}
	t := mediaToken{media.ID, "UPLOAD", status.ExpiresAt.Unix(), media.OwnerID, media.BytesExpected, mimeType(media.MediaType)}
	return status, &Grant{s.url("/media/upload", t), status.ExpiresAt, t.ContentType}, nil
}

func (s *Service) UploadStatus(ctx context.Context, mediaID string) (Upload, error) {
	p, err := s.actor(ctx)
	if err != nil {
		return Upload{}, err
	}
	id, err := parseID(mediaID)
	if err != nil {
		return Upload{}, err
	}
	row, err := s.q.ReadOwnedMedia(ctx, s.db, store.ReadOwnedMediaParams{ID: id, OwnerID: p.MemberID})
	return s.status(row), mapError(err)
}

func (s *Service) Abandon(ctx context.Context, mediaID, key string) (Upload, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return Upload{}, err
	}
	op, err := newOperation("abandon", key, id)
	if err != nil {
		return Upload{}, err
	}
	var row store.SocialMedium
	err = s.write(ctx, func(tx pgx.Tx, p identity.Principal, _ store.LockMemberRow) error {
		row, err = s.q.LockOwnedMedia(ctx, tx, store.LockOwnedMediaParams{ID: id, OwnerID: p.MemberID})
		if err != nil {
			return err
		}
		old, err := s.replay(ctx, tx, p.MemberID, op)
		if err != nil || old != nil {
			return err
		}
		linked, err := s.q.MediaLinked(ctx, tx, uuid.NullUUID{UUID: id, Valid: true})
		if err != nil {
			return err
		}
		if linked {
			return invalid("MEDIA_LINKED", "media belongs to a published post")
		}
		if err := s.limit(ctx, tx, p.MemberID, op.name, 20); err != nil {
			return err
		}
		row, err = s.expire(ctx, tx, id)
		if err != nil {
			return err
		}
		return s.record(ctx, tx, p.MemberID, op, id, 0)
	})
	return s.status(row), err
}

func (s *Service) extendRetention(ctx context.Context, tx pgx.Tx, id uuid.UUID) error {
	return s.q.ExtendRetention(ctx, tx, store.ExtendRetentionParams{ID: id, UntilAt: s.now().Add(grantLifetime)})
}

func (s *Service) MediaGrant(ctx context.Context, postID, purpose string) (Grant, error) {
	if s == nil || s.processor == nil {
		return Grant{}, ErrClosed
	}
	id, err := parseID(postID)
	if err != nil {
		return Grant{}, err
	}
	if purpose != "POSTER" && purpose != "PLAYBACK" {
		return Grant{}, invalid("INVALID_PURPOSE", "choose a supported media purpose")
	}
	var grant Grant
	err = s.write(ctx, func(tx pgx.Tx, p identity.Principal, _ store.LockMemberRow) error {
		item, err := s.lockVisiblePost(ctx, tx, p.MemberID, id)
		if err != nil {
			return err
		}
		if item.Media == nil {
			return errUnavailable
		}
		expires := s.now().Truncate(time.Second).Add(grantLifetime)
		t := mediaToken{ID: item.Media.ID, Purpose: purpose, Expires: expires.Unix()}
		grant = Grant{URL: s.url("/media/view", t), ExpiresAt: expires}
		return nil
	})
	return grant, err
}

func (s *Service) expire(ctx context.Context, tx pgx.Tx, id uuid.UUID) (store.SocialMedium, error) {
	row, err := s.q.ExpireMedia(ctx, tx, id)
	if err != nil {
		return row, err
	}
	return row, s.q.DeleteLocalObject(ctx, tx, id)
}

func (s *Service) acceptUpload(ctx context.Context, t mediaToken, data []byte) error {
	return s.tx(ctx, pgx.TxOptions{}, func(tx pgx.Tx) error {
		m, err := s.q.LockOwnedMedia(ctx, tx, store.LockOwnedMediaParams{ID: t.ID, OwnerID: t.Owner})
		if err != nil {
			return err
		}
		if m.State == "EXPIRED" || !s.now().Before(m.UploadExpiresAt) ||
			m.BytesExpected != int32(len(data)) || mimeType(m.MediaType) != t.ContentType {
			return errUnavailable
		}
		if m.State != "UPLOADING" {
			old, err := s.q.ReadLocalObject(ctx, tx, m.ID)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && !bytes.Equal(old, data)) {
				return errConflict
			}
			return err
		}
		if _, err := s.q.InsertLocalObject(ctx, tx, store.InsertLocalObjectParams{MediaID: m.ID, Video: data}); err != nil {
			return err
		}
		return s.q.StartProcessing(ctx, tx, m.ID)
	})
}

type providerEvent struct {
	ID       uuid.UUID
	MediaID  uuid.UUID
	LeaseID  uuid.UUID
	Metadata MediaMetadata
}

// applyProviderEvent verifies the provider boundary before touching storage.
// Only the current, unexpired lease can complete a job. A stale event may be
// acknowledged without affecting the existing terminal state.
func (s *Service) applyProviderEvent(ctx context.Context, proof string) error {
	var event providerEvent
	if !s.verify("be4-local-provider-event", proof, &event) ||
		event.ID == uuid.Nil || event.MediaID == uuid.Nil || event.LeaseID == uuid.Nil {
		return errUnavailable
	}
	hash := digest(event)
	return s.tx(ctx, pgx.TxOptions{}, func(tx pgx.Tx) error {
		m, err := s.q.LockMediaByID(ctx, tx, event.MediaID)
		if err != nil {
			return err
		}
		old, err := s.q.GetMediaEvent(ctx, tx, store.GetMediaEventParams{ID: event.ID, MediaID: event.MediaID})
		if err == nil {
			if !bytes.Equal(old, hash) {
				return errConflict
			}
			return nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if m.State != "PROCESSING" || !m.LeaseID.Valid || m.LeaseID.UUID != event.LeaseID ||
			m.LeaseUntil == nil || !s.now().Before(*m.LeaseUntil) {
			return nil
		}
		n, err := s.q.InsertMediaEvent(ctx, tx, store.InsertMediaEventParams{
			ID: event.ID, MediaID: m.ID, Digest: hash, CreatedAt: s.now(),
		})
		if err != nil {
			return err
		}
		if n == 0 {
			return errConflict
		}
		meta := event.Metadata
		finish := store.FinishMediaParams{ID: m.ID, State: "READY"}
		switch {
		case meta.Failure == "INVALID_VIDEO" || meta.Failure == "LIMIT_EXCEEDED" || meta.Failure == "PROCESSING_FAILED":
			finish.Failure = &meta.Failure
		case meta.DurationMs <= 0 || meta.Width <= 0 || meta.Height <= 0 || meta.Failure != "":
			reason := "INVALID_VIDEO"
			finish.Failure = &reason
		case meta.DurationMs > maxDurationMS || meta.Width > 4096 || meta.Height > 4096:
			reason := "LIMIT_EXCEEDED"
			finish.Failure = &reason
		default:
			finish.DurationMs = pgtype.Int4{Int32: meta.DurationMs, Valid: true}
			finish.Width = pgtype.Int4{Int32: meta.Width, Valid: true}
			finish.Height = pgtype.Int4{Int32: meta.Height, Valid: true}
		}
		if finish.Failure != nil {
			finish.State = "FAILED"
			if err := s.q.DeleteLocalObject(ctx, tx, m.ID); err != nil {
				return err
			}
		}
		return s.q.FinishMedia(ctx, tx, finish)
	})
}

// ProcessOne reconciles missing completions by claiming a retry or failing an
// exhausted job. The processor always runs outside a database transaction.
func (s *Service) ProcessOne(ctx context.Context) (bool, error) {
	if s.processor == nil {
		return false, nil
	}
	now := s.now()
	lease := uuid.New()
	row, err := s.q.ClaimMedia(ctx, s.db, store.ClaimMediaParams{
		LeaseID: lease, LeaseUntil: now.Add(mediaLease), Now: &now, AttemptLimit: maxMediaAttempts,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, mapError(err)
	}
	if row.State == "FAILED" {
		return true, nil
	}
	video, err := s.q.ReadLocalObject(ctx, s.db, row.ID)
	var metadata MediaMetadata
	switch {
	case err == nil:
		metadata, err = s.processor.Process(ctx, row.MediaType, video)
	case errors.Is(err, pgx.ErrNoRows):
		metadata.Failure, err = "PROCESSING_FAILED", nil
	}
	if err != nil {
		if row.Attempts < maxMediaAttempts {
			return true, ErrClosed
		}
		metadata = MediaMetadata{Failure: "PROCESSING_FAILED"}
	}
	event := providerEvent{uuid.New(), row.ID, lease, metadata}
	return true, s.applyProviderEvent(ctx, s.sign("be4-local-provider-event", event))
}

func (s *Service) Cleanup(ctx context.Context) error {
	return s.tx(ctx, pgx.TxOptions{}, func(tx pgx.Tx) error {
		now := s.now()
		ids, err := s.q.ClaimExpiredMedia(ctx, tx, store.ClaimExpiredMediaParams{Now: now, AttemptLimit: maxMediaAttempts})
		if err != nil {
			return err
		}
		for _, id := range ids {
			// The row is locked. Use a fresh statement snapshot to catch a
			// post that committed while the cleanup statement took its lock.
			linked, err := s.q.MediaLinked(ctx, tx, uuid.NullUUID{UUID: id, Valid: true})
			if err != nil {
				return err
			}
			if !linked {
				if _, err := s.expire(ctx, tx, id); err != nil {
					return err
				}
			}
		}
		return s.q.DeleteExpiredPreviews(ctx, tx, now)
	})
}

// MediaHandler serves bearer URLs only when the local adapter is explicitly
// installed. The router logs the static endpoint, never the query string.
func (s *Service) MediaHandler() http.Handler {
	slots := make(chan struct{}, 4)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if s.processor == nil {
			http.NotFound(w, r)
			return
		}
		var t mediaToken
		if !s.verify("be4-media-grant", r.URL.Query().Get("grant"), &t) || t.Expires <= s.now().Unix() {
			http.NotFound(w, r)
			return
		}
		select {
		case slots <- struct{}{}:
			defer func() { <-slots }()
		default:
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		switch {
		case r.URL.Path == "/media/upload" && r.Method == http.MethodPut && t.Purpose == "UPLOAD":
			s.uploadHTTP(w, r, t)
		case r.URL.Path == "/media/view" && (r.Method == http.MethodGet || r.Method == http.MethodHead) &&
			(t.Purpose == "POSTER" || t.Purpose == "PLAYBACK"):
			s.viewHTTP(w, r, t)
		default:
			http.NotFound(w, r)
		}
	})
}

func (s *Service) uploadHTTP(w http.ResponseWriter, r *http.Request, t mediaToken) {
	switch {
	case r.ContentLength > int64(t.Bytes):
		w.WriteHeader(http.StatusRequestEntityTooLarge)
		return
	case r.ContentLength != int64(t.Bytes):
		w.WriteHeader(http.StatusBadRequest)
		return
	case r.Header.Get("Content-Type") != t.ContentType:
		w.WriteHeader(http.StatusUnsupportedMediaType)
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, int64(t.Bytes)))
	if err != nil || len(data) != int(t.Bytes) {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	err = s.acceptUpload(r.Context(), t, data)
	if err == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	switch apperror.CodeOf(err) {
	case apperror.Unavailable:
		w.WriteHeader(http.StatusNotFound)
	case "IDEMPOTENCY_CONFLICT":
		w.WriteHeader(http.StatusConflict)
	default:
		w.WriteHeader(http.StatusServiceUnavailable)
	}
}

func (s *Service) viewHTTP(w http.ResponseWriter, r *http.Request, t mediaToken) {
	kind, video, err := s.readMediaObject(r.Context(), t.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	contentType := mimeType(kind)
	if t.Purpose == "POSTER" {
		contentType, video = "image/png", s.processor.Poster()
	}
	w.Header().Set("Content-Type", contentType)
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(video))
}

func (s *Service) readMediaObject(ctx context.Context, id uuid.UUID) (string, []byte, error) {
	row, err := s.q.ReadReadyObject(ctx, s.db, id)
	return row.MediaType, row.Video, err
}
