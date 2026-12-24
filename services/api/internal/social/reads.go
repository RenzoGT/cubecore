package social

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/social/store"
)

type cursor struct {
	Viewer    uuid.UUID
	Kind      string
	Post      uuid.UUID
	Parent    uuid.NullUUID
	At        time.Time
	ID        uuid.UUID
	ExpiresAt int64
}

func (s *Service) sign(domain string, value any) string {
	raw, err := json.Marshal(value)
	if err != nil {
		panic("social token payload cannot be encoded")
	}
	mac := hmac.New(sha256.New, s.key)
	mac.Write([]byte(domain + "\x00"))
	mac.Write(raw)
	return base64.RawURLEncoding.EncodeToString(raw) + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (s *Service) verify(domain, token string, value any) bool {
	if len(s.key) == 0 || len(token) > 512 {
		return false
	}
	message, signature, ok := strings.Cut(token, ".")
	if !ok {
		return false
	}
	raw, err := base64.RawURLEncoding.DecodeString(message)
	if err != nil {
		return false
	}
	hash, err := base64.RawURLEncoding.DecodeString(signature)
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, s.key)
	mac.Write([]byte(domain + "\x00"))
	mac.Write(raw)
	return hmac.Equal(hash, mac.Sum(nil)) && json.Unmarshal(raw, value) == nil
}

func (s *Service) decodeCursor(after *string, scope cursor) (*time.Time, uuid.NullUUID, error) {
	if after == nil {
		return nil, uuid.NullUUID{}, nil
	}
	var c cursor
	if !s.verify("be4-cursor", *after, &c) || c.Viewer != scope.Viewer || c.Kind != scope.Kind ||
		c.Post != scope.Post || c.Parent != scope.Parent || c.ID == uuid.Nil || c.ExpiresAt <= s.now().Unix() {
		return nil, uuid.NullUUID{}, invalid("INVALID_CURSOR", "restart from the first page")
	}
	return &c.At, uuid.NullUUID{UUID: c.ID, Valid: true}, nil
}

func pageLimit(first *int) (int32, error) {
	if first == nil {
		return 20, nil
	}
	if *first < 1 || *first > 50 {
		return 0, invalid("INVALID_PAGE", "first must be between 1 and 50")
	}
	return int32(*first), nil
}

func makePage[T any](s *Service, nodes []T, limit int32, scope cursor, position func(T) (time.Time, uuid.UUID)) Page[T] {
	hasNext := len(nodes) > int(limit)
	if hasNext {
		nodes = nodes[:limit]
	}
	p := Page[T]{Nodes: nodes, HasNext: hasNext}
	if len(nodes) > 0 {
		scope.At, scope.ID = position(nodes[len(nodes)-1])
		scope.ExpiresAt = s.now().Add(cursorLifetime).Unix()
		token := s.sign("be4-cursor", scope)
		p.EndCursor = &token
	}
	return p
}

func projectedLesson(reviewed map[LessonReference]bool, ref LessonReference) *Lesson {
	fixture, available := reviewed[ref]
	if !available {
		return nil
	}
	return &Lesson{ID: ref.ID, Revision: ref.Revision, Fixture: fixture}
}

func (s *Service) projectPosts(ctx context.Context, db store.DBTX, rows []store.ReadPostsRow) ([]Post, error) {
	var reviewed map[LessonReference]bool
	if s.lessons != nil {
		var refs []LessonReference
		for _, row := range rows {
			if row.LessonID != nil {
				refs = append(refs, LessonReference{ID: *row.LessonID, Revision: int(row.LessonRevision.Int32)})
			}
		}
		if len(refs) != 0 {
			var err error
			reviewed, err = s.lessons.Reviewed(ctx, db, refs)
			if err != nil {
				return nil, err
			}
		}
	}
	posts := make([]Post, 0, len(rows))
	for _, row := range rows {
		post, err := projectPost(row, reviewed)
		if err != nil {
			return nil, err
		}
		posts = append(posts, post)
	}
	return posts, nil
}

