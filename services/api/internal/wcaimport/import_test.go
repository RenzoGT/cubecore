package wcaimport

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"testing/iotest"
	"time"
)

var importTime = time.Date(2026, 1, 3, 12, 0, 0, 0, time.UTC)

// These totals describe the checked-in fixture independently of its ZIP entries.
var fixtureCounts = FixtureCounts{Events: 4, Results: 6, Attempts: 18}

// memoryStore is isolated per test. Build pending state separately and make it
// visible only at the pointer switch under the lock.
type memoryStore struct {
	mu          sync.Mutex
	active      *Snapshot
	stageErr    error
	calls       int
	activations int
}

func (store *memoryStore) PublishFixture(ctx context.Context, candidate Snapshot) (Publication, error) {
	store.mu.Lock()
	defer store.mu.Unlock()
	store.calls++
	if err := ctx.Err(); err != nil {
		return Publication{}, err
	}
	if store.active != nil {
		active := store.active.Info
		switch {
		case candidate.Info.Digest == active.Digest:
			return Publication{Active: active}, nil
		case candidate.Info.ExportedAt.Before(active.ExportedAt):
			return Publication{}, ErrOlderSnapshot
		case candidate.Info.ExportedAt.Equal(active.ExportedAt):
			return Publication{}, ErrConflictingDate
		}
	}

	pending := Snapshot{Info: candidate.Info, Events: slices.Clone(candidate.Events)}
	if store.stageErr != nil {
		return Publication{}, store.stageErr
	}
	pending.Results = slices.Clone(candidate.Results)
	for i := range pending.Results {
		pending.Results[i].Attempts = slices.Clone(candidate.Results[i].Attempts)
	}
	store.active = &pending
	store.activations++
	return Publication{Active: pending.Info, Changed: true}, nil
}

type fixtureEntry struct {
	name string
	body string
}

func fixtureEntries(t *testing.T) []fixtureEntry {
	t.Helper()
	var entries []fixtureEntry
	for _, name := range []string{metadataFile, eventsFile, resultsFile, attemptsFile} {
		data, err := os.ReadFile(filepath.Join("testdata", name))
		if err != nil {
			t.Fatal(err)
		}
		entries = append(entries, fixtureEntry{name, strings.ReplaceAll(string(data), "\r\n", "\n")})
	}
	return entries
}

