// Package relationships owns profiles, visibility and follow approval
// (PROFILE-01 to PROFILE-06). The actor always comes from the session.
//
// Access is the one audience decision for content owned by a member. Every
// direct, nested, saved, feed and media read must call it with the current
// viewer. Posts, media and feeds arrive with BE4 and must not cache it.
package relationships

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/relationships/store"
)

// Stored values.
const (
	VisibilityPublic  = "public"
	VisibilityPrivate = "private"
	StatsAudience     = "audience"
	StatsOnlyMe       = "only_me"
	statePending      = "pending"
	stateAccepted     = "accepted"
)

// FollowState is the viewer-facing relationship state.
type FollowState string

// Follow states.
const (
	FollowNone     FollowState = "NONE"
	FollowPending  FollowState = "PENDING"
	FollowAccepted FollowState = "ACCEPTED"
)

// Page sizes.
const (
	DefaultPage = 20
	MaxPage     = 50
)

var (
	errNotFound   = apperror.New(apperror.NotFound, "not found")
	errSelf       = apperror.WithReason(apperror.BadUserInput, "SELF_FOLLOW", "you cannot follow yourself")
	errBadCursor  = apperror.WithReason(apperror.BadUserInput, "INVALID_CURSOR", "invalid cursor")
	errBadInput   = apperror.WithReason(apperror.BadUserInput, "INVALID_INPUT", "invalid input")
	errBadName    = apperror.WithReason(apperror.BadUserInput, "DISPLAY_NAME_INVALID", "display names use 1 to 50 characters")
	errBadPageArg = apperror.WithReason(apperror.BadUserInput, "INVALID_PAGE", "first must be between 1 and 50")
)

// Decision is what one viewer may see of one owner's content.
type Decision struct {
	IsOwner           bool
	CanViewContent    bool
	CanViewStatistics bool
}

// Decide is the pure audience policy. Public means visible to signed-in
// members. A pending request grants nothing.
func Decide(viewer, owner uuid.UUID, visibility, statistics string, viewerFollow FollowState) Decision {
	if viewer == owner {
		return Decision{IsOwner: true, CanViewContent: true, CanViewStatistics: true}
	}
	content := visibility == VisibilityPublic || viewerFollow == FollowAccepted
	return Decision{CanViewContent: content, CanViewStatistics: content && statistics == StatsAudience}
}

// DB is the transaction-capable handle, normally *pgxpool.Pool.
type DB interface {
	store.DBTX
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Service implements profile reads and relationship commands.
type Service struct {
	db        DB
	q         *store.Queries
	cursorKey []byte
	now       func() time.Time
}

// NewService returns a service. cursorKey authenticates page cursors; nil
// uses a random per-process key, so cursors do not survive a restart.
func NewService(db DB, cursorKey []byte, now func() time.Time) *Service {
	if cursorKey == nil {
		cursorKey = make([]byte, 32)
		_, _ = rand.Read(cursorKey)
	}
	if now == nil {
		now = time.Now
	}
	return &Service{db: db, q: store.New(), cursorKey: cursorKey, now: now}
}

// Profile is a member as seen by one viewer.
type Profile struct {
	ID                   uuid.UUID
	Handle               string
	DisplayName          string
	Visibility           string
	StatisticsVisibility string
	ViewerFollow         FollowState
	FollowsViewer        bool
	Decision
}

func (s *Service) clock() time.Time { return s.now().UTC().Truncate(time.Microsecond) }

func mapErr(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, pgx.ErrNoRows):
		return errNotFound
	}
	if _, ok := apperror.As(err); ok {
		return err
	}
	if database.IsUnavailable(err) {
		return apperror.Wrap(apperror.Unavailable, "service temporarily unavailable", err)
	}
	return apperror.Wrap(apperror.Internal, "internal error", err)
}

func (s *Service) followState(ctx context.Context, q store.DBTX, follower, followed uuid.UUID) (FollowState, error) {
	st, err := s.q.GetFollowState(ctx, q, store.GetFollowStateParams{FollowerID: follower, FollowedID: followed})
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return FollowNone, nil
	case err != nil:
		return "", err
	case st == stateAccepted:
		return FollowAccepted, nil
	}
	return FollowPending, nil
}

