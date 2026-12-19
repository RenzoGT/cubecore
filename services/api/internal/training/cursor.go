package training

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"time"

	"github.com/google/uuid"
)

// CursorLifetime bounds how long a cursor is accepted after it was issued.
// Changes are never compacted in training-v1, so expiry only forces a
// snapshot; it keeps clients ready for a later retention policy.
const CursorLifetime = 30 * 24 * time.Hour

const (
	cursorVersion  = 1
	cursorChanges  = 'c'
	cursorSnapshot = 's'
	cursorBody     = 1 + 1 + 8 + 8 + 8
	cursorMAC      = 16
	maxCursorText  = 128
	cursorContext  = "cubecore/training-v1/cursor"
)

// position is what a cursor says: the last delivered sequence, the snapshot
// watermark (0 for change cursors) and when it was issued.
type position struct {
	kind      byte
	sequence  int64
	watermark int64
	issued    time.Time
}

// encodeCursor authenticates p for member with the member's own key, so a
// cursor of one member never verifies for another.
func encodeCursor(key []byte, member uuid.UUID, p position) string {
	b := make([]byte, cursorBody, cursorBody+cursorMAC)
	b[0] = cursorVersion
	b[1] = p.kind
	binary.BigEndian.PutUint64(b[2:], uint64(p.sequence))
	binary.BigEndian.PutUint64(b[10:], uint64(p.watermark))
	binary.BigEndian.PutUint64(b[18:], uint64(p.issued.UnixMilli()))
	b = append(b, cursorTag(key, member, b)...)
	return base64.RawURLEncoding.EncodeToString(b)
}

func cursorTag(key []byte, member uuid.UUID, body []byte) []byte {
	m := hmac.New(sha256.New, key)
	m.Write([]byte(cursorContext))
	m.Write(member[:])
	m.Write(body)
	return m.Sum(nil)[:cursorMAC]
}

// decodeCursor returns the position of a cursor this member was issued for
// the given kind. Everything else is indistinguishable: errBadCursor.
func decodeCursor(key []byte, member uuid.UUID, s string, kind byte) (position, error) {
	if len(s) > maxCursorText {
		return position{}, errBadCursor
	}
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil || len(b) != cursorBody+cursorMAC || len(key) == 0 {
		return position{}, errBadCursor
	}
	body, tag := b[:cursorBody], b[cursorBody:]
	if !hmac.Equal(tag, cursorTag(key, member, body)) || body[0] != cursorVersion || body[1] != kind {
		return position{}, errBadCursor
	}
	p := position{
		kind:      kind,
		sequence:  int64(binary.BigEndian.Uint64(body[2:])),
		watermark: int64(binary.BigEndian.Uint64(body[10:])),
		issued:    time.UnixMilli(int64(binary.BigEndian.Uint64(body[18:]))).UTC(),
	}
	if p.sequence < 0 || p.watermark < 0 || (kind == cursorChanges && p.watermark != 0) ||
		(kind == cursorSnapshot && p.sequence > p.watermark) {
		return position{}, errBadCursor
	}
	return p, nil
}

// expired reports whether an authentic cursor can no longer be served: too
// old, or beyond the member's head after a restore.
func (p position) expired(now time.Time, head int64) bool {
	if !now.Before(p.issued.Add(CursorLifetime)) {
		return true
	}
	if p.kind == cursorSnapshot {
		return p.watermark > head
	}
	return p.sequence > head
}