func makeZIP(t *testing.T, entries []fixtureEntry, method uint16) []byte {
	t.Helper()
	var buffer bytes.Buffer
	writer := zip.NewWriter(&buffer)
	for _, entry := range entries {
		file, err := writer.CreateHeader(&zip.FileHeader{Name: entry.name, Method: method})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(file, entry.body); err != nil {
			t.Fatal(err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes()
}

func loadFixture(t *testing.T, archive []byte, store *memoryStore) Publication {
	t.Helper()
	published, err := ImportFixture(t.Context(), bytes.NewReader(archive), fixtureCounts, store, importTime)
	if err != nil || !published.Changed {
		t.Fatalf("expected a new active snapshot, got %+v, %v", published, err)
	}
	return published
}

func TestWCA04FixtureValues(t *testing.T) {
	store := new(memoryStore)
	first := loadFixture(t, makeZIP(t, fixtureEntries(t), zip.Deflate), store)
	if first.Active.FormatVersion != "v2.0.2" || first.Active.Coverage != CoverageFixture ||
		first.Active.SourceURL != WCAFormatURL || !first.Active.ImportedAt.Equal(importTime) ||
		first.Active.ExportedAt.Format(time.RFC3339) != "2026-01-02T03:04:05Z" {
		t.Fatalf("unexpected provenance: %+v", first.Active)
	}
	if len(store.active.Events) != 4 || len(store.active.Results) != 6 {
		t.Fatalf("unexpected fixture scope: %d events, %d results", len(store.active.Events), len(store.active.Results))
	}
	results := store.active.Results
	for _, check := range []struct {
		value Value
		raw   int32
		state Status
		unit  Unit
		label string
	}{
		{results[0].Best, 842, Valid, Centiseconds, "8.42 s"},
		{results[0].Average, 900, Valid, Centiseconds, "9.00 s"},
		{results[1].Attempts[1].Value, -1, DNF, "", "DNF"},
		{results[1].Attempts[2].Value, -2, DNS, "", "DNS"},
		{results[1].Average, -1, DNF, "", "DNF"},
		{results[2].Attempts[2].Value, 0, NoResult, "", "no result"},
		{results[2].Average, 0, NoResult, "", "no result"},
		{results[3].Best, 28, Valid, Moves, "28 moves"},
		{results[3].Average, 2867, Valid, CentiMoves, "28.67 moves"},
		{results[4].Best, 930036001, Valid, MultiBlind, "7/8 in 360 s"},
		{results[5].Best, 1901299999, Valid, MultiBlind, "9/12 (time unknown)"},
	} {
		if v := check.value; v.Raw != check.raw || v.Status != check.state || v.Unit != check.unit || v.String() != check.label {
			t.Errorf("value for %q = %+v", check.label, v)
		}
	}
	if results[0].Attempts[0].Number != 1 || results[0].Attempts[0].Value.Raw != 1000 ||
		results[0].Attempts[2].Value.Raw != 900 || results[3].Attempts[0].Value.Unit != Moves ||
		results[5].Best.Multi.TimeKnown || !results[5].Best.Multi.Legacy ||
		results[4].Best.Multi.Legacy || !results[4].Best.Multi.TimeKnown {
		t.Fatal("lost attempt order, FMC attempt unit or multi-blind time/encoding")
	}
}

func TestWCA04MultiBlindEncodings(t *testing.T) {
	for _, check := range []struct {
		raw  int32
		want MultiBlindScore
	}{
		{939999901, MultiBlindScore{Solved: 7, Attempted: 8}},
		{930000001, MultiBlindScore{Solved: 7, Attempted: 8, TimeKnown: true}},
		{1901200540, MultiBlindScore{Solved: 9, Attempted: 12, Seconds: 540, TimeKnown: true, Legacy: true}},
	} {
		got, err := decodeValue(FormatMulti, check.raw, false)
		if err != nil || got.Multi != check.want || got.Raw != check.raw {
			t.Errorf("decode %d = %+v, %v", check.raw, got, err)
		}
	}
	for _, raw := range []int32{2_000_000_000, 1_900_000_000, 99} {
		if _, err := decodeValue(FormatMulti, raw, false); err == nil {
			t.Errorf("invalid packed value %d accepted", raw)
		}
	}
	if _, err := decodeValue(FormatMulti, 930036001, true); err == nil {
		t.Error("positive multi-blind average accepted")
	}
}

func TestWCA05ReplayAndActivation(t *testing.T) {
	entries := fixtureEntries(t)
	archive := makeZIP(t, entries, zip.Deflate)
	store := new(memoryStore)
	first := loadFixture(t, archive, store)
	replayed, err := ImportFixture(t.Context(), bytes.NewReader(archive), fixtureCounts, store, importTime.Add(time.Hour))
	if err != nil || replayed.Changed || replayed.Active != first.Active || store.activations != 1 {
		t.Fatalf("replay changed publication: %+v, %v", replayed, err)
	}

	entries[2].body = strings.Replace(entries[2].body, "\t842\t900\t", "\t842\t901\t", 1)
	if _, err := ImportFixture(t.Context(), bytes.NewReader(makeZIP(t, entries, zip.Deflate)), fixtureCounts, store, importTime); !errors.Is(err, ErrConflictingDate) {
		t.Fatalf("same date with different bytes: %v", err)
	}
	if store.active.Info != first.Active {
		t.Fatal("conflict replaced active data")
	}
	entries[0].body = strings.Replace(entries[0].body, "2026-01-02", "2026-01-03", 1)
	update := makeZIP(t, entries, zip.Deflate)
	store.stageErr = errors.New("synthetic failure after staging events")
	if _, err := ImportFixture(t.Context(), bytes.NewReader(update), fixtureCounts, store, importTime); !errors.Is(err, store.stageErr) {
		t.Fatalf("expected stage error, got %v", err)
	}
	if store.active.Info != first.Active || store.active.Results[0].Average.Raw != 900 || store.activations != 1 {
		t.Fatal("stage failure changed active data")
	}
	store.stageErr = nil
	second := loadFixture(t, update, store)
	if !second.Active.ExportedAt.After(first.Active.ExportedAt) || store.active.Results[0].Average.Raw != 901 || store.activations != 2 {
		t.Fatal("successful retry did not publish the corrected version")
	}
	if _, err := ImportFixture(t.Context(), bytes.NewReader(archive), fixtureCounts, store, importTime); !errors.Is(err, ErrOlderSnapshot) {
		t.Fatalf("old replay: %v", err)
	}
	if store.active.Info != second.Active {
		t.Fatal("old replay changed active data")
	}
}

func TestWCA05ConcurrentReplay(t *testing.T) {
	archive := makeZIP(t, fixtureEntries(t), zip.Deflate)
	store := new(memoryStore)
	type outcome struct {
		publication Publication
		err         error
	}
	outcomes := make(chan outcome, 4)
	for range cap(outcomes) {
		go func() {
			result, err := ImportFixture(t.Context(), bytes.NewReader(archive), fixtureCounts, store, importTime)
			outcomes <- outcome{result, err}
		}()
	}
	var changed int
	for range cap(outcomes) {
		result := <-outcomes
		if result.err != nil || result.publication.Active.Coverage != CoverageFixture {
			t.Errorf("unexpected concurrent outcome: %+v", result)
		}
		if result.publication.Changed {
			changed++
		}
	}
	if changed != 1 || store.activations != 1 {
		t.Fatalf("expected one activation, got %d, store recorded %d", changed, store.activations)
	}
}

func TestWCA05InvalidArchives(t *testing.T) {
	original := fixtureEntries(t)
	valid := makeZIP(t, original, zip.Deflate)
	store := new(memoryStore)
	first := loadFixture(t, valid, store)

	testCases := []struct {
		name   string
		build  func(*testing.T, []fixtureEntry) []byte
		want   error
		detail string
	}{
		{"different major", editEntry(0, "v2.0.2", "v3.0.0"), ErrUnsupportedVersion, ""},
		{"different patch", editEntry(0, "v2.0.2", "v2.0.3"), ErrUnsupportedVersion, ""},
		{"unprefixed version", editEntry(0, "v2.0.2", "2.0.2"), ErrUnsupportedVersion, ""},
		{"export after import", editEntry(0, "2026-01-02", "2026-01-04"), nil, "invalid WCA fixture export or import date"},
		{"truncated ZIP", func(*testing.T, []fixtureEntry) []byte { return valid[:len(valid)-12] }, zip.ErrFormat, ""},
		{"truncated TSV", editEntry(3, "1901299999\t1\t6\n", "1901299999\t1"), io.ErrUnexpectedEOF, "line 19"},
		{"missing column", editEntry(3, "attempt_number", "missing"), nil, "missing attempt_number column"},
		{"unknown event", editEntry(2, "\t333fm\t", "\tfixture_unknown\t"), nil, "missing event"},
		{"orphan after valid attempts", editEntry(3, "\t1\t6\n", "\t1\t99\n"), nil, "missing result"},
		{"duplicate attempt", editEntry(3, "\t2\t2\n", "\t1\t2\n"), nil, "duplicate attempt"},
		{"duplicate result", editEntry(2, "\n2\t", "\n1\t"), nil, "duplicate result ID"},
		{"duplicate round result", editEntry(2, "competitor B\tFIXTURE-B\ta", "competitor B\tFIXTURE-A\ta"), nil, "duplicate result for competition, event, round and person"},
		{"duplicate event", editEntry(1, "\n333fm\t", "\n333\t"), nil, "duplicate event ID"},
		{"result with no attempts", editEntry(3, "1901299999\t1\t6\n", ""), nil, "fixture result has no attempt rows"},
		{"zero position", editEntry(2, "\n1\t1\t842\t", "\n1\t0\t842\t"), nil, "invalid result position"},
		{"zero attempt number", editEntry(3, "1901299999\t1\t6\n", "1901299999\t0\t6\n"), nil, "invalid attempt number"},
		{"wrong column count", editEntry(1, "\t10\n", "\n"), nil, "wrong column count"},
		{"invalid UTF-8", editEntry(1, "3x3x3 Cube", "3x3x3 \xff"), nil, "invalid UTF-8 in TSV"},
		{"invalid key syntax", editEntry(2, "FIXTURE-OPEN", "FIXTURE OPEN"), nil, "invalid result reference"},
		{"NULL event key", editEntry(1, "\n333\t", "\nNULL\t"), nil, "invalid event identity"},
		{"NULL result ID", editEntry(2, "\n1\t", "\nNULL\t"), nil, "invalid result ID"},
		{"NULL competition key", editEntry(2, "\tFIXTURE-OPEN\t", "\tNULL\t"), nil, "invalid result reference"},
		{"NULL event reference", editEntry(2, "\t333\tFictional", "\tNULL\tFictional"), nil, "invalid result reference"},
		{"NULL round key", editEntry(2, "\tf\t333\t", "\tNULL\t333\t"), nil, "invalid result reference"},
		{"NULL person key", editEntry(2, "\tFIXTURE-A\t", "\tNULL\t"), nil, "invalid result reference"},
		{"NULL format key", editEntry(2, "\ta\tNULL\t", "\tNULL\tNULL\t"), nil, "invalid result reference"},
		{"NULL attempt result ID", editEntry(3, "1901299999\t1\t6\n", "1901299999\t1\tNULL\n"), nil, "invalid attempt result ID"},
		{"header only", func(t *testing.T, entries []fixtureEntry) []byte {
			header, _, _ := strings.Cut(entries[1].body, "\n")
			entries[1].body = header + "\n"
			return makeZIP(t, entries, zip.Deflate)
		}, io.EOF, eventsFile + " line 2"},
		{"unknown sentinel", editEntry(3, "-2\t3\t2\n", "-3\t3\t2\n"), nil, "unknown result status"},
		{"overflow", editEntry(3, "-2\t3\t2\n", "2147483648\t3\t2\n"), nil, "invalid result integer"},
		{"compressed limit", func(*testing.T, []fixtureEntry) []byte { return make([]byte, maxArchiveBytes+1) }, ErrLimit, "compressed bytes"},
		{"expanded limit", editEntry(3, "", strings.Repeat("x", maxExpandedBytes)), ErrLimit, "expanded bytes"},
		{"metadata limit", editEntry(0, "", strings.Repeat(" ", maxMetadataBytes)), ErrLimit, "metadata bytes"},
		{"line limit", editEntry(1, "3x3x3 Cube", strings.Repeat("x", maxLineBytes)), ErrLimit, "line bytes"},
		{"unexpected path", func(t *testing.T, entries []fixtureEntry) []byte {
			entries[1].name = "nested/" + eventsFile
			return makeZIP(t, entries, zip.Deflate)
		}, nil, "unexpected WCA fixture ZIP entry"},
		{"duplicate member", func(t *testing.T, entries []fixtureEntry) []byte {
			entries[1].name = metadataFile
			return makeZIP(t, entries, zip.Deflate)
		}, nil, "duplicate"},
		{"bad CRC", func(t *testing.T, entries []fixtureEntry) []byte {
			archive := makeZIP(t, entries, zip.Store)
			index := bytes.Index(archive, []byte("930036001\t1\t5\n"))
			if index < 0 {
				t.Fatal("stored fixture row missing")
			}
			archive[index] = '8'
			return archive
		}, zip.ErrChecksum, ""},
	}
	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			input := tc.build(t, slices.Clone(original))
			_, err := ImportFixture(t.Context(), bytes.NewReader(input), fixtureCounts, store, importTime)
			if err == nil || tc.want != nil && !errors.Is(err, tc.want) || !strings.Contains(err.Error(), tc.detail) {
				t.Fatalf("unexpected error: %v", err)
			}
			if store.calls != 1 || store.active.Info != first.Active || store.active.Results[0].Best.Raw != 842 {
				t.Fatal("invalid import reached publication or changed active data")
			}
		})
	}
}