func (s *Service) view(ctx context.Context, q store.DBTX, viewer uuid.UUID, row store.GetProfileByIDRow) (Profile, error) {
	p := Profile{
		ID: row.ID, Handle: row.Handle, DisplayName: row.DisplayName,
		Visibility: row.Visibility, StatisticsVisibility: row.StatisticsVisibility, ViewerFollow: FollowNone,
	}
	if viewer != row.ID {
		allowed, err := s.q.PairUnblocked(ctx, q, store.PairUnblockedParams{Viewer: viewer, Member: row.ID})
		if err != nil {
			return Profile{}, err
		}
		if !allowed {
			return Profile{}, errNotFound
		}
		if p.ViewerFollow, err = s.followState(ctx, q, viewer, row.ID); err != nil {
			return Profile{}, err
		}
		back, err := s.followState(ctx, q, row.ID, viewer)
		if err != nil {
			return Profile{}, err
		}
		p.FollowsViewer = back == FollowAccepted
	}
	p.Decision = Decide(viewer, row.ID, row.Visibility, row.StatisticsVisibility, p.ViewerFollow)
	return p, nil
}

// ProfileByHandle finds an active member by handle, case-insensitively.
func (s *Service) ProfileByHandle(ctx context.Context, viewer uuid.UUID, handle string) (Profile, error) {
	if len(handle) > 64 {
		return Profile{}, errNotFound
	}
	row, err := s.q.GetProfileByHandle(ctx, s.db, strings.ToLower(handle))
	if err != nil {
		return Profile{}, mapErr(err)
	}
	p, err := s.view(ctx, s.db, viewer, store.GetProfileByIDRow(row))
	return p, mapErr(err)
}

// ProfileByID finds an active member by ID.
func (s *Service) ProfileByID(ctx context.Context, viewer, member uuid.UUID) (Profile, error) {
	row, err := s.q.GetProfileByID(ctx, s.db, member)
	if err != nil {
		return Profile{}, mapErr(err)
	}
	p, err := s.view(ctx, s.db, viewer, row)
	return p, mapErr(err)
}

// Access returns the current decision for viewer on owner's content. A
// missing or suspended owner yields NOT_FOUND. Call it on every read.
func (s *Service) Access(ctx context.Context, viewer, owner uuid.UUID) (Decision, error) {
	p, err := s.ProfileByID(ctx, viewer, owner)
	if err != nil {
		return Decision{}, err
	}
	return p.Decision, nil
}

// Counts are accepted follower and following totals.
type Counts struct{ Followers, Following int }

// Counts returns the totals, or nil when the viewer may not see them.
func (s *Service) Counts(ctx context.Context, viewer, owner uuid.UUID) (*Counts, error) {
	d, err := s.Access(ctx, viewer, owner)
	if err != nil || !d.CanViewContent {
		return nil, err
	}
	row, err := s.q.CountFollows(ctx, s.db, store.CountFollowsParams{FollowedID: owner, Viewer: viewer})
	if err != nil {
		return nil, mapErr(err)
	}
	return &Counts{Followers: int(row.Followers), Following: int(row.Following)}, nil
}

// Summary is the public part of a member.
type Summary struct {
	ID          uuid.UUID
	Handle      string
	DisplayName string
	At          time.Time
}

// Page is a keyset page.
type Page struct {
	Nodes       []Summary
	EndCursor   *string
	HasNextPage bool
}

type cursor struct {
	Kind   string    `json:"k"`
	Owner  uuid.UUID `json:"o"`
	Viewer uuid.UUID `json:"v"`
	At     time.Time `json:"t"`
	ID     uuid.UUID `json:"i"`
}

