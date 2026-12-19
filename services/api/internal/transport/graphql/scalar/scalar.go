// Package scalar holds the hand-written GraphQL scalars bound in gqlgen.yml.
package scalar

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"time"
)

// JSON is a TrainingPayload: a JSON value carried as bytes. Nil means null.
type JSON json.RawMessage

// UnmarshalGQL re-encodes the decoded GraphQL value. gqlgen decodes variables
// with UseNumber, so numbers keep their exact text and non-integers stay
// detectable. Object key order is not preserved, which the contract allows.
func (j *JSON) UnmarshalGQL(v any) error {
	if v == nil {
		*j = nil
		return nil
	}
	raw, err := json.Marshal(v)
	if err != nil {
		return errors.New("TrainingPayload must be a JSON value")
	}
	*j = raw
	return nil
}

// MarshalGQL writes the bytes verbatim, or null.
func (j JSON) MarshalGQL(w io.Writer) {
	if len(j) == 0 {
		_, _ = io.WriteString(w, "null")
		return
	}
	_, _ = w.Write(j)
}

// MillisLayout is the only accepted TrainingTimestamp form.
const MillisLayout = "2006-01-02T15:04:05.000Z"

// Millis is a TrainingTimestamp: UTC with exactly three fractional digits.
type Millis time.Time

// ParseMillis accepts only the canonical form, so equal instants always
// have equal text.
func ParseMillis(s string) (time.Time, error) {
	t, err := time.Parse(MillisLayout, s)
	if err != nil || t.Format(MillisLayout) != s {
		return time.Time{}, fmt.Errorf("timestamp must look like %s", MillisLayout)
	}
	return t, nil
}

// FormatMillis renders t in UTC, truncated to milliseconds.
func FormatMillis(t time.Time) string {
	return t.UTC().Truncate(time.Millisecond).Format(MillisLayout)
}

// UnmarshalGQL parses the canonical form.
func (m *Millis) UnmarshalGQL(v any) error {
	s, ok := v.(string)
	if !ok {
		return errors.New("TrainingTimestamp must be a string")
	}
	t, err := ParseMillis(s)
	if err != nil {
		return err
	}
	*m = Millis(t)
	return nil
}

// MarshalGQL writes the canonical form as a JSON string.
func (m Millis) MarshalGQL(w io.Writer) {
	_, _ = io.WriteString(w, `"`+FormatMillis(time.Time(m))+`"`)
}
