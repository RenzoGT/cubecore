package learn

import (
	"encoding/json"
	"os"
	"slices"
	"strings"
	"testing"
)

func TestPublicationGate(t *testing.T) {
	raw, err := os.ReadFile("../../../../docs/harness/proposals/learn-v1/fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures struct {
		Lessons []struct {
			Kind      string
			Revisions []struct{ Content json.RawMessage }
		}
	}
	if err := json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, lesson := range fixtures.Lessons {
		for _, revision := range lesson.Revisions {
			if _, _, err := validateContent(lesson.Kind, revision.Content); err != nil {
				t.Fatalf("fixture %s rejected: %v", lesson.Kind, err)
			}
		}
	}
	source := string(fixtures.Lessons[0].Revisions[0].Content)
	for _, tc := range []struct{ name, from, to string }{
		{"missing nullable", `"adjustment": null, `, ""},
		{"unknown nested", `"adjustment": null`, `"adjustment": null, "private": "text"`},
		{"unknown layout", `"LAST_LAYER"`, `"SIDE"`},
		{"wrong orientation", `"YELLOW"`, `"WHITE"`},
		{"wrong setup", `R U2 R' U' R U' R'`, "R"},
		{"wrong adjustment", `"adjustment": "U"`, `"adjustment": "U2"`},
		{"wrong goal", `"LAST_LAYER_ORIENTED"`, `"EXACT_SOLVED"`},
		{"group gap", `[4, 7]`, `[5, 7]`},
		{"group bounds", `[4, 7]`, `[4, 999]`},
		{"blank text", `"Sune"`, `" "`},
		{"control character", `"Sune"`, `"Sune\t"`},
		{"unknown locale", `"EN"`, `"IT"`},
		{"locale array length", `"sections": []`, `"sections": [{"algorithm":null}]`},
		{"missing tip", `"fingerTip": null, `, ""},
		{"notation groups", `L' U2 L U L' U L`, `(L' U2) L U L' U L`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			changed := strings.Replace(source, tc.from, tc.to, 1)
			if changed == source {
				t.Fatal("test mutation did not change fixture")
			}
			if _, _, err := validateContent("CASE", []byte(changed)); err == nil {
				t.Fatal("publication gate accepted mutated fixture")
			}
		})
	}
}

func TestCubeFacelets(t *testing.T) {
	// Compare against the reference data, including all intermediate steps.
	raw, err := os.ReadFile("../../../../docs/architecture/fixtures/sune-facelets.json")
	if err != nil {
		t.Fatal(err)
	}
	var reference struct {
		Setup, Solution string
		States          []struct{ U, R, F, D, L, B string }
	}
	if err := json.Unmarshal(raw, &reference); err != nil {
		t.Fatal(err)
	}
	setup, err := notation(reference.Setup)
	if err != nil {
		t.Fatal(err)
	}
	solution, err := notation(reference.Solution)
	if err != nil || len(solution) != 7 {
		t.Fatalf("Sune must use 7 turns: %v, %v", solution, err)
	}
	var want []string
	for _, state := range reference.States {
		want = append(want, state.U+state.R+state.F+state.D+state.L+state.B)
	}
	got := make([]string, 0, 8)
	for i := 0; i <= len(solution); i++ {
		got = append(got, facelets(append(slices.Clone(setup), solution[:i]...)))
	}
	if !slices.Equal(got, want) {
		t.Fatalf("Sune facelet boundaries differ from reference: %v", got)
	}
}