func (s *Service) encodeCursor(c cursor) string {
	raw, _ := json.Marshal(c)
	m := hmac.New(sha256.New, s.cursorKey)
	m.Write(raw)
	return base64.RawURLEncoding.EncodeToString(raw) + "." + base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

// decodeCursor accepts only cursors this server issued for the same kind,
// owner and viewer.
func (s *Service) decodeCursor(v *string, kind string, owner, viewer uuid.UUID) (*cursor, error) {
	if v == nil {
		return nil, nil
	}
	parts := strings.Split(*v, ".")
	if len(parts) != 2 || len(*v) > 512 {
		return nil, errBadCursor
	}
	raw, err1 := base64.RawURLEncoding.DecodeString(parts[0])
	mac, err2 := base64.RawURLEncoding.DecodeString(parts[1])
	if err1 != nil || err2 != nil {
		return nil, errBadCursor
	}
	m := hmac.New(sha256.New, s.cursorKey)
	m.Write(raw)
	if !hmac.Equal(mac, m.Sum(nil)) {
		return nil, errBadCursor
	}
	var c cursor
	if err := json.Unmarshal(raw, &c); err != nil || c.Kind != kind || c.Owner != owner || c.Viewer != viewer {
		return nil, errBadCursor
	}
	return &c, nil
}

func pageSize(first *int) (int, error) {
	if first == nil {
		return DefaultPage, nil
	}
	if *first < 1 || *first > MaxPage {
		return 0, errBadPageArg
	}
	return *first, nil
}

type listRow = store.ListFollowersRow

func (s *Service) page(rows []listRow, n int, kind string, owner, viewer uuid.UUID) Page {
	p := Page{Nodes: []Summary{}}
	if len(rows) > n {
		p.HasNextPage = true
		rows = rows[:n]
	}
	for _, r := range rows {
		p.Nodes = append(p.Nodes, Summary{ID: r.ID, Handle: r.Handle, DisplayName: r.DisplayName, At: r.RequestedAt})
	}
	if len(rows) > 0 {
		last := rows[len(rows)-1]
		c := s.encodeCursor(cursor{Kind: kind, Owner: owner, Viewer: viewer, At: last.RequestedAt, ID: last.ID})
		p.EndCursor = &c
	}
	return p
}

// Followers lists accepted followers, or returns nil when the viewer may
// not see them. Access is rechecked on every page.
func (s *Service) Followers(ctx context.Context, viewer, owner uuid.UUID, first *int, after *string) (*Page, error) {
	n, err := pageSize(first)
	if err != nil {
		return nil, err
	}
	c, err := s.decodeCursor(after, "followers", owner, viewer)
	if err != nil {
		return nil, err
	}
	d, err := s.Access(ctx, viewer, owner)
	if err != nil || !d.CanViewContent {
		return nil, err
	}
	params := store.ListFollowersParams{FollowedID: owner, Viewer: viewer, PageLimit: int32(n + 1)}
	if c != nil {
		params.AfterTime, params.AfterID = &c.At, uuid.NullUUID{UUID: c.ID, Valid: true}
	}
	rows, err := s.q.ListFollowers(ctx, s.db, params)
	if err != nil {
		return nil, mapErr(err)
	}
	p := s.page(rows, n, "followers", owner, viewer)
	return &p, nil
}

// FollowRequests lists pending requests addressed to the viewer.
func (s *Service) FollowRequests(ctx context.Context, viewer uuid.UUID, first *int, after *string) (Page, error) {
	n, err := pageSize(first)
	if err != nil {
		return Page{}, err
	}
	c, err := s.decodeCursor(after, "requests", viewer, viewer)
	if err != nil {
		return Page{}, err
	}
	params := store.ListPendingRequestsParams{FollowedID: viewer, PageLimit: int32(n + 1)}
	if c != nil {
		params.AfterTime, params.AfterID = &c.At, uuid.NullUUID{UUID: c.ID, Valid: true}
	}
	rows, err := s.q.ListPendingRequests(ctx, s.db, params)
	if err != nil {
		return Page{}, mapErr(err)
	}
	converted := make([]listRow, len(rows))
	for i, r := range rows {
		converted[i] = listRow(r)
	}
	return s.page(converted, n, "requests", viewer, viewer), nil
}

func (s *Service) inTx(ctx context.Context, fn func(q store.DBTX) error) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return mapErr(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx); err != nil {
		return mapErr(err)
	}
	return mapErr(tx.Commit(ctx))
}

// ProfileUpdate changes optional profile fields. Handles are immutable.
type ProfileUpdate struct {
	DisplayName          *string
	Visibility           *string
	StatisticsVisibility *string
}

