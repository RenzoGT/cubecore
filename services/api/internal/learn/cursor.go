package learn

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"

	"github.com/google/uuid"
)

type position struct {
	Category int32
	Order    int32
	ID       uuid.UUID
}

type cursorScope struct {
	Member   uuid.UUID
	Locale   string
	Category string
	Search   string
}

func (s *Service) cursorTag(body string, scope cursorScope) []byte {
	bound, _ := json.Marshal(scope)
	mac := hmac.New(sha256.New, s.key)
	mac.Write(bound)
	mac.Write([]byte("."))
	mac.Write([]byte(body))
	return mac.Sum(nil)
}

func (s *Service) sealCursor(pos position, scope cursorScope) string {
	value, _ := json.Marshal(pos)
	body := base64.RawURLEncoding.EncodeToString(value)
	return body + "." + base64.RawURLEncoding.EncodeToString(s.cursorTag(body, scope))
}

func (s *Service) openCursor(token string, scope cursorScope, pos *position) bool {
	if len(s.key) == 0 || len(token) > 256 {
		return false
	}
	body, tag, ok := strings.Cut(token, ".")
	if !ok {
		return false
	}
	sig, err := base64.RawURLEncoding.Strict().DecodeString(tag)
	if err != nil || !hmac.Equal(sig, s.cursorTag(body, scope)) {
		return false
	}
	value, err := base64.RawURLEncoding.Strict().DecodeString(body)
	return err == nil && json.Unmarshal(value, pos) == nil
}
