package graphql

import (
	"strings"

	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/model"
)

func learnCards(page learn.Page) *model.LearnCaseConnection {
	nodes := make([]model.LearnCaseCard, 0, len(page.Cards))
	for _, card := range page.Cards {
		nodes = append(nodes, model.LearnCaseCard{
			ID: card.ID.String(), Slug: card.Slug, Category: model.LearnCategory(card.Category),
			Revision: card.Revision, Number: card.Number, Title: card.Title,
			Diagram: &model.LearnDiagram{
				Kind: model.LearnDiagramKind(card.Diagram.Kind), Facelets: card.Diagram.Facelets, Alt: card.Alt,
			},
			VariantKey: card.Variant.Key, Adjustment: card.Variant.Adjustment, Algorithm: card.Variant.Algorithm,
			MoveCount: strings.Count(card.Variant.Algorithm, " ") + 1,
			Viewer:    &model.LearnLessonViewer{},
		})
	}
	return &model.LearnCaseConnection{
		Nodes: nodes, PageInfo: &model.PageInfo{EndCursor: page.EndCursor, HasNextPage: page.HasNext},
	}
}

func learnLesson(lesson learn.Lesson, locale model.LearnLocale) model.LearnLessonResult {
	viewer := &model.LearnLessonViewer{}
	if lesson.WithdrawnAt != nil {
		return &model.LearnWithdrawnLesson{
			ID: lesson.ID.String(), Revision: lesson.Revision, CurrentRevision: lesson.CurrentRevision,
			Category: model.LearnCategory(lesson.Category), WithdrawnAt: lesson.WithdrawnAt.UTC(), Viewer: viewer,
		}
	}
	c := lesson.Content
	text := c.Texts[string(locale)]
	result := &model.LearnLesson{
		ID: lesson.ID.String(), Slug: lesson.Slug, Kind: model.LearnLessonKind(lesson.Kind),
		Revision: lesson.Revision, CurrentRevision: lesson.CurrentRevision, Locale: locale,
		Title: text.Title, Summary: text.Summary, ReviewedAt: lesson.ReviewedAt.UTC(),
		Credit:   &model.LearnCredit{Author: c.Credit.Author, License: c.Credit.License},
		Sections: make([]model.LearnSection, 0, len(c.Sections)), Viewer: viewer,
	}
	for i, section := range c.Sections {
		block := text.Sections[i]
		result.Sections = append(result.Sections, model.LearnSection{
			Title: block.Title, Body: block.Body, Algorithm: section.Algorithm,
		})
	}
	if lesson.Kind == "CASE" {
		result.Case = &model.LearnCase{
			Event: lesson.Event, Category: model.LearnCategory(lesson.Category), Number: lesson.Number, Setup: c.Setup,
			Orientation: &model.LearnOrientation{
				Up: model.LearnFace(c.Orientation.Up), Front: model.LearnFace(c.Orientation.Front),
				UpColor: model.LearnColor(c.Orientation.UpColor), FrontColor: model.LearnColor(c.Orientation.FrontColor),
			},
			Diagram: &model.LearnDiagram{
				Kind: model.LearnDiagramKind(c.Diagram.Kind), Facelets: c.Diagram.Facelets, Alt: text.DiagramAlt,
			},
			Recognition: text.Recognition, Grip: text.Grip, Variants: make([]model.LearnVariant, 0, len(c.Variants)),
		}
		for i, v := range c.Variants {
			local := text.Variants[i]
			groups := make([]model.LearnMoveGroup, 0, len(v.Groups))
			for i, rangeOfMoves := range v.Groups {
				block := local.Groups[i]
				groups = append(groups, model.LearnMoveGroup{
					From: rangeOfMoves[0], To: rangeOfMoves[1], Title: block.Title, Body: block.Body,
				})
			}
			result.Case.Variants = append(result.Case.Variants, model.LearnVariant{
				Key: v.Key, Label: local.Label, Adjustment: v.Adjustment, StartFacelets: v.StartFacelets, Algorithm: v.Algorithm,
				MoveCount: strings.Count(v.Algorithm, " ") + 1, Goal: model.LearnGoal(v.Goal), Groups: groups, FingerTip: local.FingerTip,
			})
		}
	}
	return result
}
