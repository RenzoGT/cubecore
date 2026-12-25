package wcaimport

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"time"
)

const (
	maxArchiveBytes  = 2 << 20
	maxExpandedBytes = 8 << 20
	maxMetadataBytes = 4 << 10
	maxLineBytes     = 8 << 10
	maxRowsPerTable  = 10_000
)

const (
	metadataFile = "metadata.json"
	eventsFile   = "WCA_export_events.tsv"
	resultsFile  = "WCA_export_results.tsv"
	attemptsFile = "WCA_export_result_attempts.tsv"
)

var (
	ErrLimit              = errors.New("WCA fixture limit exceeded")
	ErrUnsupportedVersion = errors.New("unsupported WCA export format")
	ErrFixtureCounts      = errors.New("WCA fixture row counts do not match expectations")
	ErrOlderSnapshot      = errors.New("WCA fixture is older than the active snapshot")
	ErrConflictingDate    = errors.New("different WCA fixtures have the same export date")
)

type Publication struct {
	Active  SnapshotInfo
	Changed bool
}

// FixtureCounts specifies the exact data row totals for a synthetic fixture.
// The caller must obtain these totals independently of the ZIP being validated.
type FixtureCounts struct {
	Events   int
	Results  int
	Attempts int
}

// Store atomically stages and activates a complete fixture snapshot. Compare
// with the current snapshot and switch the pointer in the same transaction.
// Exact replay returns the original active info with Changed=false. Reject an
// older date or a different digest at the same date with the corresponding
// sentinel. A failed write leaves the previous snapshot active. If commit
// acknowledgement is lost, retry the same archive to resolve the outcome.
// Use a namespace dedicated to synthetic fixtures.
type Store interface {
	PublishFixture(context.Context, Snapshot) (Publication, error)
}

// ImportFixture accepts a bounded ZIP built for this fixture profile. Its
// provenance is synthetic even if its shape matches the public WCA export.
// Publication requires the archive to match the caller's trusted row counts.
// importedAt is a caller-supplied clock reading for this import attempt.
func ImportFixture(ctx context.Context, input io.Reader, expected FixtureCounts, store Store, importedAt time.Time) (Publication, error) {
	if err := ctx.Err(); err != nil {
		return Publication{}, err
	}
	archive, err := io.ReadAll(io.LimitReader(input, maxArchiveBytes+1))
	if err != nil {
		return Publication{}, fmt.Errorf("read WCA fixture: %w", err)
	}
	if len(archive) > maxArchiveBytes {
		return Publication{}, fmt.Errorf("%w: compressed bytes", ErrLimit)
	}

	files, err := openFixture(archive)
	if err != nil {
		return Publication{}, err
	}
	info, err := readMetadata(files[metadataFile], importedAt)
	if err != nil {
		return Publication{}, err
	}
	info.Digest = sha256.Sum256(archive)
	snapshot, err := readSnapshot(ctx, files, info, expected)
	if err != nil {
		return Publication{}, err
	}
	if err := ctx.Err(); err != nil {
		return Publication{}, err
	}
	published, err := store.PublishFixture(ctx, snapshot)
	if err != nil {
		return Publication{}, fmt.Errorf("publish WCA fixture: %w", err)
	}
	return published, nil
}

func openFixture(archive []byte) (map[string]*zip.File, error) {
	reader, err := zip.NewReader(bytes.NewReader(archive), int64(len(archive)))
	if err != nil {
		return nil, fmt.Errorf("open WCA fixture ZIP: %w", err)
	}
	if len(reader.File) != 4 {
		return nil, errors.New("WCA fixture ZIP must contain four entries")
	}
	files := make(map[string]*zip.File, len(reader.File))
	var expanded uint64
	for _, file := range reader.File {
		switch file.Name {
		case metadataFile, eventsFile, resultsFile, attemptsFile:
		default:
			return nil, errors.New("unexpected WCA fixture ZIP entry")
		}
		if !file.Mode().IsRegular() || files[file.Name] != nil {
			return nil, errors.New("non-regular or duplicate WCA fixture ZIP entry")
		}
		if file.UncompressedSize64 > maxExpandedBytes-expanded {
			return nil, fmt.Errorf("%w: expanded bytes", ErrLimit)
		}
		expanded += file.UncompressedSize64
		files[file.Name] = file
	}
	return files, nil
}

func readMetadata(file *zip.File, importedAt time.Time) (SnapshotInfo, error) {
	if file.UncompressedSize64 > maxMetadataBytes {
		return SnapshotInfo{}, fmt.Errorf("%w: metadata bytes", ErrLimit)
	}
	reader, err := file.Open()
	if err != nil {
		return SnapshotInfo{}, fmt.Errorf("open WCA fixture metadata: %w", err)
	}
	defer reader.Close()
	data, err := io.ReadAll(io.LimitReader(reader, maxMetadataBytes+1))
	if err != nil {
		return SnapshotInfo{}, fmt.Errorf("read WCA fixture metadata: %w", err)
	}
	if len(data) > maxMetadataBytes {
		return SnapshotInfo{}, fmt.Errorf("%w: metadata bytes", ErrLimit)
	}
	var metadata struct {
		ExportedAt time.Time `json:"export_date"`
		Version    string    `json:"export_format_version"`
	}
	if err := json.Unmarshal(data, &metadata); err != nil {
		return SnapshotInfo{}, errors.New("invalid WCA fixture metadata")
	}
	if metadata.Version != ExportFormatVersion {
		return SnapshotInfo{}, ErrUnsupportedVersion
	}
	if metadata.ExportedAt.IsZero() || importedAt.Before(metadata.ExportedAt) {
		return SnapshotInfo{}, errors.New("invalid WCA fixture export or import date")
	}
	return SnapshotInfo{
		SourceURL:     WCAFormatURL,
		Coverage:      CoverageFixture,
		FormatVersion: metadata.Version,
		ExportedAt:    metadata.ExportedAt.UTC(),
		ImportedAt:    importedAt.UTC(),
	}, nil
}
