package mediadata

import (
	"bytes"
	"context"
	_ "embed"

	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
)

//go:embed blue.mp4
var mp4 []byte

//go:embed blue.webm
var webm []byte

//go:embed blue.png
var poster []byte

func Video(mediaType string) []byte {
	switch mediaType {
	case "MP4":
		return bytes.Clone(mp4)
	case "WEBM":
		return bytes.Clone(webm)
	default:
		return nil
	}
}

// Processor recognizes only the two checked-in synthetic clips. It never
// treats an arbitrary header or a declared duration as validated video.
type Processor struct{}

func (Processor) Process(ctx context.Context, mediaType string, video []byte) (social.MediaMetadata, error) {
	if err := ctx.Err(); err != nil {
		return social.MediaMetadata{}, err
	}
	expected := Video(mediaType)
	if expected == nil || !bytes.Equal(video, expected) {
		return social.MediaMetadata{Failure: "INVALID_VIDEO"}, nil
	}
	return social.MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}, nil
}

func (Processor) Poster() []byte { return bytes.Clone(poster) }

// Lessons is an explicitly selected integration fixture. It carries no
// authoring path or live BE5 dependency.
type Lessons struct{}

const SuneID = "70000000-0000-4000-8000-000000000027"

func (Lessons) Reviewed(_ context.Context, _ learn.Reader, refs []learn.Reference) (map[learn.Reference]bool, error) {
	sune := learn.Reference{ID: SuneID, Revision: 1}
	for _, ref := range refs {
		if ref == sune {
			return map[learn.Reference]bool{sune: true}, nil
		}
	}
	return nil, nil
}