func TestWCA05PartialReplacement(t *testing.T) {
	original := fixtureEntries(t)
	valid := makeZIP(t, original, zip.Deflate)
	baseline := new(memoryStore)
	loadFixture(t, valid, baseline)

	for _, tc := range []struct {
		name   string
		change func([]fixtureEntry)
		actual string
	}{
		{"one attempt per result", func(entries []fixtureEntry) {
			rows := strings.SplitAfter(entries[3].body, "\n")
			kept := rows[:1:1]
			for _, row := range rows[1:] {
				if strings.Contains(row, "\t1\t") {
					kept = append(kept, row)
				}
			}
			entries[3].body = strings.Join(kept, "")
		}, "{Events:4 Results:6 Attempts:6}"},
		{"results and attempts cut after first result", func(entries []fixtureEntry) {
			entries[2].body = strings.Join(strings.SplitAfter(entries[2].body, "\n")[:2], "")
			entries[3].body = strings.Join(strings.SplitAfter(entries[3].body, "\n")[:6], "")
		}, "{Events:4 Results:1 Attempts:5}"},
		{"extra event row", func(entries []fixtureEntry) {
			entries[1].body += "unused\ttime\tFixture event\t999\n"
		}, "{Events:5 Results:6 Attempts:18}"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := new(memoryStore)
			loadFixture(t, valid, store)
			entries := slices.Clone(original)
			entries[0].body = strings.Replace(entries[0].body, "2026-01-02", "2026-01-05", 1)
			tc.change(entries)
			archive := makeZIP(t, entries, zip.Deflate)
			published, err := ImportFixture(t.Context(), bytes.NewReader(archive), fixtureCounts, store, importTime.Add(3*24*time.Hour))
			if !errors.Is(err, ErrFixtureCounts) || !strings.Contains(err.Error(), tc.actual) || published != (Publication{}) {
				t.Fatalf("want row count rejection, got %+v, %v", published, err)
			}
			if store.calls != 1 || store.activations != 1 || !reflect.DeepEqual(store.active, baseline.active) {
				t.Fatal("partial replacement reached publication or altered the prior snapshot")
			}
		})
	}
}

