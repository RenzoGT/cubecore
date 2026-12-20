package graphql_test

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/vektah/gqlparser/v2"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql"
)

func TestPostsContractExamples(t *testing.T) {
	raw, err := os.ReadFile("../../../docs/posts-examples.json")
	if err != nil {
		t.Fatal(err)
	}
	var examples map[string]json.RawMessage
	if err := json.Unmarshal(raw, &examples); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"beginUpload", "previewPost", "createPost", "following"} {
		var req struct{ Query string }
		if err := json.Unmarshal(examples[name], &req); err != nil {
			t.Fatal(err)
		}
		if _, errs := gqlparser.LoadQuery(schema(t), req.Query); len(errs) > 0 {
			t.Errorf("%s: %v", name, errs)
		}
	}
}

func TestPostsRequireSessionAndRejectAliases(t *testing.T) {
	h := graphql.NewHandler(&graphql.Resolver{}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	for _, tc := range []struct {
		query, code string
		signedIn    bool
	}{
		{"{ postFeed(kind: SAVED) { pageInfo { hasNextPage } } }", "UNAUTHENTICATED", false},
		{"{ postFeed(kind: SAVED) { pageInfo { hasNextPage } } }", "RETRY_LATER", true},
		{"{ post(id: \"one\") {" + strings.Repeat(" id", 130) + " } }", "QUERY_TOO_COMPLEX", true},
		{"{ a: post(id: \"one\") { id } ...Again } fragment Again on Query { b: post(id: \"two\") { id } }", "QUERY_TOO_COMPLEX", true},
	} {
		body, _ := json.Marshal(map[string]string{"query": tc.query})
		r := httptest.NewRequest(http.MethodPost, "/graphql", bytes.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		if tc.signedIn {
			r = r.WithContext(identity.WithPrincipal(r.Context(), identity.Principal{MemberID: uuid.New()}))
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		var response struct {
			Errors []struct{ Extensions map[string]any }
		}
		if json.Unmarshal(w.Body.Bytes(), &response) != nil || len(response.Errors) != 1 {
			t.Fatalf("invalid error response: %s", w.Body)
		}
		ext := response.Errors[0].Extensions
		if w.Code != 200 || (ext["code"] != tc.code && ext["reason"] != tc.code) {
			t.Fatalf("want %s, got HTTP %d: %s", tc.code, w.Code, w.Body)
		}
	}
}
