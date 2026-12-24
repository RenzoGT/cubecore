package learn

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"
)

var (
	slugPattern    = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)
	variantPattern = regexp.MustCompile(`^[a-z0-9-]{1,40}$`)
	uuidPattern    = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)
)

func ValidID(id string) bool { return uuidPattern.MatchString(id) }

func validSlug(slug string) bool { return len(slug) <= 80 && slugPattern.MatchString(slug) }

type content struct {
	Credit      credit           `json:"credit"`
	Setup       string           `json:"setup,omitempty"`
	Orientation *orientation     `json:"orientation,omitempty"`
	Diagram     *diagram         `json:"diagram,omitempty"`
	Variants    []variant        `json:"variants,omitempty"`
	Sections    []section        `json:"sections"`
	Texts       map[string]texts `json:"texts"`
}

type credit struct {
	Author  string `json:"author"`
	License string `json:"license"`
}

type orientation struct {
	Up         string `json:"up"`
	Front      string `json:"front"`
	UpColor    string `json:"upColor"`
	FrontColor string `json:"frontColor"`
}

type diagram struct {
	Kind     string `json:"kind"`
	Facelets string `json:"facelets"`
}

type variant struct {
	Key           string  `json:"key"`
	Adjustment    *string `json:"adjustment"`
	Algorithm     string  `json:"algorithm"`
	Goal          string  `json:"goal"`
	StartFacelets string  `json:"startFacelets"`
	Groups        [][]int `json:"groups"`
}

type section struct {
	Algorithm *string `json:"algorithm"`
}

type texts struct {
	Title       string        `json:"title"`
	Summary     string        `json:"summary"`
	Recognition string        `json:"recognition,omitempty"`
	Grip        string        `json:"grip,omitempty"`
	DiagramAlt  string        `json:"diagramAlt,omitempty"`
	Sections    []textBlock   `json:"sections"`
	Variants    []variantText `json:"variants,omitempty"`
}

type textBlock struct {
	Title string `json:"title"`
	Body  string `json:"body"`
}

type variantText struct {
	Label     string      `json:"label"`
	FingerTip *string     `json:"fingerTip"`
	Groups    []textBlock `json:"groups"`
}

func textLength(value string) int {
	size := 0
	for _, r := range value {
		size += utf16.RuneLen(r)
	}
	return size
}

func plain(value string, max int) bool {
	return strings.TrimFunc(value, func(r rune) bool { return unicode.IsSpace(r) || r == '\uFEFF' }) != "" &&
		textLength(value) <= max &&
		strings.IndexFunc(value, unicode.IsControl) == -1
}

func validBlocks(blocks []textBlock, count int) bool {
	if blocks == nil || len(blocks) != count {
		return false
	}
	for _, block := range blocks {
		if !plain(block.Title, 120) || !plain(block.Body, 2000) {
			return false
		}
	}
	return true
}

// The typed round trip also checks key presence. A nullable field appears
// as null in the canonical document; omitting it changes the shape.
// Case-only fields are omitted for guides and verified separately for cases.
func validateContent(kind string, raw []byte) ([]byte, [32]byte, error) {
	var c content
	if !utf8.Valid(raw) || json.Unmarshal(raw, &c) != nil {
		return nil, [32]byte{}, errors.New("invalid content JSON")
	}
	var source any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if err := decoder.Decode(&source); err != nil {
		return nil, [32]byte{}, errors.New("invalid content JSON")
	}
	encode := func(value any) []byte {
		var buf bytes.Buffer
		encoder := json.NewEncoder(&buf)
		encoder.SetEscapeHTML(false)
		// Both inputs are JSON values decoded successfully or typed Go structs.
		_ = encoder.Encode(value)
		return bytes.TrimSuffix(buf.Bytes(), []byte("\n"))
	}
	canonical := encode(source)
	var expected any
	decoder = json.NewDecoder(bytes.NewReader(encode(c)))
	decoder.UseNumber()
	_ = decoder.Decode(&expected)
	if !bytes.Equal(canonical, encode(expected)) {
		return nil, [32]byte{}, errors.New("content contains missing or unknown keys")
	}
	if err := c.validate(kind); err != nil {
		return nil, [32]byte{}, err
	}
	return canonical, sha256.Sum256(canonical), nil
}

