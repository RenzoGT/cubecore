package social

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/social/store"
)

func (s *Service) lockVisiblePost(ctx context.Context, tx pgx.Tx, viewer, id uuid.UUID) (Post, error) {
	row, err := s.q.LockPost(ctx, tx, id)
	if err != nil {
		return Post{}, err
	}
	if row.AuthorID != viewer {
		// Profile changes and removal of accepted follows serialize with the
		// authorization used for a write or a new media grant.
		if _, err := s.q.LockMember(ctx, tx, row.AuthorID); err != nil {
			return Post{}, err
		}
		if err := s.q.LockFollow(ctx, tx, store.LockFollowParams{FollowerID: viewer, FollowedID: row.AuthorID}); err != nil {
			return Post{}, err
		}
	}
	return s.readPost(ctx, tx, viewer, id)
}

func (s *Service) setState(ctx context.Context, id uuid.UUID, op operation, max int64, apply func(pgx.Tx, uuid.UUID) error) (Post, error) {
	var view Post
	err := s.write(ctx, func(tx pgx.Tx, p identity.Principal, _ store.LockMemberRow) error {
		current, err := s.lockVisiblePost(ctx, tx, p.MemberID, id)
		if err != nil {
			return err
		}
		old, err := s.replay(ctx, tx, p.MemberID, op)
		if err != nil {
			return err
		}
		if old != nil {
			view = current
			return nil
		}
		if err := s.limit(ctx, tx, p.MemberID, op.name, max); err != nil {
			return err
		}
		if err := apply(tx, p.MemberID); err != nil {
			return err
		}
		if err := s.record(ctx, tx, p.MemberID, op, id, 0); err != nil {
			return err
		}
		view, err = s.readPost(ctx, tx, p.MemberID, id)
		return err
	})
	return view, err
}

func (s *Service) React(ctx context.Context, postID string, reaction *string, key string) (Post, error) {
	id, err := parseID(postID)
	if err != nil {
		return Post{}, err
	}
	if reaction != nil {
		switch *reaction {
		case "LIKE", "LOVE", "FIRE", "CLAP":
		default:
			return Post{}, invalid("INVALID_REACTION", "choose a supported reaction")
		}
	}
	op, err := newOperation("react", key, struct {
		Post     uuid.UUID
		Reaction *string
	}{id, reaction})
	if err != nil {
		return Post{}, err
	}
	return s.setState(ctx, id, op, 60, func(tx pgx.Tx, member uuid.UUID) error {
		if reaction == nil {
			_, err := s.q.DeleteReaction(ctx, tx, store.DeleteReactionParams{PostID: id, MemberID: member})
			return err
		}
		n, err := s.q.UpsertReaction(ctx, tx, store.UpsertReactionParams{PostID: id, MemberID: member, Kind: *reaction})
		if err != nil || n == 0 {
			return err
		}
		return s.emit(ctx, tx, member, id, "REACTED")
	})
}

func (s *Service) Save(ctx context.Context, postID string, saved bool, key string) (Post, error) {
	id, err := parseID(postID)
	if err != nil {
		return Post{}, err
	}
	op, err := newOperation("save", key, struct {
		Post  uuid.UUID
		Saved bool
	}{id, saved})
	if err != nil {
		return Post{}, err
	}
	return s.setState(ctx, id, op, 60, func(tx pgx.Tx, member uuid.UUID) error {
		if saved {
			return s.q.InsertSave(ctx, tx, store.InsertSaveParams{MemberID: member, PostID: id})
		}
		return s.q.DeleteSave(ctx, tx, store.DeleteSaveParams{MemberID: member, PostID: id})
	})
}