func projectPost(row store.ReadPostsRow, reviewed map[LessonReference]bool) (Post, error) {
	p := Post{
		ID: row.ID, Revision: row.Revision, PublishedAt: row.PublishedAt.UTC(), EditedAt: row.EditedAt,
		Author: Member{row.AuthorID, row.Handle, row.DisplayName}, AuthorFollowState: "NONE",
		ReactionCount: row.ReactionCount, CommentCount: row.CommentCount, ViewerSaved: row.ViewerSaved,
		Card: Card{Caption: row.Caption, Audience: row.Audience, RequestFeedback: row.RequestFeedback},
	}
	switch row.FollowState {
	case "accepted":
		p.AuthorFollowState = "ACCEPTED"
	case "pending":
		p.AuthorFollowState = "PENDING"
	}
	if row.ViewerReaction != "" {
		p.ViewerReaction = &row.ViewerReaction
	}
	if row.MediaID.Valid {
		p.Media = &Media{row.MediaID.UUID, row.DurationMs.Int32, row.Width.Int32, row.Height.Int32}
	}
	if row.LessonID != nil {
		p.Lesson = projectedLesson(reviewed, LessonReference{ID: *row.LessonID, Revision: int(row.LessonRevision.Int32)})
	}
	if len(row.Snapshot) > 0 {
		if err := json.Unmarshal(row.Snapshot, &p.Result); err != nil {
			return Post{}, err
		}
	}
	if row.EditedAt != nil {
		p.EditedAt = timePointer(row.EditedAt.UTC())
	}
	return p, nil
}

func (s *Service) readPost(ctx context.Context, db store.DBTX, viewer, id uuid.UUID) (Post, error) {
	rows, err := s.q.ReadPosts(ctx, db, store.ReadPostsParams{
		Viewer: viewer, Feed: "DETAIL", PostID: uuid.NullUUID{UUID: id, Valid: true}, PageLimit: 1,
	})
	if err != nil {
		return Post{}, err
	}
	if len(rows) == 0 {
		return Post{}, errUnavailable
	}
	posts, err := s.projectPosts(ctx, db, rows)
	if err != nil {
		return Post{}, err
	}
	return posts[0], nil
}

func (s *Service) Post(ctx context.Context, value string) (Post, error) {
	p, err := s.actor(ctx)
	if err != nil {
		return Post{}, err
	}
	id, err := parseID(value)
	if err != nil {
		return Post{}, err
	}
	post, err := s.readPost(ctx, s.db, p.MemberID, id)
	return post, mapError(err)
}

func (s *Service) Feed(ctx context.Context, kind string, first *int, after *string) (Page[Post], error) {
	p, err := s.actor(ctx)
	if err != nil {
		return Page[Post]{}, err
	}
	if kind != "FOLLOWING" && kind != "DISCOVERY" && kind != "SAVED" {
		return Page[Post]{}, invalid("INVALID_FEED", "choose a supported feed")
	}
	limit, err := pageLimit(first)
	if err != nil {
		return Page[Post]{}, err
	}
	scope := cursor{Viewer: p.MemberID, Kind: kind}
	at, id, err := s.decodeCursor(after, scope)
	if err != nil {
		return Page[Post]{}, err
	}
	rows, err := s.q.ReadPosts(ctx, s.db, store.ReadPostsParams{
		Viewer: p.MemberID, Feed: kind, AfterTime: at, AfterID: id, PageLimit: limit + 1,
	})
	if err != nil {
		return Page[Post]{}, mapError(err)
	}
	page := makePage(s, rows, limit, scope, func(row store.ReadPostsRow) (time.Time, uuid.UUID) {
		return row.PublishedAt.UTC(), row.ID
	})
	posts, err := s.projectPosts(ctx, s.db, page.Nodes)
	if err != nil {
		return Page[Post]{}, mapError(err)
	}
	return Page[Post]{Nodes: posts, HasNext: page.HasNext, EndCursor: page.EndCursor}, nil
}

func comment(row store.ReadCommentsRow) Comment {
	return Comment{
		ID: row.ID, Author: Member{row.AuthorID, row.Handle, row.DisplayName},
		Text: row.Body, CreatedAt: row.CreatedAt.UTC(), ParentID: row.ParentID, ReplyCount: row.ReplyCount,
	}
}

