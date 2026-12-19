package training

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

const fixtureAttempt = `{"sessionId":"20000000-0000-4000-8000-000000000001","event":"333","mode":"REGULAR","occurredAt":"2026-12-19T12:01:00.000Z","sourceOrder":1,"source":"TIMER","rawMs":8000,"inspectionMs":12000,"incidents":[],"override":null,"interrupted":false,"setup":{"presentationId":"40000000-0000-4000-8000-000000000001","source":"GENERATED","notation":"R U R'","generator":"fixture","version":"1"}}`

func attemptOp(payload string) Operation {
	return Operation{
		OperationID: "50000000-0000-4000-8000-000000000001", Kind: KindAttempt,
		EntityID: "30000000-0000-4000-8000-000000000001", Action: ActionCreate, Payload: json.RawMessage(payload),
	}
}

func edit(t *testing.T, payload string, f func(map[string]any)) string {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal([]byte(payload), &m); err != nil {
		t.Fatal(err)
	}
	f(m)
	b, _ := json.Marshal(m)
	return string(b)
}

func check(op Operation) error {
	c, err := parse(op)
	if err != nil {
		return err
	}
	return c.validate()
}

func TestFixtureAttemptIsValid(t *testing.T) {
	if err := check(attemptOp(fixtureAttempt)); err != nil {
		t.Fatal(err)
	}
}

// Every training-v1 payload rule rejects the command as a whole.
func TestPayloadRules(t *testing.T) {
	cases := map[string]func(map[string]any){
		"unknown key owner":           func(m map[string]any) { m["owner"] = "x" },
		"unknown key effectiveMs":     func(m map[string]any) { m["effectiveMs"] = 8000 },
		"missing explicit null":       func(m map[string]any) { delete(m, "override") },
		"missing setup":               func(m map[string]any) { delete(m, "setup") },
		"event":                       func(m map[string]any) { m["event"] = "444" },
		"mode":                        func(m map[string]any) { m["mode"] = "regular" },
		"timestamp without millis":    func(m map[string]any) { m["occurredAt"] = "2026-12-19T12:01:00Z" },
		"timestamp with offset":       func(m map[string]any) { m["occurredAt"] = "2026-12-19T13:01:00.000+01:00" },
		"zero source order":           func(m map[string]any) { m["sourceOrder"] = 0 },
		"fractional raw":              func(m map[string]any) { m["rawMs"] = 8000.5 },
		"unsafe integer":              func(m map[string]any) { m["rawMs"] = json.Number("9007199254740992") },
		"zero raw":                    func(m map[string]any) { m["rawMs"] = 0 },
		"string raw":                  func(m map[string]any) { m["rawMs"] = "8000" },
		"null raw without DNF":        func(m map[string]any) { m["rawMs"] = nil },
		"negative inspection":         func(m map[string]any) { m["inspectionMs"] = -1 },
		"manual with inspection":      func(m map[string]any) { m["source"] = "MANUAL" },
		"interrupted without DNF":     func(m map[string]any) { m["interrupted"] = true },
		"null interrupted":            func(m map[string]any) { m["interrupted"] = nil },
		"bad override":                func(m map[string]any) { m["override"] = "PLUS_FOUR" },
		"timer without setup":         func(m map[string]any) { m["setup"] = nil },
		"blank notation":              func(m map[string]any) { m["setup"].(map[string]any)["notation"] = "  " },
		"control character":           func(m map[string]any) { m["setup"].(map[string]any)["notation"] = "R\u0000U" },
		"generated without generator": func(m map[string]any) { m["setup"].(map[string]any)["generator"] = nil },
		"manual setup with generator": func(m map[string]any) { m["setup"].(map[string]any)["source"] = "MANUAL" },
		"uppercase presentation": func(m map[string]any) {
			m["setup"].(map[string]any)["presentationId"] = "4000000A-0000-4000-8000-000000000001"
		},
		"unknown setup key": func(m map[string]any) { m["setup"].(map[string]any)["video"] = "x" },
		"duplicate incident": func(m map[string]any) {
			in := map[string]any{"id": "60000000-0000-4000-8000-000000000001", "reason": "FINISH", "penalty": "PLUS_TWO"}
			m["incidents"] = []any{in, in}
		},
		"incident reason": func(m map[string]any) {
			m["incidents"] = []any{map[string]any{"id": "60000000-0000-4000-8000-000000000001", "reason": "LATE", "penalty": "PLUS_TWO"}}
		},
		"incident extra key": func(m map[string]any) {
			m["incidents"] = []any{map[string]any{"id": "60000000-0000-4000-8000-000000000001", "reason": "FINISH", "penalty": "DNF", "x": 1}}
		},
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			if err := check(attemptOp(edit(t, fixtureAttempt, mutate))); err == nil {
				t.Fatal("accepted")
			}
		})
	}
	op := attemptOp(fixtureAttempt)
	op.ExpectedRevision = 1
	if check(op) == nil {
		t.Fatal("CREATE with revision 1 accepted")
	}
	long := attemptOp(edit(t, fixtureAttempt, func(m map[string]any) {
		m["setup"].(map[string]any)["notation"] = strings.Repeat("R ", MaxNotationLength)
	}))
	if check(long) == nil {
		t.Fatal("oversized notation accepted")
	}
}

