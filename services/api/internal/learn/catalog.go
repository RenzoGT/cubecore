package learn

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/text/unicode/norm"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
)

type Queryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

type reader interface {
	Queryer
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

type Service struct {
	db  reader
	key []byte
}

func New(db reader, key []byte) *Service {
	return &Service{db: db, key: key}
}

type Lesson struct {
	ID              uuid.UUID
	Slug            string
	Kind            string
	Category        string
	Event           string
	Number          *int
	Revision        int
	CurrentRevision *int
	ReviewedAt      time.Time
	WithdrawnAt     *time.Time
	Content         content
}

type Card struct {
	ID             uuid.UUID
	Slug, Category string
	Number         *int
	Revision       int
	Title, Alt     string
	Diagram        diagram
	Variant        variant
}

type Page struct {
	Cards     []Card
	EndCursor *string
	HasNext   bool
}

func validCategory(value string) bool {
	switch value {
	case "BEGINNER", "CROSS", "F2L", "OLL", "PLL":
		return true
	default:
		return false
	}
}

func validRevision(value int) bool { return value > 0 && value <= 1<<31-1 }

func bad(reason string) error {
	return apperror.WithReason(apperror.BadUserInput, reason, "invalid learning request")
}

func readError(err error) error {
	if database.IsUnavailable(err) {
		return apperror.New(apperror.Unavailable, "service temporarily unavailable")
	}
	return apperror.New(apperror.Internal, "could not read learning catalog")
}

func (s *Service) Lesson(ctx context.Context, id, slug *string, revision *int) (Lesson, error) {
	if _, ok := identity.PrincipalFrom(ctx); !ok {
		return Lesson{}, identity.ErrUnauthenticated
	}
	if (id == nil) == (slug == nil) {
		return Lesson{}, bad("INVALID_REFERENCE")
	}
	var key uuid.NullUUID
	if id != nil {
		if !ValidID(*id) {
			return Lesson{}, bad("INVALID_ID")
		}
		key = uuid.NullUUID{UUID: uuid.MustParse(*id), Valid: true}
	}
	if revision != nil && !validRevision(*revision) {
		return Lesson{}, bad("INVALID_REVISION")
	}
	var row Lesson
	var body []byte
	err := s.db.QueryRow(ctx, `
		SELECT l.id, l.slug, l.kind, l.event, l.category, l.case_number, l.current_revision,
		       r.revision, r.reviewed_at, r.withdrawn_at,
		       CASE WHEN r.withdrawn_at IS NULL THEN r.content END
		  FROM learn_lessons l
		  JOIN LATERAL (
		        SELECT revision, reviewed_at, withdrawn_at, content
		          FROM learn_lesson_revisions
		         WHERE lesson_id = l.id
		           AND (coalesce($3::integer, l.current_revision) IS NULL
		                OR revision = coalesce($3::integer, l.current_revision))
		         ORDER BY revision DESC LIMIT 1
		  ) r ON true
		 WHERE l.id = $1::uuid OR l.slug = $2::text
	`, key, slug, revision).Scan(&row.ID, &row.Slug, &row.Kind, &row.Event, &row.Category, &row.Number,
		&row.CurrentRevision, &row.Revision, &row.ReviewedAt, &row.WithdrawnAt, &body)
	if errors.Is(err, pgx.ErrNoRows) {
		return Lesson{}, apperror.New(apperror.NotFound, "lesson unavailable")
	}
	if err != nil {
		return Lesson{}, readError(err)
	}
	if row.WithdrawnAt == nil {
		if err := json.Unmarshal(body, &row.Content); err != nil {
			return Lesson{}, readError(err)
		}
	}
	return row, nil
}

// Reviewed is the posts adapter. Accepting the existing transaction avoids a
// second pool checkout inside a publication and keeps every read contextual.
func (s *Service) Reviewed(ctx context.Context, db Queryer, id string, revision int) (bool, bool, error) {
	if !ValidID(id) || !validRevision(revision) {
		return false, false, nil
	}
	var available bool
	err := db.QueryRow(ctx, `
		SELECT EXISTS (SELECT FROM learn_lesson_revisions
		               WHERE lesson_id = $1 AND revision = $2 AND withdrawn_at IS NULL)
	`, uuid.MustParse(id), revision).Scan(&available)
	return available, false, err
}

func fold(value string) string {
	return strings.Map(func(r rune) rune {
		switch {
		case unicode.Is(unicode.M, r) || unicode.IsSpace(r) || r == '\uFEFF':
			return -1
		case r == '’' || r == '′':
			return '\''
		default:
			return unicode.ToLower(r)
		}
	}, norm.NFD.String(value))
}

func (s *Service) Algorithms(ctx context.Context, locale string, category, search *string, first *int, after *string) (Page, error) {
	member, ok := identity.PrincipalFrom(ctx)
	if !ok {
		return Page{}, identity.ErrUnauthenticated
	}
	limit := 20
	if first != nil {
		limit = *first
	}
	if limit < 1 || limit > 50 {
		return Page{}, bad("INVALID_PAGE")
	}
	scope := cursorScope{Member: member.MemberID, Locale: locale}
	if category != nil {
		scope.Category = *category
	}
	if search != nil {
		if textLength(*search) > 80 {
			return Page{}, bad("INVALID_SEARCH")
		}
		scope.Search = fold(*search)
	}
	var from position
	if after != nil && !s.openCursor(*after, scope, &from) {
		return Page{}, bad("INVALID_CURSOR")
	}
	rows, err := s.db.Query(ctx, `
		SELECT l.id, l.slug, l.category, l.case_number, r.revision, l.category_order, l.position, r.content
		  FROM learn_lessons l
		  JOIN learn_lesson_revisions r ON (r.lesson_id, r.revision) = (l.id, l.current_revision)
		 WHERE l.event = '333' AND l.kind = 'CASE' AND l.current_revision IS NOT NULL
		   AND ($1::text IS NULL OR l.category = $1)
		   AND (l.category_order, l.position, l.id) > ($2, $3, $4::uuid)
		 ORDER BY l.category_order, l.position, l.id
	`, category, from.Category, from.Order, from.ID)
	if err != nil {
		return Page{}, readError(err)
	}
	defer rows.Close()
	page := Page{Cards: make([]Card, 0, limit)}
	var last position
	for rows.Next() {
		var card Card
		var at position
		var body []byte
		if err := rows.Scan(&at.ID, &card.Slug, &card.Category, &card.Number, &card.Revision, &at.Category, &at.Order, &body); err != nil {
			return Page{}, readError(err)
		}
		card.ID = at.ID
		match, err := matchCard(&card, body, locale, scope.Search)
		if err != nil {
			return Page{}, readError(err)
		}
		if !match {
			continue
		}
		if len(page.Cards) == limit {
			page.HasNext = true
			break
		}
		page.Cards = append(page.Cards, card)
		last = at
	}
	if err := rows.Err(); err != nil {
		return Page{}, readError(err)
	}
	if len(page.Cards) != 0 {
		if len(s.key) == 0 {
			return Page{}, apperror.New(apperror.Unavailable, "service temporarily unavailable")
		}
		value := s.sealCursor(last, scope)
		page.EndCursor = &value
	}
	return page, nil
}

func matchCard(card *Card, body []byte, locale, needle string) (bool, error) {
	var c content
	if err := json.Unmarshal(body, &c); err != nil {
		return false, err
	}
	if c.Diagram == nil || len(c.Variants) == 0 {
		return false, errors.New("invalid stored case")
	}
	text := c.Texts[locale]
	number := ""
	if card.Number != nil {
		number = strconv.Itoa(*card.Number)
	}
	card.Title, card.Alt, card.Diagram, card.Variant = text.Title, text.DiagramAlt, *c.Diagram, c.Variants[0]
	if needle == "" {
		return true, nil
	}
	for _, variant := range c.Variants {
		if strings.Contains(fold(variant.Algorithm), needle) {
			card.Variant = variant
			return true, nil
		}
	}
	return strings.Contains(fold(text.Title), needle) || strings.Contains(fold(card.Category+number), needle), nil
}
