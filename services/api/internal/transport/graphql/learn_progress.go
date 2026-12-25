package graphql

import (
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/model"
)

func lessonViewer(viewer learn.LessonViewer) *model.LearnLessonViewer {
	out := &model.LearnLessonViewer{Revision: viewer.Revision}
	if viewer.Mark != nil {
		value := model.LearnMark(*viewer.Mark)
		out.Mark = &value
	}
	return out
}

func learnPathCard(card learn.PathCard) model.LearnPathCard {
	return model.LearnPathCard{
		ID: card.ID.String(), Slug: card.Slug, Revision: card.Revision, Title: card.Title,
		Summary: card.Summary, TotalSteps: card.TotalSteps, DoneSteps: card.DoneSteps, Started: card.Started,
	}
}

func learnAvailability(open bool) model.LearnAvailability {
	if open {
		return model.LearnAvailabilityAvailable
	}
	return model.LearnAvailabilityWithdrawn
}

func learnPosition(pos *learn.PathPosition) *model.LearnPosition {
	if pos == nil {
		return nil
	}
	return &model.LearnPosition{
		StepID: pos.StepID.String(), LessonID: pos.LessonID.String(), Availability: learnAvailability(pos.LessonRevision != nil),
		LessonRevision: pos.LessonRevision, VariantKey: pos.VariantKey, MoveIndex: pos.MoveIndex,
		ContentChanged: pos.ContentChanged, SavedAt: pos.SavedAt,
	}
}

func learnPathProgress(progress *learn.PathProgress) *model.LearnPathProgress {
	if progress == nil {
		return nil
	}
	out := &model.LearnPathProgress{
		Revision: progress.Revision, StartedAt: progress.StartedAt, DoneSteps: progress.DoneSteps,
		Completed: progress.Completed, Position: learnPosition(progress.Position),
	}
	if progress.NextStepID != nil {
		next := progress.NextStepID.String()
		out.NextStepID = &next
	}
	return out
}

func learnPath(path *learn.Path, locale model.LearnLocale) *model.LearnPath {
	out := &model.LearnPath{
		ID: path.ID.String(), Slug: path.Slug, Revision: path.Revision, Locale: locale,
		Title: path.Title, Summary: path.Summary, Steps: make([]model.LearnPathStep, 0, len(path.Steps)),
		Viewer: learnPathProgress(path.Viewer),
	}
	for _, step := range path.Steps {
		out.Steps = append(out.Steps, model.LearnPathStep{
			ID: step.ID.String(), Position: step.Position, Title: step.Title, Minutes: step.Minutes,
			LessonID: step.LessonID.String(), Kind: model.LearnLessonKind(step.Kind),
			Availability: learnAvailability(step.Available), Done: step.Done,
		})
	}
	return out
}
