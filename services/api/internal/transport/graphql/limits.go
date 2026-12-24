package graphql

import (
	"context"

	gql "github.com/99designs/gqlgen/graphql"
	"github.com/vektah/gqlparser/v2/ast"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

// trainingFields are the root fields whose batch and page limits only hold
// when a document selects one of them once.
var trainingFields = map[string]bool{
	"syncTraining":     true,
	"trainingChanges":  true,
	"trainingSnapshot": true,
}

// MaxTrainingFields is how many training root fields one document may
// select in total, aliases and fragments included.
const MaxTrainingFields = 1

// trainingFieldLimit rejects, after validation and before any resolver runs,
// a document whose operations select the training fields more than once in
// total. Without it, aliases would multiply the 50-operation batch and the
// 50-change page.
type trainingFieldLimit struct{}

var (
	_ gql.HandlerExtension        = trainingFieldLimit{}
	_ gql.OperationContextMutator = trainingFieldLimit{}
)

func (trainingFieldLimit) ExtensionName() string               { return "TrainingFieldLimit" }
func (trainingFieldLimit) Validate(gql.ExecutableSchema) error { return nil }

func (trainingFieldLimit) MutateOperationContext(_ context.Context, rc *gql.OperationContext) *gqlerror.Error {
	n := 0
	if rc.Doc != nil {
		// Every operation of the document counts, not only the selected one,
		// so the rule reads the same for every operationName.
		for _, op := range rc.Doc.Operations {
			n += countTrainingFields(op.SelectionSet)
		}
	}
	if n <= MaxTrainingFields {
		return nil
	}
	return &gqlerror.Error{
		Message: "select at most one training field per request",
		Extensions: map[string]any{
			"code":   "BAD_USER_INPUT",
			"reason": "QUERY_TOO_COMPLEX",
		},
	}
}

// countTrainingFields counts training fields at the root of an operation,
// following inline fragments and fragment spreads. Validation has already
// rejected fragment cycles. @skip and @include are ignored on purpose: the
// count is syntactic, so it holds for every variable value.
func countTrainingFields(set ast.SelectionSet) int {
	n := 0
	for _, sel := range set {
		switch s := sel.(type) {
		case *ast.Field:
			if trainingFields[s.Name] {
				n++
			}
		case *ast.InlineFragment:
			n += countTrainingFields(s.SelectionSet)
		case *ast.FragmentSpread:
			if s.Definition != nil {
				n += countTrainingFields(s.Definition.SelectionSet)
			}
		}
	}
	return n
}

var learnFields = map[string]bool{
	"learnAlgorithms": true, "learnLesson": true, "learnPaths": true, "learnPath": true,
	"learnResume": true, "saveLearnPosition": true, "setLearnStepDone": true, "setLearnMark": true,
}

type learnFieldLimit struct{}

func (learnFieldLimit) ExtensionName() string               { return "LearnFieldLimit" }
func (learnFieldLimit) Validate(gql.ExecutableSchema) error { return nil }

func (learnFieldLimit) MutateOperationContext(_ context.Context, rc *gql.OperationContext) *gqlerror.Error {
	n := 0
	if rc.Doc != nil {
		for _, op := range rc.Doc.Operations {
			n += countRootFields(op.SelectionSet, learnFields, 2)
		}
	}
	if n <= 1 {
		return nil
	}
	return &gqlerror.Error{
		Message:    "select at most one learning field per request",
		Extensions: map[string]any{"code": "BAD_USER_INPUT", "reason": "QUERY_TOO_COMPLEX"},
	}
}