func (s *Service) readComment(ctx context.Context, tx pgx.Tx, viewer, post, id uuid.UUID) (Comment, error) {
	rows, err := s.q.ReadComments(ctx, tx, store.ReadCommentsParams{
		Viewer: viewer, Post: post, CommentID: uuid.NullUUID{UUID: id, Valid: true}, PageLimit: 1,
	})
	if err != nil {
		return Comment{}, err
	}
	if len(rows) == 0 {
		return Comment{}, errUnavailable
	}
	return comment(rows[0]), nil
}

func (s *Service) Comments(ctx context.Context, postID string, parentID *string, first *int, after *string) (Page[Comment], error) {
	p, err := s.actor(ctx)
	if err != nil {
		return Page[Comment]{}, err
	}
	post, err := parseID(postID)
	if err != nil {
		return Page[Comment]{}, err
	}
	parent, err := optionalID(parentID)
	if err != nil {
		return Page[Comment]{}, err
	}
	limit, err := pageLimit(first)
	if err != nil {
		return Page[Comment]{}, err
	}
	scope := cursor{Viewer: p.MemberID, Kind: "COMMENTS", Post: post, Parent: parent}
	at, id, err := s.decodeCursor(after, scope)
	if err != nil {
		return Page[Comment]{}, err
	}
	var nodes []Comment
	err = s.tx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}, func(tx pgx.Tx) error {
		if _, err := s.readPost(ctx, tx, p.MemberID, post); err != nil {
			return err
		}
		if parent.Valid {
			root, err := s.readComment(ctx, tx, p.MemberID, post, parent.UUID)
			if err != nil {
				return err
			}
			if root.ParentID.Valid {
				return errUnavailable
			}
		}
		rows, err := s.q.ReadComments(ctx, tx, store.ReadCommentsParams{
			Viewer: p.MemberID, Post: post, Parent: parent, AfterTime: at, AfterID: id, PageLimit: limit + 1,
		})
		if err != nil {
			return err
		}
		nodes = make([]Comment, 0, len(rows))
		for _, row := range rows {
			nodes = append(nodes, comment(row))
		}
		return nil
	})
	if err != nil {
		return Page[Comment]{}, err
	}
	return makePage(s, nodes, limit, scope, func(c Comment) (time.Time, uuid.UUID) { return c.CreatedAt, c.ID }), nil
}

func (s *Service) Reactions(ctx context.Context, postID string, first *int, after *string) (Page[Reaction], error) {
	p, err := s.actor(ctx)
	if err != nil {
		return Page[Reaction]{}, err
	}
	post, err := parseID(postID)
	if err != nil {
		return Page[Reaction]{}, err
	}
	limit, err := pageLimit(first)
	if err != nil {
		return Page[Reaction]{}, err
	}
	scope := cursor{Viewer: p.MemberID, Kind: "REACTIONS", Post: post}
	_, id, err := s.decodeCursor(after, scope)
	if err != nil {
		return Page[Reaction]{}, err
	}
	var nodes []Reaction
	err = s.tx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}, func(tx pgx.Tx) error {
		item, err := s.readPost(ctx, tx, p.MemberID, post)
		if err != nil {
			return err
		}
		if item.Author.ID != p.MemberID {
			return errUnavailable
		}
		rows, err := s.q.ReadReactions(ctx, tx, store.ReadReactionsParams{Viewer: p.MemberID, Post: post, AfterID: id, PageLimit: limit + 1})
		if err != nil {
			return err
		}
		nodes = make([]Reaction, 0, len(rows))
		for _, row := range rows {
			nodes = append(nodes, Reaction{Member{row.MemberID, row.Handle, row.DisplayName}, row.Kind})
		}
		return nil
	})
	if err != nil {
		return Page[Reaction]{}, err
	}
	return makePage(s, nodes, limit, scope, func(r Reaction) (time.Time, uuid.UUID) { return time.Time{}, r.Member.ID }), nil
}
