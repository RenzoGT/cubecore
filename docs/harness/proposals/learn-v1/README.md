# learn-v1 · Learning contract proposal

**Proposal, revision R2, for an independent retest · 23 December 2026** · Task BE5-LEARN-CONTRACT-R2 · Base `e7d0f12` · [SDL](schema.graphql) · [Fixtures](fixtures.json) · [Tables](tables.sql) · [Grants](grants.sql) · [Reference model](reference.mjs) · [Tests and evidence](#evidence)

R1 answered the [review that blocked `ee0b9dd`](https://github.com/RenzoGT/cubecore/blob/4173c7d0be52036e1676d969df7a21f3649dc97e/docs/harness/reviews/learn-contract-review.md). R2 answers the [retest that blocked `22505eb`](https://github.com/RenzoGT/cubecore/blob/106c989b86fae92d568356fe5447285e0d83fef2/docs/harness/reviews/learn-contract-r1-retest.md) on LEARN-R2 and LEARN-R4 and leaves the rules it cleared unchanged. [Evidence](#evidence) maps each finding to its rule and its tests. BE5 and WEB5 stay blocked until this revision is accepted.

This directory is the whole proposal. Nothing here is served, migrated, imported by an application or approved. It does not change [posts-v1](../../posts-v1/README.md), [training-v1](../../training-v1/README.md), the live SDL or the board. All data is synthetic and the lesson texts have had no editorial review.

Sources: [LEARN-01 to LEARN-06](../../../../specs/learning/README.md), the two tabs in [revision 9300fdb](https://github.com/RenzoGT/cubecore/blob/9300fdb3ba175137ed890f5295cd9c8477430ddc/specs/learning/README.md#learn-entry-points), the [cube architecture](../../../architecture/cube-3d.md), [Atlas L01 to L21](../../../design/atlas/inventory.md#l01) and, as an experiment only, the unreviewed [preview in #55](https://github.com/RenzoGT/cubecore/pull/55) at `4ea4192`.

## The model

```mermaid
flowchart LR
  T["Trilhas · Learning paths"] --> P["Path · ordered steps"]
  P -->|lessonId| L["Lesson · UUID, slug"]
  G["Algoritmos · Algorithms"] -->|kind CASE| L
  O["Post · lessonId + revision"] --> L
  L --> R["Immutable revision · both languages"]
  L -. optional .-> D["Drill in the Timer"]
```

1. **One lesson, two doors.** A lesson is a `GUIDE` (explanation) or a `CASE` (a recognizable pattern with algorithms). A path step holds only a `lessonId`. Algorithms lists the `CASE` lessons. Both resolve the same current revision, so they cannot disagree about Sune.
2. **Three identifiers.** The UUID is the only reference stored in posts, drafts, progress and drills. The slug, such as `333-oll-sune`, is for people and addresses, the same in every language and fixed from creation. The revision is a positive integer.
3. **Published facts never change.** A lesson keeps its slug, kind, event, category and number. Any correction, including a translation, is a new revision with both languages. Withdrawal is the only later event and it is permanent for that revision.
4. **Reading is free of effects.** No query starts a path, marks a case, creates a drill or counts a view. Progress changes only through three mutations that name a path or a mark on purpose.
5. **The Timer owns times.** learn-v1 stores no solve, drill or duration.

| Atlas | Served by |
| --- | --- |
| L01 Aprender | `learnPaths` and `learnResume` for Trilhas, `learnAlgorithms` for Algoritmos. The artwork predates the two tabs |
| L02, L03, L04 paths and steps | `learnPath`, `saveLearnPosition`, `setLearnStepDone` |
| L05, L06 library and OLL cases | `learnAlgorithms` with `category` and `search`. Filters by mark work on loaded rows. "2 olhares" and downloads are open |
| L07 to L13, L22 case, player, variants, notation | `learnLesson` alone. L12 is interface text |
| L14, L15, L16 practice | Brief in Learn, measurement in the Timer. See [Practice and return](#practice-and-return) |
| L20, L24 progress and learned | `learnPaths`, `learnPath`, `setLearnMark` |
| L21 withdrawn | `LearnWithdrawnLesson` |
| L17, L18, L19 review queue, recognition, favorites | Outside learn-v1. [D44](../../../design/atlas/coverage.md#d44) is open |

## Fields and nullability

[schema.graphql](schema.graphql) is the authority. Tests execute reference model responses against the live API SDL and the proposal definitions for the remaining Learn operations. The rules that types cannot express:

| Field | Rule |
| --- | --- |
| `LearnLesson.currentRevision` | The revision new visits get. Differs from `revision` when a post pinned an older one. Null only when the current one was withdrawn |
| `case`, `sections` | `CASE` fills `case` and leaves `sections` empty. `GUIDE` does the opposite |
| `setup` | From a solved cube in `orientation` to the start pattern. Reviewed on its own, never derived by inverting an algorithm |
| `orientation` | learn-v1 accepts U up and F front, shown as yellow and orange. Moves are relative to that grip |
| `diagram.facelets` | The pattern to recognize: the state after `setup`, before any adjustment. 54 letters in the order of the [reviewed fixture](../../../architecture/fixtures/sune-facelets.json). `LAST_LAYER` means only the U color matters, and requires intact lower layers |
| `variants` | At least one. The first is the default and the one a post opens. `key` is stable within the lesson |
| `adjustment` | Moves done once after `setup` and before the algorithm. Never counted as a step. Null when none |
| `startFacelets` | The state after `setup` and `adjustment`. It is the player's move 0 and where a timed drill starts. Equal to `diagram.facelets` when there is no adjustment |
| `moveIndex` | Moves of `algorithm` already shown, 0 to `moveCount`. The adjustment is not one of them |
| `algorithm` | Flat outer turns `U R F D L B` with `'` or `2`, single spaces, at most 40 moves. `U2` is one step. No groups, slices, rotations, wide turns or HTML |
| `goal` | `EXACT_SOLVED` or `LAST_LAYER_ORIENTED`. Checked from setup, adjustment and algorithm before publication |
| `groups` | Inclusive ranges that cover every move once, in order, with one text per language |
| `LearnLessonViewer` | `mark` null and `revision` 0 until the member sets one. A cleared mark keeps its revision |
| `LearnPath.viewer` | Null until the first accepted write to that path |
| `LearnPosition` | Already resolved for reopening. A changed lesson returns the new revision, the default variant and move 0 with `contentChanged`. A withdrawn one returns null revision and variant |
| `LearnPathStep.id` | A step keeps its lesson for life. Another lesson in the same place is another step, so "done" never changes meaning |

### Omitted and null

An omitted nullable input field or argument means null. The server normalizes it before validation and before the receipt digest, so both spellings are one operation. For `variantKey` null means "none", which only a `GUIDE` accepts. For `mark` it clears the mark. For `first` it means 20. gqlgen gives Go a nil pointer in both cases, so BE5 needs no omittable type.

### Titles and languages

A step title belongs to the path, because "Yellow face" and "OLL: Sune" may open the same lesson. The language is an argument and is echoed in `locale`. A revision without both languages cannot be published, so there is no fallback language.

### Publication gate

`checkRevision` and `publishPath` in the [reference model](reference.mjs) are the only way into the catalog. The fixtures go through them too. They refuse:

- a missing or unknown key at any depth, a blank text, a wrong enum, or lists of different lengths between the two languages. Titles, labels, author and license have up to 120 characters, other texts up to 2,000, without control characters
- a null anywhere except `adjustment`, `fingerTip`, a guide section's `algorithm` and a step's `minutes`. These four must still be written as null
- a diagram, start state or goal that the moves do not produce, and move groups that skip or repeat a move
- a new lesson or path that reuses an ID or slug, a lesson number within its set, or a path position. Creating never replaces what is published
- a path without steps, with more than 50, with a repeated step, with a step that already belongs to another path or lesson, or with a lesson that is not open at that moment

## Reads

| Query | Behavior |
| --- | --- |
| `learnAlgorithms` | Needs no path. Category, case order, then ID. 20 by default, 50 at most. `search` up to 80 characters matches title, case number and notation, ignoring case, accents, spaces and typographic primes. A card shows the first variant whose notation matched, named by `variantKey`, or else the default. The cursor is authenticated and bound to member, language, category and search |
| `learnLesson` | Exactly one of `id` or `slug`. A null revision means current. A pinned superseded revision still opens and names the current one |
| `learnPaths`, `learnPath` | At most 20 paths. Every step can be opened. Order is advice, not a gate |
| `learnResume` | The position saved last across paths, or null. Equal times fall back to the path order, then the path ID |

Use one learn root field per document, as BE3 and BE4 do, and return `Cache-Control: no-store`. Content fields do not depend on the member. Personal state sits under `viewer`, `done`, `doneSteps`, `started` and `position`, so content could be cached later without mixing accounts.

## Writes and idempotency

The three mutations carry `operationId`, a UUID made once per intent, and `expectedRevision`, the last revision the client saw. Path writes share one revision per member and path. Marks have one per member and lesson. Zero means the row does not exist yet, and the first accepted path write starts the path.

In one transaction, at read committed:

1. Take the member from the session, normalize omitted fields and validate the shape.
2. Insert the progress or mark row at revision 0 if it is missing, then lock it. Compare the receipt for (member, operation). The same digest returns the original `appliedRevision` with the current state. Another digest is `ID_REUSED`.
3. Find the step in the current path revision, then call `learn_lock_lesson`. It returns the current lesson revision and holds it until the transaction ends.
4. Check the claim against that revision, as below, and then variant and move.
5. Compare `expectedRevision`. A mismatch is `STALE_REVISION`. Any refusal in steps 3 to 5 rolls back, including the row from step 2.
6. Write, add one to the revision, store the receipt and commit. A receipt key taken by a concurrent write on another path rolls back and is read again as `ID_REUSED`.

| Write | Current revision equals the one sent | A newer one is current | None is current |
| --- | --- | --- | --- |
| Save a position | Accepted | `LESSON_CHANGED` | `LESSON_WITHDRAWN` |
| Mark a step done, set a mark | Accepted, no revision is sent | Accepted | `LESSON_WITHDRAWN` |
| Undo a step, clear a mark | Accepted | Accepted | Accepted |

**A path follows the current revision.** That holds for save, resume and the return from the Timer. When revision 2 is withdrawn, revision 1 may still open from a post that pinned it, but no path write can target it.

**Who wins a race with a withdrawal.** The lesson row lock decides. A write that locked it first commits, and the withdrawal waits. A write that arrives later waits for the withdrawal and is refused. Publication follows the same order. Members lock progress, then lesson. The publisher locks the revision and the lesson, never progress, so the two cannot deadlock.

**A step that leaves the path.** Its done row stays stored. It is not counted, resumed or offered as next. A replay of an old write still answers with its receipt. A new write to it is `NOT_FOUND`. If a later path revision brings the same step back, the old fact counts again.

- **Retry.** After a timeout or `UNAVAILABLE`, send the same input and ID. After `STALE_REVISION`, read again. Resend a done step or mark under a new ID if the member still wants it. Drop an old position, so a second device never rewinds the first.
- **Receipts can be purged.** Every accepted command advances the revision, so an old command without a receipt fails as stale instead of applying twice. Thirty days is the proposed window.
- **When to save a position.** On leaving the lesson, on pause and when the page hides, only inside a path. Not on each move. Opening a lesson from Algorithms has no path to send, so a lookup never touches enrollment, progress or attempts.
- **Independent facts.** Position, done and mark never imply each other. Sune done in CFOP stays open in the beginner path. No drill, play or view sets any of them.
- **Offline.** learn-v1 has no offline progress queue. A failed write stays in memory for retry and says so.

## Authorization

| Subject | Rule |
| --- | --- |
| Member | Every field needs the BE2 session. No field, argument or input accepts a member. Mutations keep the existing origin and CSRF checks |
| Published lesson | Any signed-in member. Access does not depend on a path, a post, WCA or progress |
| Unknown or never published | The same `NOT_FOUND`, by ID, slug or revision. It never says that a draft exists |
| Withdrawn | An explicit state, because the revision was public. It returns no title, notation, diagram or reason |
| Progress, marks, receipts | Owner only. No query reads another member's, and no count is public. The same operation ID under two members is two operations |
| Publishing and withdrawing | An internal command with its own review. Members gain no editorial rights and no GraphQL field reaches it |
| Post that led to the lesson | Learn never receives a post ID. The client asks `post` separately, so Learn cannot confirm that a private post exists |

## Errors

Codes follow the [shared envelope](../../../architecture/backend.md#error-envelope). `extensions.reason` carries the detail.

| Code | Reason | Client |
| --- | --- | --- |
| `UNAUTHENTICATED` | | One coordinated renewal, then the same member only |
| `NOT_FOUND` | | Neutral unavailable screen |
| `BAD_USER_INPUT` | `INVALID_ID`, `INVALID_REFERENCE`, `INVALID_REVISION`, `INVALID_PAGE`, `INVALID_CURSOR`, `INVALID_SEARCH`, `INVALID_POSITION` | Fix the request. Restart the list on a bad cursor |
| `CONFLICT` | `STALE_REVISION` with `currentRevision`, `ID_REUSED`, `LESSON_CHANGED`, `LESSON_WITHDRAWN` | Read again, then decide |
| `RATE_LIMITED` | | Wait for `retryAfterSeconds` |
| `UNAVAILABLE` | | Temporary. Repeat the same operation with backoff |

A stale write carries the number at `errors[0].extensions.currentRevision`, next to `code` and `reason`. `staleRevision` in the [fixtures](fixtures.json) is the exact body. The live error presenter emits code and reason but not this field, so BE5-LEARN-B adds it there.

`UNAVAILABLE` has two meanings in the live API. For a learn field and in be3-training-2 it is temporary. In be4-posts-1 it also means a missing or revoked post. The two are told apart by `requestId`: the server adds one to an outage and never to a revoked post. `answers` in the fixtures lists twelve HTTP responses with their reading, and `readAnswer` implements it:

| Reading | When |
| --- | --- |
| Lost session | HTTP 401, or any `UNAUTHENTICATED` |
| Gone | HTTP 200 with exactly one error at this field: `UNAVAILABLE` without `requestId` for `post`, `NOT_FOUND` for a lesson or path |
| Failed | Everything else, including HTTP 503, a timeout, `RETRY_LATER`, a null without an error and an answer for another ID |

This depends on current presenter behavior. A distinct code for a revoked post would be sturdier, but that is a change to posts-v1 and is not assumed here.

## Practice and return

Practice is optional and starts from a button. The [brief](../../../design/atlas/inventory.md#l14) shows the pattern, the setup and any adjustment, and hides the algorithm. Learn then hands the Timer one in-memory object. No request, address, log or storage carries it.

| Intent | Keys |
| --- | --- |
| `DRILL` | `intentId`, `authorizedAt`, `lessonId`, `revision`, `variantKey`, `event`, `setup`, `adjustment`, `orientation`, `goal`, `diagram`, `startFacelets`, `assisted`, `repetitions` (5, 10, 20 or null for free) and `returnTo` |
| `REGULAR` | `event` only. The Timer generates a new scramble |

### One repetition

1. Hold a solved cube in `orientation` and apply `setup`. It now matches `diagram`.
2. If there is an `adjustment`, apply it once. The cube now matches `startFacelets`. Neither part is timed.
3. The timed part is the algorithm, from `startFacelets` to `goal`.

Every repetition starts again at step 1. After `LAST_LAYER_ORIENTED` the cube is not solved, so the Timer asks for a solved cube first. The left-hand Sune is the case that needs this: without its `U` the top does not orient, and applying it twice fails too. `handoffs` in the fixtures has both hands.

A stored repetition has its own presentation ID, the time, `lessonId`, `revision`, `variantKey`, `event`, `setup`, `adjustment`, `orientation`, `goal`, `assisted`, the intent and the member. It never has a post ID. Two equal times are two repetitions. `assisted` becomes true once the solution is revealed on the brief.

### When a drill is authorized

The authorization point is a fresh `learnLesson` at the tap on Start, never the lesson already on screen. The device must be online and unlocked, with the same member and generation, both before the request and after the answer. The training gate can turn local-only and keep its generation, so the generation alone does not prove that the device is still online.

| Outcome | When |
| --- | --- |
| Started | The lesson is open at the revision and variant shown on the brief |
| Changed | Another revision is current. Show the new brief first |
| Withdrawn, gone | As the server says |
| Offline | `LOCAL_ONLY` before the request or by the time the answer arrives, whatever the answer says |
| Try again | The read failed. A saved lesson never authorizes a new drill |
| Locked | The server says the session was lost |
| Learn home | The device is locked or expired, or belongs to another member or generation now |

The Timer accepts an intent once, for the same session, within 60 seconds and while the device is still online. That number is provisional. An intent refused for being offline is not used up and may be delivered again in that time. After the first acceptance the drill is local: a redelivered intent finds it, offline too.

**In progress** means from that acceptance until the member leaves, finishes the repetitions, or the session locks, expires, changes generation or reloads. Until then an accepted drill may finish offline and even after a withdrawal, under the existing offline grant. Losing the connection during a save does not lose the repetition. "Practice again" is a new start. The session is checked again in the local transaction that writes, so a solve that stops after a lock or a switch is not saved. The generation is the one of the existing training gate, which changes on lock, switch and new sign-in.

**Drill history on the device** belongs to the member who made it. The list asks for that member's rows only and is dropped if the session changes while it loads.

### Coming back

`returnTo` stays in memory. It holds the lesson, revision, variant, move and one context. The client asks for the lesson, and separately for the post or path. Access to a lesson says nothing about access to a post.

| Answer | Result |
| --- | --- |
| A lost session in any of the reads, in any order | Closed: locked screen, no lesson, variant or link. One coordinated renewal, then a retry only for the same member and generation |
| Another member or generation, or a device that is locked or past its offline limit, before or after an answer | Closed: Learn home. The answers are dropped |
| Offline before the request, or local-only by the time the answers arrive | Closed: no lesson, variant or link, until access is confirmed. `returnTo` stays, so the same return can run again online |

| Lesson | Screen | Post | Link |
| --- | --- | --- | --- |
| Open, same revision | Same variant and move | Visible | Back to the post |
| Open, new revision | Default variant, move 0, `contentChanged` | Gone | Removed, with one neutral notice |
| Withdrawn | L21 with other cases of the category | Failed | Hidden, with no claim that it was revoked |
| Gone | Unavailable | | |
| Failed | Try again | | |

| Context | Revision asked | Destination |
| --- | --- | --- |
| `CATALOG` | Current | Algorithms |
| `PATH` | Current | The same path and step. The path alone when the step left it. The list of paths when the path is gone |
| `POST` | The one the post pinned | The post when visible, otherwise Algorithms |

The result names the variant, move and destination, so the caller reads nothing back from `returnTo`. A revoked post never closes the lesson, and a visible post never opens a withdrawn one. Saved drills stay in every case.

**Limit until training changes.** training-v1 says that drills with lesson references need a later contract revision and must stay out of regular 3×3 data. learn-v1 therefore never writes a drill as an attempt, not even as `REPEAT` with a manual setup. The future training revision needs a drill mode and the repetition fields above. Until it is approved, WEB5 may keep drills only on the device, in the Timer's storage.

## Data and indexes

[tables.sql](tables.sql) and [grants.sql](grants.sql) are proposals, not migrations.

| Table | Purpose | Access path |
| --- | --- | --- |
| `learn_lessons`, `learn_lesson_revisions` | Fixed identity with the current pointer, and immutable content with both languages and a digest | Unique slug. Partial index (event, category order, position, ID) for current cases |
| `learn_paths`, `learn_path_revisions`, `learn_steps`, `learn_path_revision_steps` | Paths and stable steps | Primary keys |
| `learn_path_progress`, `learn_steps_done`, `learn_marks` | Private state, removed with the member | Primary keys start with `member_id`. A member has one row per path, so the resume query needs no index |
| `learn_receipts` | Replays | (member, operation), plus `created_at` for the purge |

### Who enforces what

| Rule | Tables and triggers | Publication command | Member write |
| --- | --- | --- | --- |
| Creating a lesson or path never replaces one. ID, slug, lesson number and path position are unique | Enforced | Also checks | |
| Lesson slug, kind, event, category and number never change. Only `position`, the editorial order, may | Enforced | | |
| A revision is written once and in order. Its only change is one permanent withdrawal | Enforced | Sends it | |
| The pointer is the latest revision, or null once that one is withdrawn | Moved and enforced in the same transaction | Never sends it | Reads it under lock |
| Both languages with title and summary, and both step titles | Enforced | Also checks | |
| Full content shape, notation, states, goal, groups | | Enforced by the gate | |
| `digest` belongs to `content` | Length only | Computes it | |
| A step keeps its path and lesson for life | Enforced | | |
| A path revision is complete at commit and never edited | Enforced | Sends `step_count` | |
| A path takes only lessons that are open | Enforced under the lesson lock | | |
| A position names its step's own lesson and an existing revision | Enforced | | |
| The claim is current, variant and move exist, CAS, receipts | Unique receipt key | | Enforced in the transaction |
| Members never write the catalog. The publisher never reads member data | `grants.sql` | | |

The API role cannot lock a catalog row by itself, because PostgreSQL asks for update rights even for a shared lock. `learn_lock_lesson` is the one function with definer rights and does only that. The owner of the tables can still drop a trigger, so no service should connect as owner, and the owner should not be a superuser. Today the API uses one database role, so splitting it is part of BE5-LEARN-A.

**What a function reads.** `learn_lock_lesson` names its table with the schema and runs with `search_path = pg_catalog, pg_temp`. The schema is written in at installation from `current_schema()`, which the Go migrator already pins, so it is `public` or the role's own schema and never depends on the caller. The trigger functions and `learn_localized` keep the caller's rights, and their path is `pg_catalog`, that schema, then `pg_temp`. Without this, a temporary table could stand in for a catalog table while a rule was being checked. That holds as long as only the owner can create objects in the schema. No function is executable by `PUBLIC`. The API may execute only the lock, and the publisher only `learn_localized`, which its inserts need. Goose needs `StatementBegin` around the function bodies and the two `DO` blocks.

- `social_posts` keeps `lesson_id` as text and gets no foreign key. BE5 implements the existing `Lessons.Reviewed(id, revision)` port, which already hides an unavailable lesson from a post.
- Search scans the current cases in one query. The Atlas plans about 125 CFOP lessons, so a text index waits for a measurement.
- Growth comes from receipts. As an assumption, 1,000 daily learners saving 20 times keep 600,000 rows in a 30-day window. Row size was not measured.

## From slug to UUID

be4-posts-1 accepts any text as a lesson ID. The slug `333-oll-sune` is used as an ID in three places: the BE4 test fixture `mediadata/fixture.go`, `social_test.go` and the local integration guide. WEB4 drafts already require a UUID and block lessons. The inventory covered `main` at `e7d0f12` and `feat/social-integration` at `133fc9e`. No deployed database was inspected.

1. **One rule for new requests.** Preview, publish, drafts and `learnLesson(id:)` take only the canonical UUID. The slug opens a lesson through `learnLesson(slug:)` and nowhere else. No alias, no double acceptance.
2. **One commit.** The adapter of BE5-LEARN-A replaces the slug in those three places, and disposable databases are reset. Until then posts keep today's fixture.
3. **Legacy posts.** After the switch, a post that still holds the slug stays readable and shows no lesson, through the existing port. It is not rewritten on read.
4. **Before any database that is kept**, run the query below. Zero rows means nothing to do. Otherwise stop and choose a one-time mapping reviewed on its own.
5. **In flight.** A preview made before the switch expires in 10 minutes or fails as `STALE_PREVIEW`. A replayed publication is answered from its receipt.

```sql
SELECT lesson_id, count(*) FROM social_posts
WHERE lesson_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
GROUP BY lesson_id;
```

The player in #55 does not change here. WEB5 maps its `id` to the slug when it adapts it. The slug also stays in the architecture documents as the case name.

## Product text

Proposed, pending review. L21 in the Atlas also gives a reason and promises a notice when the lesson returns. The contract has neither.

| State | Português | English |
| --- | --- | --- |
| Tabs | Trilhas · Algoritmos | Learning paths · Algorithms |
| Withdrawn | Esta aula saiu do ar. Seu progresso continua salvo. | This lesson was taken down. Your progress is still saved. |
| Post gone | A publicação que abriu esta aula não está mais disponível. | The post that opened this lesson is no longer available. |
| Offline return | Conecte para confirmar seu acesso. Seus treinos continuam neste aparelho. | Connect to confirm your access. Your drills are still on this device. |
| Before a repetition with adjustment | Resolva o cubo, faça a preparação e depois o ajuste. O tempo começa no primeiro movimento do algoritmo. | Solve the cube, do the setup, then the adjustment. Timing starts on the first move of the algorithm. |
| Lesson updated | Esta aula foi atualizada. Vamos recomeçar do primeiro movimento. | This lesson was updated. Let's start again from the first move. |
| Stale write | Seu progresso mudou em outro aparelho. Mostramos o mais recente. | Your progress changed on another device. This is the latest. |

## Evidence

"Before" tests load the files rejected at `ee0b9dd`, and "before R2" the ones rejected at `22505eb`, both with `git show`, and assert the defect. "After" tests run this directory.

| Retest finding | Before R2 | Rule now | After |
| --- | --- | --- | --- |
| LEARN-R2 · local-only while answers travel | A drill starts, a private post link comes back | [When a drill is authorized](#when-a-drill-is-authorized), [Coming back](#coming-back) | Start and return with deferred answers, for catalog, post and path, with each read late in turn and with a failed read. Closed result, and the same return works once online |
| LEARN-R2 · first acceptance | The Timer accepts an intent while local-only | The same | Refused with nothing stored, accepted once back online, then finished, saved, listed and redelivered offline |
| LEARN-R4 · duplicate path | Another slug and title replace revision 1 | [Publication gate](#publication-gate) | Same ID, slug or position refused in the model and in SQL, also from two connections. Path, progress and replay stay identical |
| LEARN-R4 · elevated function | The path is `"$user", public`, and a temporary table changes the locked revision and lets the publisher clear a pointer | [Who enforces what](#who-enforces-what) | Settings, body, owner and callers read from `pg_proc`. The same temporary tables have no effect. Installation in another schema |
| LEARN-R4 · permissions | Only chosen statements were tried | `grants.sql` | Every table, column, function, schema and membership privilege of API, publisher and an outside role compared with an exact list |
| SQL harness · CRLF | Two tests fail with a client that ends lines with CRLF | `psql.mjs` | Output normalized once, for that pair only. A lone carriage return in data survives |

The findings of the first review:

| Finding | Before | Rule now | After |
| --- | --- | --- | --- |
| LEARN-R1 adjusted drill | The left-hand intent has no `U` and starts elsewhere | [One repetition](#one-repetition) | Both hands compared with the production cube model in `packages/ui`, which shares no code with this one. Adjustment forgotten and applied twice. Redelivery and equal times |
| LEARN-R2 session and authorization | `LOCKED` with a post link, a lost session read as an open lesson, a drill from a withdrawn lesson | [When a drill is authorized](#when-a-drill-is-authorized), [Coming back](#coming-back) | Lost session in each read and both orders, switch during each step, withdrawal while starting, lock, expiry and switch before a delayed save, twelve recorded HTTP answers |
| LEARN-R3 publication gate | A missing label, blank text, unknown diagram and untitled section are published | [Publication gate](#publication-gate) | Every key of a case and a guide removed, blanked, nulled or extended. Fixtures and paths through the same gate. Every field executed on the composed schema |
| LEARN-R4 storage | Each statement of the review succeeds on PostgreSQL. A path shows an unpublished lesson | [Who enforces what](#who-enforces-what) | The same statements are refused. Withdrawal, publication and all three member writes from two connections, in both orders. Roles, removed steps, cascade |
| LEARN-R5 writes | Omitted and null differ. A path accepts an old pin | [Omitted and null](#omitted-and-null), [Writes](#writes-and-idempotency) | One receipt for both spellings, also through GraphQL. Revision 1 open while 2 is withdrawn. Path destination. Stale response body |
| LEARN-R6 UUID | | [From slug to UUID](#from-slug-to-uuid) | The port and `learnLesson(id:)` refuse the slug |
| LEARN-R7 resume and card | | [Reads](#reads) | Equal times, and a search by left-hand notation |

LEARN-01 to LEARN-06 are shown only at the contract level:

| ID | Shown | Left for implementation |
| --- | --- | --- |
| LEARN-01 | A post reference opens equal setup, grip data and moves in both languages | Real post, screens, editorial review |
| LEARN-02 | All 54 facelets at eight boundaries, forward and back, with `U2` as one step | The renderer and its turns |
| LEARN-03 | View, theme and speed have no place in the data. A language change keeps the step | Orbit, reset and themes on screen |
| LEARN-04 | Notation, every step diagram and practice come from the JSON alone | WebGL failure, reduced motion, screen readers |
| LEARN-05 | Repeated drills create no training operation. Regular timing carries nothing from the lesson | Drill storage and the real Timer |
| LEARN-06 | Withdrawal and revocation while offline, each checked on return, with drills kept | Real authorization, cache and local storage |

### Run it

Node 24 and pnpm 9.11.0, from the repository root. `contract.test.mjs` and `regressions.test.mjs` need nothing installed. The "before" tests skip in a clone without `ee0b9dd` or `22505eb`, `graphql.test.mjs` without the install, and `tables.test.mjs` without `LEARN_PSQL`. Each says why.

```sh
pnpm install --frozen-lockfile
docker run -d --name learn-v1-pg --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD=synthetic postgres:17-alpine
export LEARN_PSQL="docker exec -i learn-v1-pg psql -U postgres"
node --test docs/harness/proposals/learn-v1/*.test.mjs
docker rm -f learn-v1-pg
```

The container publishes no port. A native client works the same way, with `LEARN_PSQL="psql -h 127.0.0.1 -p <port> -U postgres"`, or a JSON array of arguments when its path has spaces. The test creates its own databases and roles, drops them and checks that none is left. It needs a superuser of a disposable server, never a shared one.

R2 ran on Linux with Node 24.24.0 and PostgreSQL 17.12: 74 tests, no skips. `tables.test.mjs` also passed whole behind a wrapper that turned every line of psql into CRLF. That is a simulation and does not replace a run with native psql on Windows. As a check of the tests, 25 of the rules and settings changed in R2 were broken one at a time in copies of these files, and a test failed for each. R1 did the same with 34 others.

### BE5-LEARN-A composition retest

LEARN-A-2 was retested from `ad94e4b47d1990d6835bf1b5bc24c901811eeaed` after the independent review at `8a96b65886e261406a8174be4c004b6ebbbc0058` found duplicate catalog definitions. The GraphQL tests compare the two catalog queries and all their proposal types with the live catalog SDL before adding the remaining proposal definitions. The schema is built from the live catalog and includes the pending path, resume and write operations. [Live catalog SDL](../../../../services/api/schema/learn.graphql)

The SQL tests apply the live migration Up sections and add the proposal tables and functions for paths, progress, marks and receipts. The live catalog migration is checked against the approved catalog DDL after removing Goose markers. The additional hardening only targets the pending functions, so the catalog's installed function settings and privileges are exercised. The tests retain the approved combined grants and the exact role assertions. The historical controls use the pre-catalog migrations and their original rejected DDL. [Catalog migration](../../../../services/api/migrations/00006_learn_catalog.sql)

Windows amd64, Node 24.13.0, pnpm 9.11.0, GraphQL 16.11.0 and native psql and PostgreSQL 17.12. `LEARN_PSQL` pointed to a fresh loopback cluster on port 55492 with relaxed durability. The existing locked GraphQL install was resolved through `NODE_PATH`. The first command could not load the psql DLLs. Adding the local PostgreSQL binaries directory to that command's `PATH` resolved it.

| Check | Observed |
| --- | --- |
| `node --test docs/harness/proposals/learn-v1/*.test.mjs` | 74 passed, with zero skips. This includes the 4 GraphQL tests, 21 PostgreSQL and harness tests and 49 reference and regression tests. |
| In-memory drift probes | Making a live SDL revision nullable and relaxing the catalog's SQL case-number check each caused the corresponding composition assertion to fail. |
| `pnpm check:specs` and `pnpm test:harness` | Both exited 0. The checker read 121 files and 43 case IDs. Four harness tests passed. |

### BE5-LEARN-B composition

The suite now compares the two live Learn SDL files with their respective approved definitions and validates and executes against the complete live schema. It compares the Up sections of migrations 00006 and 00007 with the approved DDL after removing Goose annotations. Migration 00007 applies the proposal's shared function rules only to the five functions it installs. The SQL tests apply the live migrations once, then the unchanged proposal grants. The historical controls retain the pre-catalog base and rejected DDL.

For a native Windows run, point `LEARN_PSQL` to an installed PostgreSQL client and a fresh disposable PostgreSQL 17 server on an assigned loopback port. Put the corresponding PostgreSQL binaries directory first on `PATH` if the client needs its DLLs. Use the installed GraphQL 16.11.0 dependency or point `NODE_PATH` to its existing `node_modules` directory. Check that all 74 tests execute, including the historical controls, with zero skips.

On Windows with Node 24.13.0, GraphQL 16.11.0 and native psql and PostgreSQL 17.12, the B composition ran 74 tests with zero failures and zero skips. The earlier A-only composer returned 53 passes and 21 duplicate-definition failures against the same B implementation. In-memory drift probes changed one field or constraint at a time in each live SDL and migration. All four probes failed their corresponding approved-definition comparison.

### Limits

- The model and the SQL are separate readings of the same rules. No Go service, gqlgen binding, browser, IndexedDB or real Timer ran.
- Losing the connection is simulated by changing the mode of the session object. No browser went offline.
- An answer already on screen when the connection drops is not covered here. WEB5 follows the rule of the page it belongs to.
- PostgreSQL, its locks and its privileges are real, on a disposable server. The SQL tests write the transaction in PL/pgSQL or by hand. BE5 has to repeat the races in Go, at its real isolation level and with session revocation.
- `DrillBook` stands for a local transaction. The real one is IndexedDB, across tabs.
- The lesson texts are synthetic and no cuber reviewed them.

### Rollback

Nothing is deployed. Revert the R2 commit to return to the blocked `22505eb`. No migration, data or application state depends on it, and the test databases are disposable.

## Implementation split

The boundary is the SDL plus [fixtures.json](fixtures.json). Backend never renders, times or knows about intents. Web never computes availability, resolves revisions or writes progress on its own initiative.

| Slice | Owner | Delivers | Starts after |
| --- | --- | --- | --- |
| BE5-LEARN-A | Backend | Migration and grants, publication command with the gate, `learnAlgorithms`, `learnLesson`, and the `Lessons` adapter for posts with the [UUID switch](#from-slug-to-uuid) | Contract approved |
| BE5-LEARN-B | Backend | Paths, progress, marks, receipts, `currentRevision` in the error presenter, limits and the purge. PostgreSQL tests with concurrent writes | A |
| WEB5-LEARN-A | Web | Both tabs, case screen and the player on generated types | BE5-LEARN-A, the review of #55 |
| WEB5-LEARN-B | Web | Path screens, resume and explicit progress writes | BE5-LEARN-B |
| WEB5-LEARN-C | Web | Timer handoff, return rules and opening from a post. Lifts the lesson blocker that WEB4 drafts apply | WEB5-LEARN-A, WEB4-INT. Drill sync also needs the training revision |

WCA stays a separate BE5 and WEB5 slice.

## Open decisions

| Decision | Proposed default |
| --- | --- |
| Who reviews and publishes lessons, and under which license | No publication until named |
| Offline lessons, L05 and L23. The architecture allows a saved revision in airplane mode, #55 keeps the return closed | Closed until confirmed. Needs a product rule before any download |
| Show "withdrawn" instead of the single neutral answer of #55 | Show it for lessons, which are public. Keep posts neutral |
| Withdrawn step in a path | Skipped by "next" and by completion. Still counted in the total |
| Keep position and done per path, without credit across paths | Yes |
| Done after a correction of the lesson | Stays done. The lesson opens at the new revision |
| Handoff limit of 60 seconds | Provisional, until measured on phones |
| Favorites, review intervals and recognition training | Later revision, after D44 |
| Two-look sets, F2L and moves with slices, wide turns or rotations | Later revision. Sune needs none |
| Beginner path contents. The fixture uses Sune for the yellow face as an example | Editorial choice |

**Waiting for the review of #55.** Its types use the slug as `id`. The lesson ID becomes the UUID and the slug a separate field. Its single `gone` splits into withdrawn and not found. `originPostId` leaves the lesson request. `exact-solved` becomes one of two goals, and the player must start at `startFacelets` and show the `adjustment` before move 1. The review may also change the player, the texts, the grip wording and the offline rule. If it does, this proposal has to be checked again before approval.

**Found while preparing this.** The left-hand Sune in [Atlas L11](../../../design/atlas/inventory.md#l11), `U` then `L' U2 L U L' U L`, orients the last layer from this setup but does not solve the cube. Without the first `U` it does not even orient it. A contract with only `exact-solved` would have to reject it or teach it wrongly, hence `goal` and `adjustment`.