func TestValidVariants(t *testing.T) {
	cases := map[string]func(map[string]any){
		"manual time without scramble": func(m map[string]any) {
			m["source"], m["inspectionMs"], m["setup"] = "MANUAL", nil, nil
		},
		"manual scramble": func(m map[string]any) {
			s := m["setup"].(map[string]any)
			s["source"], s["generator"], s["version"] = "MANUAL", nil, nil
		},
		"confirmed interrupted DNF": func(m map[string]any) { m["rawMs"], m["interrupted"], m["override"] = nil, true, "DNF" },
		"inspection disabled":       func(m map[string]any) { m["inspectionMs"] = nil },
		"zero inspection":           func(m map[string]any) { m["inspectionMs"] = 0 },
		"repeat mode":               func(m map[string]any) { m["mode"] = "REPEAT" },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			if err := check(attemptOp(edit(t, fixtureAttempt, mutate))); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestCommandShapes(t *testing.T) {
	del := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionDelete, ExpectedRevision: 1}
	if err := check(del); err != nil {
		t.Fatalf("delete: %v", err)
	}
	del.Payload = json.RawMessage(`{}`)
	if check(del) == nil {
		t.Fatal("DELETE with a payload accepted")
	}
	up := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionUpdate, ExpectedRevision: 1,
		Payload: json.RawMessage(`{"incidents":[],"override":null,"rawMs":9000}`)}
	if check(up) == nil {
		t.Fatal("UPDATE changing the measurement accepted")
	}
	up.Payload = json.RawMessage(`{"incidents":[],"override":"DNF"}`)
	if err := check(up); err != nil {
		t.Fatal(err)
	}
	up.ExpectedRevision = 0
	if check(up) == nil {
		t.Fatal("UPDATE at revision 0 accepted")
	}
	session := Operation{OperationID: uuid.NewString(), Kind: KindSession, EntityID: uuid.NewString(), Action: ActionCreate,
		Payload: json.RawMessage(`{"event":"333","mode":"REGULAR","name":"Morning","createdAt":"2026-12-19T12:00:00.000Z"}`)}
	if err := check(session); err != nil {
		t.Fatal(err)
	}
	session.Payload = json.RawMessage(`{"event":"333","mode":"REGULAR","name":"   ","createdAt":"2026-12-19T12:00:00.000Z"}`)
	if check(session) == nil {
		t.Fatal("blank session name accepted")
	}
}

