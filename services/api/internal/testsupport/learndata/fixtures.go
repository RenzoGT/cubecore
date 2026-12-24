// Package learndata reads the approved synthetic catalog examples from the
// repository. It is only used by tests and never seeds a running service.
package learndata

import (
	"encoding/json"
	"os"
	"testing"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/learn"
)

type Revision struct {
	Revision    int
	ReviewedAt  time.Time
	PublishedAt time.Time
	WithdrawnAt *time.Time
	Content     json.RawMessage
}

type Lesson struct {
	learn.LessonIdentity
	CurrentRevision *int
	Revisions       []Revision
}

func Read(t testing.TB) []Lesson {
	t.Helper()
	raw, err := os.ReadFile("../../../../docs/harness/proposals/learn-v1/fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures struct{ Lessons []Lesson }
	if err := json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	return fixtures.Lessons
}