func TestWCA05ExactRowLimit(t *testing.T) {
	for _, tc := range []struct {
		rows int
		want error
	}{
		{10_000, nil},
		{10_001, ErrLimit},
	} {
		t.Run(fmt.Sprint(tc.rows), func(t *testing.T) {
			entries := fixtureEntries(t)
			var rows strings.Builder
			rows.WriteString(entries[1].body)
			for i := range tc.rows - fixtureCounts.Events {
				fmt.Fprintf(&rows, "fixture%d\ttime\tFixture event\t10\n", i)
			}
			entries[1].body = rows.String()
			expected := fixtureCounts
			expected.Events = tc.rows
			archive := makeZIP(t, entries, zip.Deflate)
			store := new(memoryStore)
			published, err := ImportFixture(t.Context(), bytes.NewReader(archive), expected, store, importTime)
			if tc.want != nil {
				if !errors.Is(err, tc.want) || !strings.Contains(err.Error(), "rows") || store.calls != 0 {
					t.Fatalf("want row limit rejection before publication, got %+v, %v", published, err)
				}
			} else if err != nil || !published.Changed || len(store.active.Events) != tc.rows {
				t.Fatalf("want publication with %d event rows, got %+v, %v", tc.rows, published, err)
			}
		})
	}
}

func TestFixtureCRLF(t *testing.T) {
	entries := fixtureEntries(t)
	for i := range entries {
		entries[i].body = strings.ReplaceAll(entries[i].body, "\n", "\r\n")
	}
	loadFixture(t, makeZIP(t, entries, zip.Deflate), new(memoryStore))
}