// Identical means equal typed fields: key order is ignored, array order and
// explicit values count.
func TestCanonicalComparison(t *testing.T) {
	base, _ := parse(attemptOp(fixtureAttempt))
	var m map[string]any
	_ = json.Unmarshal([]byte(fixtureAttempt), &m)
	reordered, _ := json.Marshal(m) // Go sorts keys
	same, err := parse(attemptOp(string(reordered)))
	if err != nil || !bytes.Equal(base.canonical(), same.canonical()) {
		t.Fatal("key order changed the canonical command")
	}
	changed, _ := parse(attemptOp(edit(t, fixtureAttempt, func(m map[string]any) { m["rawMs"] = 8001 })))
	if bytes.Equal(base.canonical(), changed.canonical()) {
		t.Fatal("changed raw time compared equal")
	}
	twoA := `{"incidents":[{"id":"60000000-0000-4000-8000-000000000001","reason":"FINISH","penalty":"PLUS_TWO"},{"id":"60000000-0000-4000-8000-000000000002","reason":"OTHER","penalty":"DNF"}],"override":null}`
	twoB := `{"incidents":[{"id":"60000000-0000-4000-8000-000000000002","reason":"OTHER","penalty":"DNF"},{"id":"60000000-0000-4000-8000-000000000001","reason":"FINISH","penalty":"PLUS_TWO"}],"override":null}`
	up := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionUpdate, ExpectedRevision: 1}
	a, b := up, up
	a.Payload, b.Payload = json.RawMessage(twoA), json.RawMessage(twoB)
	ca, _ := parse(a)
	cb, _ := parse(b)
	if bytes.Equal(ca.canonical(), cb.canonical()) {
		t.Fatal("array order ignored")
	}
	other := up
	other.ExpectedRevision = 2
	other.Payload = a.Payload
	co, _ := parse(other)
	if bytes.Equal(ca.canonical(), co.canonical()) {
		t.Fatal("expected revision ignored")
	}
}

func TestCursorRoundTrip(t *testing.T) {
	key := bytes.Repeat([]byte{1}, 32)
	member, other := uuid.New(), uuid.New()
	now := time.Date(2026, 12, 19, 12, 0, 0, 0, time.UTC)
	c := encodeCursor(key, member, position{kind: cursorChanges, sequence: 3, issued: now})
	if len(c) > maxCursorText {
		t.Fatalf("cursor too long: %d", len(c))
	}
	p, err := decodeCursor(key, member, c, cursorChanges)
	if err != nil || p.sequence != 3 || !p.issued.Equal(now) {
		t.Fatalf("decode = %+v, %v", p, err)
	}
	if _, err := decodeCursor(key, other, c, cursorChanges); err != errBadCursor {
		t.Fatal("cursor verified for another member")
	}
	if _, err := decodeCursor(bytes.Repeat([]byte{2}, 32), member, c, cursorChanges); err != errBadCursor {
		t.Fatal("cursor verified under another key")
	}
	if _, err := decodeCursor(key, member, c, cursorSnapshot); err != errBadCursor {
		t.Fatal("change cursor accepted as snapshot cursor")
	}
	if p.expired(now.Add(CursorLifetime-time.Millisecond), 3) || !p.expired(now.Add(CursorLifetime), 3) || !p.expired(now, 2) {
		t.Fatal("expiry boundaries")
	}
}

func ms(v int64) *int64        { return &v }
func penalty(s string) *string { return &s }

// TIMER-03: inspection boundaries before display rounding.
func TestInspectionBoundaries(t *testing.T) {
	for _, c := range []struct {
		inspection int64
		want       Score
	}{
		{14_999, Score{Ms: 8_420}},
		{15_000, Score{Ms: 10_420}},
		{16_999, Score{Ms: 10_420}},
		{17_000, Score{DNF: true}},
	} {
		got := Effective(AttemptPayload{RawMs: ms(8_429), InspectionMs: ms(c.inspection)})
		if got != c.want {
			t.Errorf("inspection %d: %+v, want %+v", c.inspection, got, c.want)
		}
	}
	// Distinct +2 incidents accumulate with the inspection +2; DNF wins;
	// an override replaces the automatic decision.
	two := []Incident{{ID: "a", Penalty: "PLUS_TWO"}, {ID: "b", Penalty: "PLUS_TWO"}}
	if got := Effective(AttemptPayload{RawMs: ms(8_000), InspectionMs: ms(15_500), Incidents: two}); got.Ms != 14_000 {
		t.Errorf("accumulated = %+v", got)
	}
	if got := Effective(AttemptPayload{RawMs: ms(8_000), Incidents: append(two, Incident{ID: "c", Penalty: "DNF"})}); !got.DNF {
		t.Errorf("DNF did not dominate: %+v", got)
	}
	if got := Effective(AttemptPayload{RawMs: ms(8_000), InspectionMs: ms(17_000), Override: penalty("OK")}); got.Ms != 8_000 {
		t.Errorf("override OK = %+v", got)
	}
	if got := Effective(AttemptPayload{RawMs: ms(612_345)}); got.Ms != 612_000 {
		t.Errorf("long single = %+v", got)
	}
}

