package wcaimport

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"time"
)

const (
	ExportFormatVersion = "v2.0.2"
	WCAFormatURL        = "https://www.worldcubeassociation.org/export/results"
	CoverageFixture     = "synthetic_fixture"
)

// SnapshotInfo describes an import, including the upstream-format date carried
// by the fixture and the caller's clock reading for the publishing attempt.
type SnapshotInfo struct {
	SourceURL     string
	Coverage      string
	FormatVersion string
	ExportedAt    time.Time
	ImportedAt    time.Time
	Digest        [sha256.Size]byte
}

// StaleAt uses the export date so reloading an old export cannot make it fresh.
// The caller chooses the age threshold.
func (info SnapshotInfo) StaleAt(now time.Time, maxAge time.Duration) bool {
	return now.Sub(info.ExportedAt) >= maxAge
}

type Snapshot struct {
	Info    SnapshotInfo
	Events  []Event
	Results []Result
}

type EventFormat string

const (
	FormatTime  EventFormat = "time"
	FormatMoves EventFormat = "number"
	FormatMulti EventFormat = "multi"
)

type Event struct {
	ID     string
	Name   string
	Format EventFormat
}

// Result IDs are local to one export. Placements and averages are supplied
// values, including ties and rounds for which no average is available.
type Result struct {
	ID            int64
	CompetitionID string
	EventID       string
	RoundTypeID   string
	PersonID      string
	FormatID      string
	Position      int32
	Best          Value
	Average       Value
	Attempts      []Attempt
}

type Attempt struct {
	Number uint8
	Value  Value
}

type Status string

const (
	Valid    Status = "valid"
	DNF      Status = "dnf"
	DNS      Status = "dns"
	NoResult Status = "no_result"
)

type Unit string

const (
	Centiseconds Unit = "centiseconds"
	Moves        Unit = "moves"
	CentiMoves   Unit = "hundredths_of_a_move"
	MultiBlind   Unit = "multi_blind"
)

// Unit and Multi describe positive values. Raw preserves the export integer
// exactly, including status sentinels.
type Value struct {
	Raw    int32
	Status Status
	Unit   Unit
	Multi  MultiBlindScore
}

type MultiBlindScore struct {
	Solved    int32
	Attempted int32
	Seconds   int32
	TimeKnown bool
	Legacy    bool
}

func decodeValue(format EventFormat, raw int32, average bool) (Value, error) {
	value := Value{Raw: raw, Status: Valid}
	switch {
	case raw == -2:
		value.Status = DNS
	case raw == -1:
		value.Status = DNF
	case raw == 0:
		value.Status = NoResult
	case raw < 0:
		return Value{}, errors.New("unknown result status")
	case format == FormatTime:
		value.Unit = Centiseconds
	case format == FormatMoves && average:
		value.Unit = CentiMoves
	case format == FormatMoves:
		value.Unit = Moves
	case format == FormatMulti && !average:
		score, err := decodeMulti(raw)
		if err != nil {
			return Value{}, err
		}
		value.Unit, value.Multi = MultiBlind, score
	default:
		return Value{}, errors.New("invalid result for event format")
	}
	return value, nil
}

func decodeMulti(raw int32) (MultiBlindScore, error) {
	var score MultiBlindScore
	switch raw / 1_000_000_000 {
	case 0: // 0DDTTTTTMM
		difference := 99 - raw/10_000_000
		missed := raw % 100
		score.Solved = difference + missed
		score.Attempted = score.Solved + missed
		score.Seconds = (raw / 100) % 100_000
	case 1: // 1SSAATTTTT
		score.Legacy = true
		score.Solved = 99 - (raw/10_000_000)%100
		score.Attempted = (raw / 100_000) % 100
		score.Seconds = raw % 100_000
	default:
		return MultiBlindScore{}, errors.New("unknown multi-blind encoding")
	}
	if score.Solved <= 0 || score.Attempted < score.Solved || score.Attempted > 99 {
		return MultiBlindScore{}, errors.New("invalid multi-blind cube counts")
	}
	score.TimeKnown = score.Seconds != 99_999
	if !score.TimeKnown {
		score.Seconds = 0
	}
	return score, nil
}

func (value Value) String() string {
	switch value.Status {
	case DNF:
		return "DNF"
	case DNS:
		return "DNS"
	case NoResult:
		return "no result"
	}
	switch value.Unit {
	case Centiseconds:
		return fmt.Sprintf("%d.%02d s", value.Raw/100, value.Raw%100)
	case Moves:
		return fmt.Sprintf("%d moves", value.Raw)
	case CentiMoves:
		return fmt.Sprintf("%d.%02d moves", value.Raw/100, value.Raw%100)
	case MultiBlind:
		score := value.Multi
		if score.TimeKnown {
			return fmt.Sprintf("%d/%d in %d s", score.Solved, score.Attempted, score.Seconds)
		}
		return fmt.Sprintf("%d/%d (time unknown)", score.Solved, score.Attempted)
	default:
		return "unknown result"
	}
}
