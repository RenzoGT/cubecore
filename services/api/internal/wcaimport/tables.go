package wcaimport

import (
	"archive/zip"
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"
)

func readSnapshot(ctx context.Context, files map[string]*zip.File, info SnapshotInfo, expected FixtureCounts) (Snapshot, error) {
	snapshot := Snapshot{Info: info}
	eventFormats := make(map[string]EventFormat)
	err := readTable(ctx, files[eventsFile], []string{"id", "name", "format"}, func(fields []string) error {
		id, name, format := fields[0], fields[1], EventFormat(fields[2])
		if !validKey(id) || strings.TrimSpace(name) == "" {
			return errors.New("invalid event identity")
		}
		if _, exists := eventFormats[id]; exists {
			return errors.New("duplicate event ID")
		}
		switch format {
		case FormatTime, FormatMoves, FormatMulti:
		default:
			return errors.New("unknown event format")
		}
		eventFormats[id] = format
		snapshot.Events = append(snapshot.Events, Event{ID: id, Name: name, Format: format})
		return nil
	})
	if err != nil {
		return Snapshot{}, err
	}

	resultIndexes := make(map[int64]int)
	roundEntries := make(map[[4]string]struct{})
	columns := []string{"id", "competition_id", "event_id", "round_type_id", "person_id", "format_id", "pos", "best", "average"}
	err = readTable(ctx, files[resultsFile], columns, func(fields []string) error {
		id, err := strconv.ParseInt(fields[0], 10, 64)
		if err != nil || id <= 0 {
			return errors.New("invalid result ID")
		}
		if _, exists := resultIndexes[id]; exists {
			return errors.New("duplicate result ID")
		}
		for _, key := range fields[1:6] {
			if !validKey(key) {
				return errors.New("invalid result reference")
			}
		}
		format, exists := eventFormats[fields[2]]
		if !exists {
			return errors.New("result references a missing event")
		}
		key := [4]string{fields[1], fields[2], fields[3], fields[4]}
		if _, exists := roundEntries[key]; exists {
			return errors.New("duplicate result for competition, event, round and person")
		}
		position, err := strconv.ParseInt(fields[6], 10, 32)
		if err != nil || position <= 0 {
			return errors.New("invalid result position")
		}
		best, err := parseValue(fields[7], format, false)
		if err != nil {
			return fmt.Errorf("invalid best: %w", err)
		}
		average, err := parseValue(fields[8], format, true)
		if err != nil {
			return fmt.Errorf("invalid average: %w", err)
		}
		resultIndexes[id] = len(snapshot.Results)
		roundEntries[key] = struct{}{}
		snapshot.Results = append(snapshot.Results, Result{
			ID: id, CompetitionID: fields[1], EventID: fields[2], RoundTypeID: fields[3],
			PersonID: fields[4], FormatID: fields[5], Position: int32(position), Best: best, Average: average,
		})
		return nil
	})
	if err != nil {
		return Snapshot{}, err
	}

	err = readTable(ctx, files[attemptsFile], []string{"result_id", "attempt_number", "value"}, func(fields []string) error {
		id, err := strconv.ParseInt(fields[0], 10, 64)
		if err != nil || id <= 0 {
			return errors.New("invalid attempt result ID")
		}
		index, exists := resultIndexes[id]
		if !exists {
			return errors.New("attempt references a missing result")
		}
		number, err := strconv.ParseUint(fields[1], 10, 8)
		if err != nil || number == 0 {
			return errors.New("invalid attempt number")
		}
		result := &snapshot.Results[index]
		value, err := parseValue(fields[2], eventFormats[result.EventID], false)
		if err != nil {
			return err
		}
		result.Attempts = append(result.Attempts, Attempt{Number: uint8(number), Value: value})
		return nil
	})
	if err != nil {
		return Snapshot{}, err
	}

	actual := FixtureCounts{Events: len(snapshot.Events), Results: len(snapshot.Results)}
	for _, result := range snapshot.Results {
		if len(result.Attempts) == 0 {
			return Snapshot{}, errors.New("fixture result has no attempt rows")
		}
		actual.Attempts += len(result.Attempts)
		slices.SortFunc(result.Attempts, func(a, b Attempt) int { return int(a.Number) - int(b.Number) })
		for i := 1; i < len(result.Attempts); i++ {
			if result.Attempts[i].Number == result.Attempts[i-1].Number {
				return Snapshot{}, errors.New("duplicate attempt number for result")
			}
		}
	}
	if actual != expected {
		return Snapshot{}, fmt.Errorf("%w: got %+v, expected %+v", ErrFixtureCounts, actual, expected)
	}
	return snapshot, nil
}

func parseValue(field string, format EventFormat, average bool) (Value, error) {
	raw, err := strconv.ParseInt(field, 10, 32)
	if err != nil {
		return Value{}, errors.New("invalid result integer")
	}
	return decodeValue(format, int32(raw), average)
}

func validKey(value string) bool {
	if len(value) == 0 || len(value) > 64 || value == "NULL" {
		return false
	}
	for _, c := range value {
		if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '-' || c == '_') {
			return false
		}
	}
	return true
}

func readTable(ctx context.Context, file *zip.File, required []string, consume func([]string) error) error {
	input, err := file.Open()
	if err != nil {
		return fmt.Errorf("open %s: %w", file.Name, err)
	}
	defer input.Close()
	// Reading to EOF verifies the ZIP member CRC and uncompressed size.
	reader := bufio.NewReaderSize(input, maxLineBytes)
	header, err := readTSVLine(reader)
	if err != nil {
		return fmt.Errorf("%s header: %w", file.Name, err)
	}
	indexes, err := columnIndexes(header, required)
	if err != nil {
		return fmt.Errorf("%s header: %w", file.Name, err)
	}

	projected := make([]string, len(required))
	for line := 2; ; line++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		fields, err := readTSVLine(reader)
		if err == io.EOF && line > 2 {
			return nil
		}
		if err != nil {
			return fmt.Errorf("%s line %d: %w", file.Name, line, err)
		}
		if line-1 > maxRowsPerTable {
			return fmt.Errorf("%s: %w: rows", file.Name, ErrLimit)
		}
		if len(fields) != len(header) {
			return fmt.Errorf("%s line %d: wrong column count", file.Name, line)
		}
		for i, index := range indexes {
			projected[i] = fields[index]
		}
		if err := consume(projected); err != nil {
			return fmt.Errorf("%s line %d: %w", file.Name, line, err)
		}
	}
}

func readTSVLine(reader *bufio.Reader) ([]string, error) {
	line, err := reader.ReadSlice('\n')
	if err == bufio.ErrBufferFull {
		return nil, fmt.Errorf("%w: line bytes", ErrLimit)
	}
	if err == io.EOF && len(line) > 0 {
		return nil, io.ErrUnexpectedEOF
	}
	if err != nil {
		return nil, err
	}
	if !utf8.Valid(line) {
		return nil, errors.New("invalid UTF-8 in TSV")
	}
	text := strings.TrimSuffix(strings.TrimSuffix(string(line), "\n"), "\r")
	return strings.Split(text, "\t"), nil
}

func columnIndexes(header, required []string) ([]int, error) {
	columns := make(map[string]int, len(header))
	for i, name := range header {
		if _, exists := columns[name]; exists || name == "" {
			return nil, errors.New("empty or duplicate column")
		}
		columns[name] = i
	}
	indexes := make([]int, len(required))
	for i, name := range required {
		index, exists := columns[name]
		if !exists {
			return nil, fmt.Errorf("missing %s column", name)
		}
		indexes[i] = index
	}
	return indexes, nil
}