// TIMER-04: 10.00, then 10.33 after +2 on the first solve, then DNF after
// two DNFs. One DNF is dropped. Raw durations stay untouched.
func TestAo5(t *testing.T) {
	attempts := make([]AttemptPayload, 5)
	for i := range attempts {
		attempts[i] = AttemptPayload{RawMs: ms(int64(8_000 + i*1_000))}
	}
	expect := func(want Score) {
		t.Helper()
		got, ok := Ao5(attempts)
		if !ok || got != want {
			t.Fatalf("Ao5 = %+v %v, want %+v", got, ok, want)
		}
	}
	expect(Score{Ms: 10_000})
	attempts[0].Incidents = []Incident{{ID: "a", Reason: "FINISH", Penalty: "PLUS_TWO"}}
	expect(Score{Ms: 10_330})
	attempts[1].Override = penalty("DNF")
	expect(Score{Ms: 11_000}) // one DNF drops as the worst
	attempts[2].Override = penalty("DNF")
	expect(Score{DNF: true})
	if *attempts[0].RawMs != 8_000 {
		t.Fatal("raw duration changed")
	}
	if _, ok := Ao5(attempts[:4]); ok {
		t.Fatal("four attempts produced an Ao5")
	}
	// Ao5 of 8, 8, 9, 10, DNF is 9.00 (equal times are distinct attempts).
	attempts = []AttemptPayload{{RawMs: ms(8_000)}, {RawMs: ms(8_000)}, {RawMs: ms(9_000)}, {RawMs: ms(10_000)}, {RawMs: ms(7_000), Override: penalty("DNF")}}
	expect(Score{Ms: 9_000})
}

// incidentList returns n unique incidents in a fixed, non-sorted order.
func incidentList(n int) []Incident {
	out := make([]Incident, n)
	for i := range out {
		reason, penalty := "FINISH", "PLUS_TWO"
		if i%3 == 1 {
			reason = "OTHER"
		}
		if i%7 == 6 {
			penalty = "DNF"
		}
		out[i] = Incident{ID: fmt.Sprintf("60000000-0000-4000-8000-%012d", (n-i)*7919%1_000_000), Reason: reason, Penalty: penalty}
	}
	return out
}

// training-v1 sets no incident count: only uniqueness and values are checked.
func TestAnyNumberOfIncidents(t *testing.T) {
	for _, n := range []int{0, 21, 200, 1000} {
		incidents := incidentList(n)
		raw, _ := json.Marshal(Correction{Incidents: incidents})
		up := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionUpdate, ExpectedRevision: 1, Payload: raw}
		if err := check(up); err != nil {
			t.Fatalf("UPDATE with %d incidents: %v", n, err)
		}
		create := attemptOp(edit(t, fixtureAttempt, func(m map[string]any) {
			var list []any
			_ = json.Unmarshal(mustJSON(incidents), &list)
			m["incidents"] = list
		}))
		if err := check(create); err != nil {
			t.Fatalf("CREATE with %d incidents: %v", n, err)
		}
	}
	dup := incidentList(21)
	dup[20].ID = dup[3].ID
	raw, _ := json.Marshal(Correction{Incidents: dup})
	if check(Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionUpdate, ExpectedRevision: 1, Payload: raw}) == nil {
		t.Fatal("duplicate incident ID accepted among 21")
	}
}

func mustJSON(v any) []byte {
	b, _ := json.Marshal(v)
	return b
}
