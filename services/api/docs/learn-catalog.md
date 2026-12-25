# Learn catalog · learn-v1

BE5-LEARN-A implements the catalog reads from the [reviewed learn-v1 contract](../../../docs/harness/proposals/learn-v1/README.md) and the [learning acceptance map](../../../specs/learning/README.md). The executable [SDL](../schema/learn.graphql) exposes `learnAlgorithms` and `learnLesson`. BE5-LEARN-B supplies the viewer state through [path progress and explicit marks](learn-progress.md).

See the [local test evidence](learn-catalog-evidence.md).

Every request needs a BE2 session. Send one Learn root field per GraphQL document. Responses are `Cache-Control: no-store`. `learnLesson` accepts exactly one of the canonical UUID or the slug, and an optional positive revision. A superseded pin can stay open. The latest withdrawn revision returns `LearnWithdrawnLesson`, and future unpinned visits never fall back to an older revision. Missing revisions, unpublished lessons and malformed slugs return `NOT_FOUND`.

`learnAlgorithms` lists open cases in category, editorial position and UUID order. The page defaults to 20 and caps at 50. Search folds case, accents, spaces and typographic primes, then searches the localized title, case number and variant algorithms. The first matching variant supplies the card. A signed cursor is specific to the member, locale, category and normalized search. Restart at the first page if those change.

## Disposable database roles

Use PostgreSQL 17 on a dedicated loopback port and a database made for this API. The example uses port 55492 and database `cubecore_learn_lab`. Create three distinct roles and a schema on that disposable instance as its administrator. These login roles assume a local test cluster with loopback authentication configured for the lab. Keep the schema owner and publisher credentials out of the API process.

```sql
CREATE ROLE learn_lab_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE learn_lab_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE learn_lab_publisher LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE SCHEMA learn_lab AUTHORIZATION learn_lab_owner;
ALTER ROLE learn_lab_owner IN DATABASE cubecore_learn_lab SET search_path = learn_lab;
ALTER ROLE learn_lab_api IN DATABASE cubecore_learn_lab SET search_path = learn_lab;
ALTER ROLE learn_lab_publisher IN DATABASE cubecore_learn_lab SET search_path = learn_lab;
```

From `services/api`, run the migration and [grant script](learn-catalog-grants.sql) as the owner, then give the API process its reader and existing app writer role. Neither application role should own the database or schema, inherit the owner, or have elevated role attributes. Apply the current grant script after 00007 and reapply it whenever 00007 is reapplied. On a disposable PostgreSQL 17 installation with `psql` on PATH:

```sh
export CUBECORE_API_DATABASE_URL='postgres://learn_lab_owner@127.0.0.1:55492/cubecore_learn_lab?sslmode=disable'
go run ./cmd/migrate up
psql "$CUBECORE_API_DATABASE_URL" -v schema=learn_lab -v api=learn_lab_api -v publisher=learn_lab_publisher -f docs/learn-catalog-grants.sql
export CUBECORE_API_DATABASE_URL='postgres://learn_lab_api@127.0.0.1:55492/cubecore_learn_lab?sslmode=disable'
export CUBECORE_API_ADDR=127.0.0.1:3042
go run ./cmd/api
```

At the database boundary the API can select the catalog and invoke the narrow lesson lock. The publisher can append identities and revisions, adjust editorial position and withdraw, which is permanent. SQL triggers guard immutable fields and maintain the current pointer. The definer lock resolves the installation schema explicitly. Invoker triggers also put the installed schema ahead of temporary relations. The publisher cannot read member or social data.

If the API role cannot select the migration history, `/readyz` reports the database as `unreachable`. Apply the role grants before starting the API.

## Editorial command

The command validates both languages and the complete content shape, including nullable fields, before it appends content. It independently applies outer turns to verify the setup, starting stickers and goal, and checks that move groups cover each counted turn. A revision with identical content can be retried without changing timestamps or reopening a withdrawal. Identity and slug are fixed, and a correction uses the next revision.

For a new revision, the command stores the operator-supplied RFC 3339 review time and uses its clock for the publication time. It currently accepts a review time in the future or after the publication time. The retry check compares the content digest for that identity and revision. A retry with identical content and a different review time succeeds and preserves both timestamps from the original publication. Editorial policy for allowable dates is still open.

```sh
export CUBECORE_API_PUBLISHER_DATABASE_URL='postgres://learn_lab_publisher@127.0.0.1:55492/cubecore_learn_lab?sslmode=disable'
go run ./cmd/learn-publish create < identity.json
go run ./cmd/learn-publish publish "$LESSON_ID" 1 "$REVIEWED_AT_RFC3339" < content.json
go run ./cmd/learn-publish withdraw "$LESSON_ID" 1
```

`identity.json` has exactly `id`, `slug`, `kind`, `event`, `category`, `number` and `position`. Use an explicit null for an unnumbered lesson. `content.json` is the revision's `content` object. The [approved synthetic fixtures](../../../docs/harness/proposals/learn-v1/fixtures.json) are suitable for automated tests and disposable exercises only. Migrations create an empty catalog. Editorial approval and release of lesson text remain separate decisions.

## Posts UUID transition

Posts still store the lesson ID as text and the revision as an integer. New previews and publications require the canonical lesson UUID. The adapter looks up the exact revision on detail reads and in one batch per Following, Discovery or Saved page. Withdrawing a revision removes its reference from an otherwise authorized post. A superseded revision stays visible while it is open. A slug left in an existing post resolves to no lesson. A preview made before the transition expires or becomes stale. Existing publication receipts keep their digest and replay behavior.

Use a disposable database for the UUID transition. Before upgrading any retained database, the owner checks for legacy IDs and separately reviews a mapping if any are found:

```sql
SELECT lesson_id, count(*) FROM social_posts
WHERE lesson_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
GROUP BY lesson_id;
```

## Rollback

For the catalog rollback exercise, first return to version 6 using the [progress rollback](learn-progress.md#receipt-retention-and-rollback). Stop the API, connect as the migration owner, and run `go run ./cmd/migrate down` once at version 6. It removes the Learn catalog tables, their revisions, and functions. Migration 00005, social posts, and training and identity rows remain. Restart the base API only on schema version 5. To repeat the exercise, run `go run ./cmd/migrate up`, apply the grants again, and reload disposable fixtures through the editorial gate. If Learn data has to be kept, export and verify the catalog before considering any down migration. Rolling back 00006 does not restore the prior slug contract to UUID-tagged posts. Confirm client and binary revisions together before using the BE4 fixture workflow again.