// UpdateProfile changes the viewer's own profile.
func (s *Service) UpdateProfile(ctx context.Context, viewer uuid.UUID, in ProfileUpdate) (Profile, error) {
	p := store.UpdateProfileParams{ID: viewer, UpdatedAt: s.clock()}
	if in.DisplayName != nil {
		name := strings.TrimSpace(*in.DisplayName)
		if !validName(name) {
			return Profile{}, errBadName
		}
		p.DisplayName = &name
	}
	if in.Visibility != nil {
		if *in.Visibility != VisibilityPublic && *in.Visibility != VisibilityPrivate {
			return Profile{}, errBadInput
		}
		p.Visibility = in.Visibility
	}
	if in.StatisticsVisibility != nil {
		if *in.StatisticsVisibility != StatsAudience && *in.StatisticsVisibility != StatsOnlyMe {
			return Profile{}, errBadInput
		}
		p.StatisticsVisibility = in.StatisticsVisibility
	}
	if err := s.q.UpdateProfile(ctx, s.db, p); err != nil {
		return Profile{}, mapErr(err)
	}
	return s.ProfileByID(ctx, viewer, viewer)
}

// RequestFollow follows a public member at once or leaves one pending
// request for a private member. Repeating it changes nothing.
func (s *Service) RequestFollow(ctx context.Context, viewer, target uuid.UUID) (Profile, error) {
	if viewer == target {
		return Profile{}, errSelf
	}
	err := s.inTx(ctx, func(q store.DBTX) error {
		t, err := s.q.LockProfile(ctx, q, target)
		if err != nil {
			return err
		}
		allowed, err := s.q.PairUnblocked(ctx, q, store.PairUnblockedParams{Viewer: viewer, Member: target})
		if err != nil {
			return err
		}
		if !allowed {
			return errNotFound
		}
		state := statePending
		if t.Visibility == VisibilityPublic {
			state = stateAccepted
		}
		_, err = s.q.InsertFollow(ctx, q, store.InsertFollowParams{
			FollowerID: viewer, FollowedID: target, State: state, RequestedAt: s.clock(),
		})
		return err
	})
	if err != nil {
		return Profile{}, err
	}
	return s.ProfileByID(ctx, viewer, target)
}

// DecideFollow accepts or declines a pending request addressed to the
// viewer. Nobody else can decide it: the actor is the followed member.
func (s *Service) DecideFollow(ctx context.Context, viewer, requester uuid.UUID, accept bool) (FollowState, error) {
	var changed int64
	err := s.inTx(ctx, func(q store.DBTX) error {
		if _, err := s.q.LockProfile(ctx, q, viewer); err != nil {
			return err
		}
		var err error
		if accept {
			now := s.clock()
			changed, err = s.q.AcceptFollow(ctx, q, store.AcceptFollowParams{FollowerID: requester, FollowedID: viewer, AcceptedAt: &now})
		} else {
			changed, err = s.q.DeletePendingFollow(ctx, q, store.DeletePendingFollowParams{FollowerID: requester, FollowedID: viewer})
		}
		return err
	})
	switch {
	case err != nil:
		return "", err
	case changed == 0:
		return "", errNotFound
	case accept:
		return FollowAccepted, nil
	}
	return FollowNone, nil
}

// Unfollow removes the viewer's follow or pending request.
func (s *Service) Unfollow(ctx context.Context, viewer, target uuid.UUID) (Profile, error) {
	if _, err := s.q.DeleteFollow(ctx, s.db, store.DeleteFollowParams{FollowerID: viewer, FollowedID: target}); err != nil {
		return Profile{}, mapErr(err)
	}
	return s.ProfileByID(ctx, viewer, target)
}

// RemoveFollower removes member's follow of, or request to, the viewer.
func (s *Service) RemoveFollower(ctx context.Context, viewer, member uuid.UUID) (bool, error) {
	n, err := s.q.DeleteFollow(ctx, s.db, store.DeleteFollowParams{FollowerID: member, FollowedID: viewer})
	return n > 0, mapErr(err)
}

func validName(name string) bool {
	if name == "" || len([]rune(name)) > 50 {
		return false
	}
	for _, r := range name {
		if r < 0x20 || r == 0x7f || (r >= 0x80 && r < 0xa0) || r == '\u2028' || r == '\u2029' {
			return false
		}
	}
	return true
}