func editEntry(index int, old, replacement string) func(*testing.T, []fixtureEntry) []byte {
	return func(t *testing.T, entries []fixtureEntry) []byte {
		t.Helper()
		if !strings.Contains(entries[index].body, old) {
			t.Fatalf("fixture missing edit target in %s", entries[index].name)
		}
		entries[index].body = strings.Replace(entries[index].body, old, replacement, 1)
		return makeZIP(t, entries, zip.Deflate)
	}
}

func TestWCA07OutageKeepsDatedSnapshot(t *testing.T) {
	archive := makeZIP(t, fixtureEntries(t), zip.Deflate)
	store := new(memoryStore)
	published := loadFixture(t, archive, store)
	now := importTime.Add(24 * time.Hour)
	unavailable := errors.New("synthetic export reader unavailable")
	interrupted := io.MultiReader(bytes.NewReader(archive[:len(archive)/2]), iotest.ErrReader(unavailable))
	if _, err := ImportFixture(t.Context(), interrupted, fixtureCounts, store, now); !errors.Is(err, unavailable) {
		t.Fatalf("expected reader error, got %v", err)
	}
	active := store.active
	const maxAge = 48 * time.Hour
	if active.Info != published.Active || active.Results[0].Best.String() != "8.42 s" || store.calls != 1 ||
		active.Info.StaleAt(importTime, maxAge) || !active.Info.StaleAt(now, maxAge) {
		t.Fatal("outage changed prior results, attribution or freshness")
	}
}

func TestFixtureDemo(t *testing.T) {
	store := new(memoryStore)
	loadFixture(t, makeZIP(t, fixtureEntries(t), zip.Deflate), store)
	info, results := store.active.Info, store.active.Results
	t.Logf("SYNTHETIC FIXTURE | WCA export format %s | export %s | imported %s",
		info.FormatVersion, info.ExportedAt.Format(time.RFC3339), info.ImportedAt.Format(time.RFC3339))
	for _, result := range results {
		t.Logf("%s | %s | %s | round %s | place %d | best %s | average %s",
			result.CompetitionID, result.PersonID, result.EventID, result.RoundTypeID, result.Position, result.Best, result.Average)
	}
	for _, attempt := range results[1].Attempts[1:3] {
		t.Logf("Fixture result %d attempt %d: %s", results[1].ID, attempt.Number, attempt.Value)
	}
	t.Logf("Fixture result %d attempt %d: %s", results[2].ID, results[2].Attempts[2].Number, results[2].Attempts[2].Value)
}
