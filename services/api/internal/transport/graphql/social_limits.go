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
		if fields > 1 {
			return &gqlerror.Error{
				Message:    "select at most one social field per request",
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
