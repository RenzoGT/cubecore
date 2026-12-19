package training

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Entity kinds, actions and enumerated values of training-v1.
const (
	KindSession = "SESSION"
	KindAttempt = "ATTEMPT"

	ActionCreate = "CREATE"
	ActionUpdate = "UPDATE"
	ActionDelete = "DELETE"

	Event333 = "333"
)

// Limits of the payload rules. See docs/training-contract.md.
const (
	MaxBatch          = 50
	MaxNameLength     = 100
	MaxNotationLength = 1000
	MaxGeneratorText  = 64
	maxSafeInteger    = 1<<53 - 1
	timestampLayout   = "2006-01-02T15:04:05.000Z"
)

var canonicalUUID = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

// IsCanonicalID reports whether s is a lowercase canonical, non-nil UUID.
func IsCanonicalID(s string) bool {
	return canonicalUUID.MatchString(s) && s != "00000000-0000-0000-0000-000000000000"
}

// Operation is one command as received. Payload is nil for JSON null.
type Operation struct {
	OperationID      string
	Kind             string
	EntityID         string
	Action           string
	ExpectedRevision int
	Payload          json.RawMessage
}

// SessionPayload is a SESSION record. Field order is the wire order.
type SessionPayload struct {
	Event     string `json:"event"`
	Mode      string `json:"mode"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
}

// Setup is the scramble bound to an attempt.
type Setup struct {
	PresentationID string  `json:"presentationId"`
	Source         string  `json:"source"`
	Notation       string  `json:"notation"`
	Generator      *string `json:"generator"`
	Version        *string `json:"version"`
}

// Incident is one explicit penalty decision.
type Incident struct {
	ID      string `json:"id"`
	Reason  string `json:"reason"`
	Penalty string `json:"penalty"`
}

// AttemptPayload is an ATTEMPT record. Field order is the wire order.
type AttemptPayload struct {
	SessionID    string     `json:"sessionId"`
	Event        string     `json:"event"`
	Mode         string     `json:"mode"`
	OccurredAt   string     `json:"occurredAt"`
	SourceOrder  int64      `json:"sourceOrder"`
	Source       string     `json:"source"`
	RawMs        *int64     `json:"rawMs"`
	InspectionMs *int64     `json:"inspectionMs"`
	Incidents    []Incident `json:"incidents"`
	Override     *string    `json:"override"`
	Interrupted  bool       `json:"interrupted"`
	Setup        *Setup     `json:"setup"`
}

// Correction is the replacement pair of an ATTEMPT UPDATE.
type Correction struct {
	Incidents []Incident `json:"incidents"`
	Override  *string    `json:"override"`
}

// command is a parsed operation. Exactly one payload field is set, or none
// for DELETE.
type command struct {
	op         Operation
	session    *SessionPayload
	attempt    *AttemptPayload
	correction *Correction
}

// canonical is the comparison form of a command: typed fields in a fixed
// order, explicit nulls kept, array order kept, object key order ignored.
func (c command) canonical() []byte {
	var payload any
	switch {
	case c.session != nil:
		payload = c.session
	case c.attempt != nil:
		payload = c.attempt
	case c.correction != nil:
		payload = c.correction
	}
	b, _ := json.Marshal(struct {
		Version          string `json:"v"`
		OperationID      string `json:"operationId"`
		Kind             string `json:"kind"`
		EntityID         string `json:"entityId"`
		Action           string `json:"action"`
		ExpectedRevision int    `json:"expectedRevision"`
		Payload          any    `json:"payload"`
	}{"training-v1", c.op.OperationID, c.op.Kind, c.op.EntityID, c.op.Action, c.op.ExpectedRevision, payload})
	return b
}

// parse decodes the payload shape for the operation's kind and action.
// Shape errors mean the command can never be valid and never equals a
// stored one. Rule checks happen in validate.
func parse(op Operation) (command, error) {
	c := command{op: op}
	isNull := len(op.Payload) == 0 || bytes.Equal(bytes.TrimSpace(op.Payload), []byte("null"))
	switch {
	case op.Action == ActionDelete:
		if !isNull {
			return c, errors.New("DELETE requires a null payload")
		}
		return c, nil
	case isNull:
		return c, errors.New("payload required")
	case op.Kind == KindSession && op.Action == ActionCreate:
		var p SessionPayload
		if err := decodeSession(op.Payload, &p); err != nil {
			return c, err
		}
		c.session = &p
	case op.Kind == KindAttempt && op.Action == ActionCreate:
		var p AttemptPayload
		if err := decodeAttempt(op.Payload, &p); err != nil {
			return c, err
		}
		c.attempt = &p
	case op.Kind == KindAttempt && op.Action == ActionUpdate:
		var p Correction
		f, err := fields(op.Payload, "incidents", "override")
		if err != nil {
			return c, err
		}
		if p.Incidents, err = incidentsField(f["incidents"]); err != nil {
			return c, err
		}
		if p.Override, err = optString(f["override"]); err != nil {
			return c, fmt.Errorf("override: %w", err)
		}
		c.correction = &p
	default:
		return c, fmt.Errorf("%s %s is outside training-v1", op.Kind, op.Action)
	}
	return c, nil
}

func decodeSession(raw json.RawMessage, p *SessionPayload) error {
	f, err := fields(raw, "event", "mode", "name", "createdAt")
	if err != nil {
		return err
	}
	for name, dst := range map[string]*string{"event": &p.Event, "mode": &p.Mode, "name": &p.Name, "createdAt": &p.CreatedAt} {
		if *dst, err = str(f[name]); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
	}
	return nil
}

func decodeAttempt(raw json.RawMessage, p *AttemptPayload) error {
	f, err := fields(raw, "sessionId", "event", "mode", "occurredAt", "sourceOrder", "source",
		"rawMs", "inspectionMs", "incidents", "override", "interrupted", "setup")
	if err != nil {
		return err
	}
	for name, dst := range map[string]*string{
		"sessionId": &p.SessionID, "event": &p.Event, "mode": &p.Mode,
		"occurredAt": &p.OccurredAt, "source": &p.Source,
	} {
		if *dst, err = str(f[name]); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
	}
	order, err := integer(f["sourceOrder"])
	if err != nil {
		return fmt.Errorf("sourceOrder: %w", err)
	}
	p.SourceOrder = *order
	if p.RawMs, err = optInteger(f["rawMs"]); err != nil {
		return fmt.Errorf("rawMs: %w", err)
	}
	if p.InspectionMs, err = optInteger(f["inspectionMs"]); err != nil {
		return fmt.Errorf("inspectionMs: %w", err)
	}
	if p.Incidents, err = incidentsField(f["incidents"]); err != nil {
		return err
	}
	if p.Override, err = optString(f["override"]); err != nil {
		return fmt.Errorf("override: %w", err)
	}
	if err := json.Unmarshal(f["interrupted"], &p.Interrupted); err != nil || isJSONNull(f["interrupted"]) {
		return errors.New("interrupted: boolean required")
	}
	if isJSONNull(f["setup"]) {
		return nil
	}
	s, err := fields(f["setup"], "presentationId", "source", "notation", "generator", "version")
	if err != nil {
		return fmt.Errorf("setup: %w", err)
	}
	p.Setup = &Setup{}
	for name, dst := range map[string]*string{"presentationId": &p.Setup.PresentationID, "source": &p.Setup.Source, "notation": &p.Setup.Notation} {
		if *dst, err = str(s[name]); err != nil {
			return fmt.Errorf("setup.%s: %w", name, err)
		}
	}
	if p.Setup.Generator, err = optString(s["generator"]); err != nil {
		return fmt.Errorf("setup.generator: %w", err)
	}
	if p.Setup.Version, err = optString(s["version"]); err != nil {
		return fmt.Errorf("setup.version: %w", err)
	}
	return nil
}

func incidentsField(raw json.RawMessage) ([]Incident, error) {
	var items []json.RawMessage
	if isJSONNull(raw) || json.Unmarshal(raw, &items) != nil {
		return nil, errors.New("incidents: array required")
	}
	out := make([]Incident, 0, len(items))
	for i, item := range items {
		f, err := fields(item, "id", "reason", "penalty")
		if err != nil {
			return nil, fmt.Errorf("incidents[%d]: %w", i, err)
		}
		var in Incident
		for name, dst := range map[string]*string{"id": &in.ID, "reason": &in.Reason, "penalty": &in.Penalty} {
			if *dst, err = str(f[name]); err != nil {
				return nil, fmt.Errorf("incidents[%d].%s: %w", i, name, err)
			}
		}
		out = append(out, in)
	}
	return out, nil
}

// fields decodes a JSON object that has exactly the given keys.
func fields(raw json.RawMessage, keys ...string) (map[string]json.RawMessage, error) {
	var m map[string]json.RawMessage
	if isJSONNull(raw) || json.Unmarshal(raw, &m) != nil {
		return nil, errors.New("object required")
	}
	for _, k := range keys {
		if _, ok := m[k]; !ok {
			return nil, fmt.Errorf("missing key %q", k)
		}
	}
	if len(m) != len(keys) {
		for k := range m {
			if !contains(keys, k) {
				return nil, fmt.Errorf("unknown key %q", k)
			}
		}
	}
	return m, nil
}

func contains(list []string, s string) bool {
	for _, v := range list {
		if v == s {
			return true
		}
	}
	return false
}

func isJSONNull(raw json.RawMessage) bool {
	return bytes.Equal(bytes.TrimSpace(raw), []byte("null"))
}

func str(raw json.RawMessage) (string, error) {
	var s string
	if isJSONNull(raw) || json.Unmarshal(raw, &s) != nil {
		return "", errors.New("string required")
	}
	return s, nil
}

func optString(raw json.RawMessage) (*string, error) {
	if isJSONNull(raw) {
		return nil, nil
	}
	s, err := str(raw)
	return &s, err
}

// integer accepts only JSON integers in the JavaScript safe range, so 8000.0
// or 8e3 are rejected rather than silently normalized.
func integer(raw json.RawMessage) (*int64, error) {
	text := string(bytes.TrimSpace(raw))
	n, err := strconv.ParseInt(text, 10, 64)
	if err != nil || n > maxSafeInteger || n < -maxSafeInteger {
		return nil, errors.New("integer in the safe range required")
	}
	return &n, nil
}

func optInteger(raw json.RawMessage) (*int64, error) {
	if isJSONNull(raw) {
		return nil, nil
	}
	return integer(raw)
}

// errInvalid wraps a payload rule failure. The detail is for logs and tests.
type errInvalid struct{ detail string }

func (e errInvalid) Error() string { return "invalid training input: " + e.detail }

func invalid(format string, args ...any) error {
	return errInvalid{detail: fmt.Sprintf(format, args...)}
}

// validate checks every training-v1 rule that needs no database.
func (c command) validate() error {
	op := c.op
	switch op.Action {
	case ActionCreate:
		if op.ExpectedRevision != 0 {
			return invalid("CREATE expects revision 0")
		}
	case ActionUpdate, ActionDelete:
		if op.ExpectedRevision < 1 {
			return invalid("%s expects the current positive revision", op.Action)
		}
	}
	switch {
	case c.session != nil:
		return validateSession(*c.session)
	case c.attempt != nil:
		return validateAttempt(*c.attempt)
	case c.correction != nil:
		return validateScoring(c.correction.Incidents, c.correction.Override)
	case op.Kind == KindSession:
		return invalid("sessions cannot be updated or deleted in training-v1")
	}
	return nil
}

func validateSession(p SessionPayload) error {
	if p.Event != Event333 {
		return invalid("event must be 333")
	}
	if p.Mode != "REGULAR" && p.Mode != "REPEAT" {
		return invalid("mode must be REGULAR or REPEAT")
	}
	if err := plainText(p.Name, MaxNameLength); err != nil {
		return invalid("name: %v", err)
	}
	if _, err := parseTimestamp(p.CreatedAt); err != nil {
		return invalid("createdAt: %v", err)
	}
	return nil
}

func validateAttempt(p AttemptPayload) error {
	if !IsCanonicalID(p.SessionID) {
		return invalid("sessionId must be a lowercase UUID")
	}
	if p.Event != Event333 {
		return invalid("event must be 333")
	}
	if p.Mode != "REGULAR" && p.Mode != "REPEAT" {
		return invalid("mode must be REGULAR or REPEAT")
	}
	if _, err := parseTimestamp(p.OccurredAt); err != nil {
		return invalid("occurredAt: %v", err)
	}
	if p.SourceOrder < 1 {
		return invalid("sourceOrder must be positive")
	}
	if p.Source != "TIMER" && p.Source != "MANUAL" {
		return invalid("source must be TIMER or MANUAL")
	}
	if err := validateScoring(p.Incidents, p.Override); err != nil {
		return err
	}
	dnfOverride := p.Override != nil && *p.Override == "DNF"
	if p.Interrupted && !dnfOverride {
		return invalid("a confirmed interruption must be DNF")
	}
	if p.RawMs == nil {
		if !p.Interrupted || !dnfOverride {
			return invalid("only a confirmed interrupted DNF may omit rawMs")
		}
	} else if *p.RawMs < 1 {
		return invalid("rawMs must be positive")
	}
	if p.InspectionMs != nil {
		if *p.InspectionMs < 0 {
			return invalid("inspectionMs must be nonnegative")
		}
		if p.Source == "MANUAL" {
			return invalid("manual entries have no inspection")
		}
	}
	if p.Setup == nil {
		if p.Source != "MANUAL" {
			return invalid("only a manual time may have no setup")
		}
		return nil
	}
	s := p.Setup
	if !IsCanonicalID(s.PresentationID) {
		return invalid("setup.presentationId must be a lowercase UUID")
	}
	if err := plainText(s.Notation, MaxNotationLength); err != nil {
		return invalid("setup.notation: %v", err)
	}
	switch s.Source {
	case "GENERATED":
		if s.Generator == nil || s.Version == nil {
			return invalid("generated setups need generator and version")
		}
		if err := plainText(*s.Generator, MaxGeneratorText); err != nil {
			return invalid("setup.generator: %v", err)
		}
		if err := plainText(*s.Version, MaxGeneratorText); err != nil {
			return invalid("setup.version: %v", err)
		}
	case "MANUAL":
		if s.Generator != nil || s.Version != nil {
			return invalid("manual setups have null generator and version")
		}
	default:
		return invalid("setup.source must be GENERATED or MANUAL")
	}
	return nil
}

func validateScoring(incidents []Incident, override *string) error {
	// training-v1 sets no incident count: the 256 KiB request body is the
	// only bound, so a queued correction can always sync.
	seen := make(map[string]bool, len(incidents))
	for _, in := range incidents {
		if !IsCanonicalID(in.ID) || seen[in.ID] {
			return invalid("incident IDs must be unique lowercase UUIDs")
		}
		seen[in.ID] = true
		if in.Reason != "FINISH" && in.Reason != "OTHER" {
			return invalid("incident reason must be FINISH or OTHER")
		}
		if in.Penalty != "PLUS_TWO" && in.Penalty != "DNF" {
			return invalid("incident penalty must be PLUS_TWO or DNF")
		}
	}
	if override != nil {
		switch *override {
		case "OK", "PLUS_TWO", "DNF":
		default:
			return invalid("override must be null, OK, PLUS_TWO or DNF")
		}
	}
	return nil
}

func plainText(s string, max int) error {
	if !utf8.ValidString(s) || strings.TrimSpace(s) == "" {
		return errors.New("nonblank text required")
	}
	if utf8.RuneCountInString(s) > max {
		return fmt.Errorf("at most %d characters", max)
	}
	for _, r := range s {
		if unicode.IsControl(r) {
			return errors.New("control characters are not allowed")
		}
	}
	return nil
}

func parseTimestamp(s string) (time.Time, error) {
	t, err := time.Parse(timestampLayout, s)
	if err != nil || t.Format(timestampLayout) != s {
		return time.Time{}, errors.New("UTC RFC 3339 with milliseconds required")
	}
	return t, nil
}

func formatTimestamp(t time.Time) string {
	return t.UTC().Truncate(time.Millisecond).Format(timestampLayout)
}
