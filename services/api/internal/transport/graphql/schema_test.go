package graphql_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/vektah/gqlparser/v2/ast"

	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/graph"
)

func schema(t *testing.T) *ast.Schema {
	t.Helper()
	return graph.NewExecutableSchema(graph.Config{Resolvers: &graphql.Resolver{}}).Schema()
}

// API-01: the viewer exposes exactly the reviewed fields and nothing private.
func TestViewerExposesOnlyReviewedFields(t *testing.T) {
	viewer := schema(t).Types["Viewer"]
	if viewer == nil {
		t.Fatal("Viewer type missing")
	}
	var got []string
	for _, f := range viewer.Fields {
		if !strings.HasPrefix(f.Name, "__") {
			got = append(got, f.Name)
		}
	}
	want := []string{"id", "handle", "displayName", "createdAt"}
	if !slices.Equal(got, want) {
		t.Fatalf("Viewer fields = %v, want %v", got, want)
	}
}

func TestSchemaHasNoPrivateMemberFields(t *testing.T) {
	private := []string{"status", "email", "password", "passwordhash", "handlenormalized", "token", "session"}
	// training-v1 fixes status as the outcome of one sync operation
	// (APPLIED or REJECTED). It never carries account state.
	reviewed := []string{"TrainingReceipt.status", "TrainingRejection.status"}
	for name, def := range schema(t).Types {
		if strings.HasPrefix(name, "__") {
			continue
		}
		for _, f := range def.Fields {
			if slices.Contains(reviewed, name+"."+f.Name) {
				continue
			}
			if slices.Contains(private, strings.ToLower(f.Name)) {
				t.Errorf("%s.%s exposes private data", name, f.Name)
			}
		}
	}
}

func TestMeRequiresAuthentication(t *testing.T) {
	me := schema(t).Query.Fields.ForName("me")
	if me == nil {
		t.Fatal("Query.me missing")
	}
	if me.Directives.ForName("authenticated") == nil {
		t.Fatal("Query.me is not marked @authenticated")
	}
	if !me.Type.NonNull || me.Type.Name() != "Viewer" {
		t.Fatalf("Query.me type = %s, want Viewer!", me.Type.String())
	}
}

func TestEveryQueryFieldIsAuthenticated(t *testing.T) {
	for _, f := range schema(t).Query.Fields {
		if strings.HasPrefix(f.Name, "__") {
			continue
		}
		if f.Directives.ForName("authenticated") == nil {
			t.Errorf("Query.%s has no @authenticated directive; login is mandatory", f.Name)
		}
	}
}

func TestEveryMutationFieldIsAuthenticated(t *testing.T) {
	m := schema(t).Mutation
	if m == nil {
		t.Fatal("Mutation type missing")
	}
	for _, f := range m.Fields {
		if !strings.HasPrefix(f.Name, "__") && f.Directives.ForName("authenticated") == nil {
			t.Errorf("Mutation.%s has no @authenticated directive", f.Name)
		}
	}
}

// Mutations never accept an actor: the member always comes from the session.
func TestNoMutationTakesAnActor(t *testing.T) {
	for _, f := range schema(t).Mutation.Fields {
		for _, a := range f.Arguments {
			switch strings.ToLower(a.Name) {
			case "actor", "viewer", "viewerid", "ownerid", "followedid", "me":
				t.Errorf("Mutation.%s takes %s", f.Name, a.Name)
			}
		}
	}
}

func TestMemberSummaryIsMinimal(t *testing.T) {
	var got []string
	for _, f := range schema(t).Types["MemberSummary"].Fields {
		got = append(got, f.Name)
	}
	if want := []string{"id", "handle", "displayName"}; !slices.Equal(got, want) {
		t.Fatalf("MemberSummary fields = %v, want %v", got, want)
	}
}

// training-v1: every training field requires a session and takes no member
// argument, so the owner can only come from the session.
func TestTrainingFieldsRequireAuthenticationAndTakeNoOwner(t *testing.T) {
	s := schema(t)
	fields := map[string]*ast.FieldDefinition{
		"syncTraining":     s.Mutation.Fields.ForName("syncTraining"),
		"trainingChanges":  s.Query.Fields.ForName("trainingChanges"),
		"trainingSnapshot": s.Query.Fields.ForName("trainingSnapshot"),
	}
	for name, f := range fields {
		if f == nil {
			t.Fatalf("%s missing", name)
		}
		if f.Directives.ForName("authenticated") == nil {
			t.Errorf("%s is not marked @authenticated", name)
		}
		if !f.Type.NonNull {
			t.Errorf("%s must be non-null", name)
		}
		for _, a := range f.Arguments {
			if l := strings.ToLower(a.Name); strings.Contains(l, "member") || strings.Contains(l, "owner") {
				t.Errorf("%s takes an owner argument %s", name, a.Name)
			}
		}
	}
	input := s.Types["TrainingOperationInput"]
	var got []string
	for _, f := range input.Fields {
		got = append(got, f.Name)
	}
	want := []string{"operationId", "kind", "entityId", "action", "expectedRevision", "payload"}
	if !slices.Equal(got, want) {
		t.Fatalf("TrainingOperationInput fields = %v, want %v", got, want)
	}
}
