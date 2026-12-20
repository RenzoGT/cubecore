package graphql

import (
	"context"

	gql "github.com/99designs/gqlgen/graphql"
	"github.com/vektah/gqlparser/v2/ast"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

var socialFields = map[string]bool{
	"uploadStatus": true, "post": true, "postFeed": true,
	"postComments": true, "postReactions": true, "postMediaGrant": true,
	"beginUpload": true, "abandonUpload": true, "previewPost": true,
	"createPost": true, "previewPostEdit": true, "editPost": true, "deletePost": true,
	"setPostReaction": true, "setPostSaved": true, "addPostComment": true,
	"setMemberBlocked": true,
}

type socialFieldLimit struct{}

var _ gql.OperationContextMutator = socialFieldLimit{}

func (socialFieldLimit) ExtensionName() string               { return "SocialFieldLimit" }
func (socialFieldLimit) Validate(gql.ExecutableSchema) error { return nil }

func (socialFieldLimit) MutateOperationContext(_ context.Context, rc *gql.OperationContext) *gqlerror.Error {
	if rc.Doc == nil {
		return nil
	}
	fields := 0
	for _, op := range rc.Doc.Operations {
		fields += countRootFields(op.SelectionSet, socialFields, 2)
		if fields > 1 || (fields == 1 && socialSelectionCount(op.SelectionSet, 129) > 128) {
			return &gqlerror.Error{
				Message:    "select one social field with at most 128 selections",
				Extensions: map[string]any{"code": "BAD_USER_INPUT", "reason": "QUERY_TOO_COMPLEX"},
			}
		}
	}
	return nil
}

// Memoization bounds work for documents with repeated fragment spreads.
func countRootFields(set ast.SelectionSet, names map[string]bool, limit int) int {
	memo := make(map[*ast.FragmentDefinition]int)
	var count func(ast.SelectionSet) int
	count = func(set ast.SelectionSet) int {
		n := 0
		for _, sel := range set {
			switch s := sel.(type) {
			case *ast.Field:
				if names[s.Name] {
					n++
				}
			case *ast.InlineFragment:
				n += count(s.SelectionSet)
			case *ast.FragmentSpread:
				if s.Definition == nil {
					continue
				}
				got, ok := memo[s.Definition]
				if !ok {
					got = count(s.Definition.SelectionSet)
					memo[s.Definition] = got
				}
				n += got
			}
			if n >= limit {
				return limit
			}
		}
		return n
	}
	return count(set)
}

// Count expanded selections beneath social roots. A bounded count also keeps
// alias-heavy projections from multiplying a full 50-item page unchecked.
func socialSelectionCount(set ast.SelectionSet, limit int) int {
	type fragmentScope struct {
		def  *ast.FragmentDefinition
		root bool
	}
	memo := make(map[fragmentScope]int)
	var measure func(ast.SelectionSet, bool) int
	measure = func(set ast.SelectionSet, root bool) int {
		n := 0
		for _, sel := range set {
			switch s := sel.(type) {
			case *ast.Field:
				if !root || socialFields[s.Name] {
					n += 1 + measure(s.SelectionSet, false)
				}
			case *ast.InlineFragment:
				n += measure(s.SelectionSet, root)
			case *ast.FragmentSpread:
				if s.Definition != nil {
					key := fragmentScope{s.Definition, root}
					value, ok := memo[key]
					if !ok {
						value = measure(s.Definition.SelectionSet, root)
						memo[key] = value
					}
					n += value
				}
			}
			if n >= limit {
				return limit
			}
		}
		return n
	}
	return measure(set, true)
}