func (c content) validate(kind string) error {
	if !plain(c.Credit.Author, 120) || !plain(c.Credit.License, 120) || len(c.Texts) != 2 || c.Sections == nil {
		return errors.New("invalid credit, locales or sections")
	}
	for _, locale := range []string{"PT_BR", "EN"} {
		text := c.Texts[locale]
		if !plain(text.Title, 120) || !plain(text.Summary, 2000) || !validBlocks(text.Sections, len(c.Sections)) {
			return fmt.Errorf("invalid %s lesson text", locale)
		}
		switch kind {
		case "GUIDE":
			if text.Recognition != "" || text.Grip != "" || text.DiagramAlt != "" || len(text.Variants) != 0 {
				return errors.New("guide contains case text")
			}
		case "CASE":
			if !plain(text.Recognition, 2000) || !plain(text.Grip, 2000) || !plain(text.DiagramAlt, 2000) ||
				len(text.Variants) != len(c.Variants) {
				return fmt.Errorf("invalid %s case text", locale)
			}
			for i, variant := range text.Variants {
				if !plain(variant.Label, 120) || (variant.FingerTip != nil && !plain(*variant.FingerTip, 2000)) ||
					!validBlocks(variant.Groups, len(c.Variants[i].Groups)) {
					return fmt.Errorf("invalid %s variant text", locale)
				}
			}
		}
	}
	switch kind {
	case "GUIDE":
		if len(c.Sections) == 0 || c.Setup != "" || c.Orientation != nil || c.Diagram != nil || len(c.Variants) != 0 {
			return errors.New("invalid guide sections")
		}
		for _, section := range c.Sections {
			if section.Algorithm != nil {
				if _, err := notation(*section.Algorithm); err != nil {
					return err
				}
			}
		}
		return nil
	case "CASE":
		return c.validateCase()
	default:
		return errors.New("invalid lesson kind")
	}
}

func (c content) validateCase() error {
	if len(c.Sections) != 0 || len(c.Variants) == 0 ||
		c.Orientation == nil || *c.Orientation != (orientation{"U", "F", "YELLOW", "ORANGE"}) {
		return errors.New("invalid case variants, sections or orientation")
	}
	setup, err := notation(c.Setup)
	if err != nil {
		return err
	}
	pattern := facelets(setup)
	if c.Diagram == nil || c.Diagram.Facelets != pattern ||
		(c.Diagram.Kind != "FULL_CUBE" && (c.Diagram.Kind != "LAST_LAYER" || !lowerLayersIntact(pattern))) {
		return errors.New("invalid case diagram")
	}
	keys := make(map[string]bool, len(c.Variants))
	for _, v := range c.Variants {
		if !variantPattern.MatchString(v.Key) || keys[v.Key] {
			return errors.New("invalid or duplicate variant key")
		}
		keys[v.Key] = true
		if err := v.validate(setup); err != nil {
			return err
		}
	}
	return nil
}

func (v variant) validate(setup []string) error {
	start := append([]string(nil), setup...)
	if v.Adjustment != nil {
		adjustment, err := notation(*v.Adjustment)
		if err != nil {
			return err
		}
		start = append(start, adjustment...)
	}
	if facelets(start) != v.StartFacelets {
		return errors.New("setup and adjustment do not produce the variant start")
	}
	moves, err := notation(v.Algorithm)
	if err != nil {
		return err
	}
	final := facelets(append(start, moves...))
	switch v.Goal {
	case "EXACT_SOLVED":
		if final != solved {
			return errors.New("variant does not solve the cube")
		}
	case "LAST_LAYER_ORIENTED":
		if !strings.HasPrefix(final, "UUUUUUUUU") || !lowerLayersIntact(final) {
			return errors.New("variant does not orient the last layer")
		}
	default:
		return errors.New("invalid goal")
	}
	next := 1
	for _, group := range v.Groups {
		if len(group) != 2 || group[0] != next || group[1] < next || group[1] > len(moves) {
			return errors.New("invalid move groups")
		}
		next = group[1] + 1
	}
	if next != len(moves)+1 {
		return errors.New("incomplete move groups")
	}
	return nil
}
