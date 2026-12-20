package graphql

import (
	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/model"
)

func postCandidate(in model.PostCandidateInput) social.Candidate {
	c := social.Candidate{
		Caption: in.Caption, RequestFeedback: in.RequestFeedback, Audience: string(in.Audience), MediaID: in.MediaID,
		Share: make([]string, 0, len(in.Share)),
	}
	for _, field := range in.Share {
		c.Share = append(c.Share, string(field))
	}
	if in.Attempt != nil {
		c.Attempt = &social.AttemptReference{ID: in.Attempt.AttemptID, Revision: in.Attempt.Revision}
	}
	if in.Lesson != nil {
		c.Lesson = &social.LessonReference{ID: in.Lesson.LessonID, Revision: in.Lesson.Revision}
	}
	return c
}

func postEdit(in model.EditPostCandidateInput) social.Edit {
	return social.Edit{Caption: in.Caption, Audience: string(in.Audience)}
}

func postMedia(m *social.Media) *model.PostMedia {
	if m == nil {
		return nil
	}
	return &model.PostMedia{ID: m.ID.String(), Kind: model.PostMediaKindVideo, DurationMs: int(m.DurationMs), Width: int(m.Width), Height: int(m.Height)}
}

func postLesson(l *social.Lesson) *model.PostLesson {
	if l == nil {
		return nil
	}
	return &model.PostLesson{LessonID: l.ID, Revision: l.Revision, Fixture: l.Fixture}
}

func postMillis(ms *int64) *float64 {
	if ms == nil {
		return nil
	}
	v := float64(*ms)
	return &v
}

func postAverage(a *social.Average) *model.PostAverage {
	if a == nil {
		return nil
	}
	return &model.PostAverage{EffectiveMs: postMillis(a.EffectiveMs), Dnf: a.DNF}
}

func postResult(result *social.Result) *model.PostResult {
	if result == nil {
		return nil
	}
	return &model.PostResult{
		Event: result.Event, Source: model.PostResultSource(result.Source), RawMs: postMillis(result.RawMs),
		Penalty: model.PostResultPenalty(result.Penalty), EffectiveMs: postMillis(result.EffectiveMs),
		Scramble: result.Scramble, Ao5: postAverage(result.Ao5), Ao12: postAverage(result.Ao12),
	}
}

func shares(fields []string) []model.PostShareField {
	out := make([]model.PostShareField, 0, len(fields))
	for _, field := range fields {
		out = append(out, model.PostShareField(field))
	}
	return out
}

func postPreview(p social.Preview, err error) (*model.PostPreview, error) {
	if err != nil {
		return nil, err
	}
	return &model.PostPreview{
		PreviewID: p.ID.String(), ExpiresAt: p.ExpiresAt, Caption: p.Caption, Audience: model.PostAudience(p.Audience),
		RequestFeedback: p.RequestFeedback, Solve: p.Solve(), Shared: shares(p.Shared), Excluded: shares(p.Excluded),
		Media: postMedia(p.Media), Lesson: postLesson(p.Lesson), Result: postResult(p.Result),
	}, nil
}

func postReceipt(p social.Receipt, err error) (*model.PostReceipt, error) {
	if err != nil {
		return nil, err
	}
	return &model.PostReceipt{PostID: p.ID.String(), Revision: int(p.Revision), Deleted: p.Deleted}, nil
}

func postMember(m social.Member) *model.MemberSummary {
	return &model.MemberSummary{ID: m.ID.String(), Handle: m.Handle, DisplayName: m.DisplayName}
}

func postView(p social.Post, err error) (*model.Post, error) {
	if err != nil {
		return nil, err
	}
	var reaction *model.PostReactionKind
	if p.ViewerReaction != nil {
		v := model.PostReactionKind(*p.ViewerReaction)
		reaction = &v
	}
	return &model.Post{
		ID: p.ID.String(), Revision: int(p.Revision), Author: postMember(p.Author),
		AuthorFollowState: model.FollowState(p.AuthorFollowState), PublishedAt: p.PublishedAt, EditedAt: p.EditedAt,
		Caption: p.Caption, Audience: model.PostAudience(p.Audience), RequestFeedback: p.RequestFeedback,
		Solve: p.Solve(), Media: postMedia(p.Media), Lesson: postLesson(p.Lesson), Result: postResult(p.Result),
		ReactionCount: int(p.ReactionCount), CommentCount: int(p.CommentCount), ViewerReaction: reaction, ViewerSaved: p.ViewerSaved,
	}, nil
}

func nullableID(id uuid.NullUUID) *string {
	if !id.Valid {
		return nil
	}
	v := id.UUID.String()
	return &v
}

func postComment(c social.Comment, err error) (*model.PostComment, error) {
	if err != nil {
		return nil, err
	}
	return &model.PostComment{
		ID: c.ID.String(), Author: postMember(c.Author), Text: c.Text,
		CreatedAt: c.CreatedAt, ParentID: nullableID(c.ParentID), ReplyCount: int(c.ReplyCount),
	}, nil
}

func postUpload(u social.Upload, err error) (*model.UploadStatus, error) {
	if err != nil {
		return nil, err
	}
	var failure *model.UploadFailure
	if u.Failure != nil {
		v := model.UploadFailure(*u.Failure)
		failure = &v
	}
	return &model.UploadStatus{
		MediaID: u.ID.String(), State: model.UploadState(u.State), BytesExpected: int(u.Expected),
		BytesReceived: int(u.Received), UploadExpiresAt: u.ExpiresAt, Failure: failure,
	}, nil
}
