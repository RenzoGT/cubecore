package social

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/learn"
)

type Candidate struct {
	Caption         string
	RequestFeedback bool
	Audience        string
	MediaID         *string
	Attempt         *AttemptReference
	Share           []string
	Lesson          *LessonReference
}

type AttemptReference struct {
	ID       string
	Revision int
}

type LessonReference struct {
	ID       string
	Revision int
}

// Lessons returns whether a reviewed revision may appear and labels fixture
// revisions. An external provider is not called from a publish transaction.
type Lessons interface {
	Reviewed(ctx context.Context, db learn.Queryer, id string, revision int) (available, fixture bool, err error)
}

type Edit struct {
	Caption  string
	Audience string
}

type Lesson struct {
	ID       string
	Revision int
	Fixture  bool
}

type Average struct {
	EffectiveMs *int64
	DNF         bool
}

type Result struct {
	Event       string
	Source      string
	RawMs       *int64
	Penalty     string
	EffectiveMs *int64
	Scramble    *string
	Ao5         *Average
	Ao12        *Average
}

type Media struct {
	ID         uuid.UUID
	DurationMs int32
	Width      int32
	Height     int32
}

type Card struct {
	Caption         string
	Audience        string
	RequestFeedback bool
	Lesson          *Lesson
	Media           *Media
	Result          *Result
}

func (c Card) Solve() bool { return c.Media != nil && c.Result != nil }

type Preview struct {
	Card
	ID        uuid.UUID
	ExpiresAt time.Time
	Shared    []string
	Excluded  []string
}

type Receipt struct {
	ID       uuid.UUID
	Revision int32
	Deleted  bool
}

type Member struct {
	ID          uuid.UUID
	Handle      string
	DisplayName string
}

type Post struct {
	Card
	ID                uuid.UUID
	Revision          int32
	Author            Member
	AuthorFollowState string
	PublishedAt       time.Time
	EditedAt          *time.Time
	ReactionCount     int32
	CommentCount      int32
	ViewerReaction    *string
	ViewerSaved       bool
}

type Comment struct {
	ID         uuid.UUID
	Author     Member
	Text       string
	CreatedAt  time.Time
	ParentID   uuid.NullUUID
	ReplyCount int32
}

type Reaction struct {
	Member Member
	Kind   string
}

type Page[T any] struct {
	Nodes     []T
	EndCursor *string
	HasNext   bool
}

type UploadInput struct {
	OperationID string
	Bytes       int
	MediaType   string
	DurationMs  *int
}

type Upload struct {
	ID        uuid.UUID
	State     string
	Expected  int32
	Received  int32
	ExpiresAt time.Time
	Failure   *string
}

type Grant struct {
	URL         string
	ExpiresAt   time.Time
	ContentType string
}

// MediaProcessor operates on objects already accepted by the upload adapter.
// Its output is interpreted and validated by the media state machine.
type MediaProcessor interface {
	Process(ctx context.Context, mediaType string, video []byte) (MediaMetadata, error)
	Poster() []byte
}

type MediaMetadata struct {
	DurationMs int32
	Width      int32
	Height     int32
	Failure    string
}

type OutboxEvent struct {
	ID     uuid.UUID
	PostID uuid.UUID
	Actor  uuid.UUID
	Kind   string
}