func (s *Service) AddComment(ctx context.Context, postID string, parentID *string, body, key string) (Comment, error) {
	id, err := parseID(postID)
	if err != nil {
		return Comment{}, err
	}
	parent, err := optionalID(parentID)
	if err != nil {
		return Comment{}, err
	}
	body, err = cleanText(body, 1000, true)
	if err != nil {
		return Comment{}, err
	}
	op, err := newOperation("comment", key, struct {
		Post   uuid.UUID
		Parent uuid.NullUUID
		Text   string
	}{id, parent, body})
	if err != nil {
		return Comment{}, err
	}
	var result Comment
	err = s.write(ctx, func(tx pgx.Tx, p identity.Principal, _ store.LockMemberRow) error {
		if _, err := s.lockVisiblePost(ctx, tx, p.MemberID, id); err != nil {
			return err
		}
		old, err := s.replay(ctx, tx, p.MemberID, op)
		if err != nil {
			return err
		}
		if old != nil {
			result, err = s.readComment(ctx, tx, p.MemberID, id, old.EntityID)
			return err
		}
		if err := s.limit(ctx, tx, p.MemberID, op.name, 20); err != nil {
			return err
		}
		if parent.Valid {
			root, err := s.readComment(ctx, tx, p.MemberID, id, parent.UUID)
			if err != nil {
				return err
			}
			if root.ParentID.Valid {
				return invalid("REPLY_DEPTH", "reply to a root comment")
			}
		}
		commentID := uuid.New()
		if err := s.q.InsertComment(ctx, tx, store.InsertCommentParams{
			ID: commentID, PostID: id, AuthorID: p.MemberID, ParentID: parent, Body: body, CreatedAt: s.now(),
		}); err != nil {
			return err
		}
		if err := s.record(ctx, tx, p.MemberID, op, commentID, 0); err != nil {
			return err
		}
		if err := s.emit(ctx, tx, p.MemberID, id, "COMMENTED"); err != nil {
			return err
		}
		result, err = s.readComment(ctx, tx, p.MemberID, id, commentID)
		return err
	})
	return result, err
}

func (s *Service) Block(ctx context.Context, memberID string, blocked bool, key string) (bool, error) {
	target, err := parseID(memberID)
	if err != nil {
		return false, err
	}
	op, err := newOperation("block", key, struct {
		Target  uuid.UUID
		Blocked bool
	}{target, blocked})
	if err != nil {
		return false, err
	}
	err = s.write(ctx, func(tx pgx.Tx, p identity.Principal, _ store.LockMemberRow) error {
		if target == p.MemberID {
			return invalid("SELF_BLOCK", "select another member")
		}
		if _, err := s.q.LockMember(ctx, tx, target); err != nil {
			return err
		}
		old, err := s.replay(ctx, tx, p.MemberID, op)
		if err != nil || old != nil {
			return err
		}
		if err := s.limit(ctx, tx, p.MemberID, op.name, 30); err != nil {
			return err
		}
		if blocked {
			if err := s.q.InsertBlock(ctx, tx, store.InsertBlockParams{BlockerID: p.MemberID, BlockedID: target}); err != nil {
				return err
			}
			if err := s.q.DeletePairFollows(ctx, tx, store.DeletePairFollowsParams{FollowerID: p.MemberID, FollowedID: target}); err != nil {
				return err
			}
		} else if err := s.q.DeleteBlock(ctx, tx, store.DeleteBlockParams{BlockerID: p.MemberID, BlockedID: target}); err != nil {
			return err
		}
		return s.record(ctx, tx, p.MemberID, op, target, 0)
	})
	return blocked, err
}

// DispatchOne gives a downstream indexer a durable, content-free event. The
// sink deduplicates by ID and must reauthorize each eventual recipient before
// storing, delivering or returning any projection. Deletion is an invalidation.
func (s *Service) DispatchOne(ctx context.Context, consume func(context.Context, OutboxEvent) error) (bool, error) {
	now := s.now()
	lease := uuid.NullUUID{UUID: uuid.New(), Valid: true}
	row, err := s.q.ClaimOutbox(ctx, s.db, store.ClaimOutboxParams{
		LeaseID: lease, LeaseUntil: timePointer(now.Add(time.Minute)), Now: &now,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, mapError(err)
	}
	if err := consume(ctx, OutboxEvent{row.ID, row.PostID, row.ActorID, row.Kind}); err != nil {
		return true, err
	}
	n, err := s.q.AckOutbox(ctx, s.db, store.AckOutboxParams{ID: row.ID, LeaseID: lease, Now: timePointer(s.now())})
	if err != nil || n != 1 {
		return true, ErrClosed
	}
	return true, nil
}
