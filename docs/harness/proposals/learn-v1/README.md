# learn-v1 · Learning contract proposal

**Proposal for coordinator review · 23 December 2026** · Task BE5-LEARN-CONTRACT · Base `e7d0f12` · [SDL](schema.graphql) · [Fixtures](fixtures.json) · [Tables](tables.sql) · [Reference model](reference.mjs) · [Tests](contract.test.mjs)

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
2. **Three identifiers.** The UUID is the only reference stored in posts, drafts, progress and drills. The slug, such as `333-oll-sune`, is for people and addresses, the same in every language and fixed after publication. The revision is a positive integer.
3. **Revisions never change.** Any correction, including a translation, is a new revision with both languages. Withdrawal is the only later event and it is permanent for that revision.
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

[schema.graphql](schema.graphql) is the authority. A test checks every response of the reference model against it, including keys, enums and nulls. The rules that types cannot express:

| Field | Rule |
| --- | --- |
| `LearnLesson.currentRevision` | The revision new visits get. Differs from `revision` when a post pinned an older one. Null only when the current one was withdrawn |
| `case`, `sections` | `CASE` fills `case` and leaves `sections` empty. `GUIDE` does the opposite |
| `setup` | From a solved cube in `orientation` to the start pattern. Reviewed on its own, never derived by inverting an algorithm |
| `orientation` | learn-v1 accepts U up and F front, shown as yellow and orange. Moves are relative to that grip |
| `diagram.facelets` | 54 letters in the order of the [reviewed fixture](../../../architecture/fixtures/sune-facelets.json). Must equal the state after `setup`. `LAST_LAYER` means only the U color matters |
| `variants` | At least one. The first is the default and the one a post opens. `key` is stable within the lesson |
| `adjustment` | Moves done once before the algorithm. Not counted as a step. Null when none |
| `algorithm` | Flat outer turns `U R F D L B` with `'` or `2`, single spaces, at most 40 moves. `U2` is one step. No groups, slices, rotations, wide turns or HTML |
| `goal` | `EXACT_SOLVED` or `LAST_LAYER_ORIENTED`. Checked from setup, adjustment and algorithm before publication |
| `groups` | Inclusive ranges that cover every move once, in order, with one text per language |
| `LearnLessonViewer` | `mark` null and `revision` 0 until the member sets one. A cleared mark keeps its revision |
| `LearnPath.viewer` | Null until the first accepted write to that path |
| `LearnPosition` | Already resolved for reopening. A changed lesson returns the new revision, the default variant and move 0 with `contentChanged`. A withdrawn one returns null revision and variant |
| `LearnPathStep.id` | A step keeps its lesson for life. Another lesson in the same place is another step, so "done" never changes meaning |

A step title belongs to the path, because "Yellow face" and "OLL: Sune" may open the same lesson. The language is an argument and is echoed in `locale`. A revision without both languages cannot be published, so there is no fallback language.

## Reads

| Query | Behavior |
| --- | --- |
| `learnAlgorithms` | Needs no path. Category, case order, then ID. 20 by default, 50 at most. `search` up to 80 characters matches title, case number and notation, ignoring case, accents, spaces and typographic primes. The cursor is authenticated and bound to member, language, category and search |
| `learnLesson` | Exactly one of `id` or `slug`. A null revision means current. A pinned superseded revision still opens and names the current one |
| `learnPaths`, `learnPath` | At most 20 paths. Every step can be opened. Order is advice, not a gate |
| `learnResume` | The position saved last across paths, or null |

Use one learn root field per document, as BE3 and BE4 do, and return `Cache-Control: no-store`. Content fields do not depend on the member. Personal state sits under `viewer`, `done`, `doneSteps`, `started` and `position`, so content could be cached later without mixing accounts.

## Writes and idempotency

The three mutations carry `operationId`, a UUID made once per intent, and `expectedRevision`, the last revision the client saw. Path writes share one revision per member and path. Marks have one per member and lesson. Zero means the row does not exist yet, and the first accepted path write starts the path.

In one transaction, at read committed:

1. Take the member from the session and validate the shape.
2. Insert the progress row at revision 0 if it is missing, then lock it. Compare the receipt for (member, operation). The same digest returns the original `appliedRevision` with the current state. Another digest is `ID_REUSED`.
3. Check that the path, step, lesson revision, variant and move exist, and that a new claim does not target a withdrawn lesson.
4. Compare `expectedRevision`. A mismatch returns `currentRevision`. Any refusal in steps 3 and 4 rolls back, including the row from step 2.
5. Write, add one to the revision, store the receipt and commit. A receipt key taken by a concurrent write on another path rolls back and is read again as `ID_REUSED`.

- **Retry.** After a timeout or `UNAVAILABLE`, send the same input and ID. After `STALE_REVISION`, read again. Resend a done step or mark under a new ID if the member still wants it. Drop an old position, so a second device never rewinds the first.
- **Receipts can be purged.** Every accepted command advances the revision, so an old command without a receipt fails as stale instead of applying twice. Thirty days is the proposed window.
- **When to save a position.** On leaving the lesson, on pause and when the page hides, only inside a path. Not on each move. Opening a lesson from Algorithms has no path to send.
- **Independent facts.** Position, done and mark never imply each other. Sune done in CFOP stays open in the beginner path. No drill, play or view sets any of them.
- **Withdrawn lessons.** Existing progress stays readable. New positions, done steps and marks are refused. Undoing one is allowed.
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
| `CONFLICT` | `STALE_REVISION` with `currentRevision`, `ID_REUSED`, `LESSON_WITHDRAWN` | Read again, then decide |
| `RATE_LIMITED` | | Wait for `retryAfterSeconds` |
| `UNAVAILABLE` | | Temporary. Repeat the same operation with backoff |

`UNAVAILABLE` is temporary here, as in be3-training-2. In be4-posts-1 the same code means a missing or revoked post. The return rule below reads each service by its own contract.

## Practice and return

Practice is optional and starts from a button. The [brief](../../../design/atlas/inventory.md#l14) shows setup and pattern and hides the solution. Learn then hands the Timer one in-memory object. No request, address, log or storage carries it.

| Intent | Keys |
| --- | --- |
| `DRILL` | `intentId`, `lessonId`, `revision`, `variantKey`, `event`, `setup`, `orientation`, `diagram`, `assisted`, `repetitions` (5, 10, 20 or null for free) and `returnTo` |
| `REGULAR` | `event` only. The Timer generates a new scramble |

`assisted` becomes true once the solution is revealed on the brief. Delivering the same `intentId` twice opens one drill session. Each repetition gets a new presentation ID and keeps the same setup. Two equal times are two repetitions.

`returnTo` holds the lesson, revision, variant, move and one context. An independent lesson has `CATALOG` or `PATH` and involves no post. A lesson opened from a post has `POST` with its ID. On return the client checks the member and session generation before and after every answer, then asks for the lesson and the post separately:

| Lesson answer | Screen | Post answer | Link |
| --- | --- | --- | --- |
| Available | Same variant and move | Visible | Back to the post |
| Withdrawn | L21 with other cases of the category | Revoked, deleted or missing | Removed, with one neutral notice |
| `NOT_FOUND` | Unavailable | Failed for another reason | Hidden, with no claim that it was revoked |
| Offline | Closed until access is confirmed | | |
| Failed | Try again | | |
| Another account or session | Learn home, no content or link | | |

A revoked post never closes the lesson, and an available post never opens a withdrawn one. Drills already on the device stay in every case. A drill in progress may finish offline. A new one from a withdrawn lesson cannot start.

**Limit until training changes.** training-v1 says that drills with lesson references need a later contract revision and must stay out of regular 3×3 data. learn-v1 therefore never writes a drill as an attempt, not even as `REPEAT` with a manual setup. The future training revision needs a drill mode and `lessonId`, `revision`, `variantKey` and `assisted` on the session or attempt. It should hold no post ID. Until it is approved, WEB5 may keep drills only on the device, in the Timer's storage.

## Data and indexes

[tables.sql](tables.sql) is a proposal, not a migration. It was applied to a disposable PostgreSQL 17.12 after the five existing migrations, loaded with these fixtures. In a manual probe of the steps above, eight simultaneous copies of one first write gave one commit and seven replays. Eight devices at the same revision gave one commit and seven stale answers.

| Table | Purpose | Access path |
| --- | --- | --- |
| `learn_lessons`, `learn_lesson_revisions` | Identity with the current pointer, and immutable content with both languages and a digest. A trigger allows only the first withdrawal | Unique slug. Partial index (event, category order, position, ID) for current cases |
| `learn_paths`, `learn_path_revisions`, `learn_steps`, `learn_path_revision_steps` | Paths and stable steps | Primary keys |
| `learn_path_progress`, `learn_steps_done`, `learn_marks` | Private state, removed with the member | Primary keys start with `member_id`. A member has one row per path, so the resume query needs no index |
| `learn_receipts` | Replays | (member, operation), plus `created_at` for the purge |

- `social_posts` keeps `lesson_id` as text and gets no foreign key. BE5 implements the existing `Lessons.Reviewed(id, revision)` port, which already hides an unavailable lesson from a post.
- Search scans the current cases in one query. The Atlas plans about 125 CFOP lessons, so a text index waits for a measurement.
- Growth comes from receipts. As an assumption, 1,000 daily learners saving 20 times keep 600,000 rows in a 30-day window. Row size was not measured.

## Product text

Proposed, pending review. L21 in the Atlas also gives a reason and promises a notice when the lesson returns. The contract has neither.

| State | Português | English |
| --- | --- | --- |
| Tabs | Trilhas · Algoritmos | Learning paths · Algorithms |
| Withdrawn | Esta aula saiu do ar. Seu progresso continua salvo. | This lesson was taken down. Your progress is still saved. |
| Post gone | A publicação que abriu esta aula não está mais disponível. | The post that opened this lesson is no longer available. |
| Offline return | Conecte para confirmar seu acesso. Seus treinos continuam neste aparelho. | Connect to confirm your access. Your drills are still on this device. |
| Lesson updated | Esta aula foi atualizada. Vamos recomeçar do primeiro movimento. | This lesson was updated. Let's start again from the first move. |
| Stale write | Seu progresso mudou em outro aparelho. Mostramos o mais recente. | Your progress changed on another device. This is the latest. |

## What the tests show

They run the reference model in memory. They prove that the rules fit together, not that a server, database client or screen follows them.

| ID | Shown at the contract level | Left for implementation |
| --- | --- | --- |
| LEARN-01 | A post reference opens equal setup, grip data and moves in both languages | Real post, screens, editorial review |
| LEARN-02 | All 54 facelets at eight boundaries, forward and back, with `U2` as one step | The renderer and its turns |
| LEARN-03 | View, theme and speed have no place in the data. A language change keeps the step | Orbit, reset and themes on screen |
| LEARN-04 | Notation, every step diagram and practice come from the JSON alone | WebGL failure, reduced motion, screen readers |
| LEARN-05 | Repeated drills create no training operation. Regular timing carries nothing from the lesson | Drill storage and the real Timer |
| LEARN-06 | Withdrawal and revocation while offline, each checked on return, with drills kept | Real authorization, cache and local storage |

Other tests cover lookup without effects, pause and resume, account switches during a request, lost replies, reused IDs, two devices, purged receipts, corrected and withdrawn revisions, bound cursors and the publication gate.

```sh
node --test docs/harness/proposals/learn-v1/contract.test.mjs
```

## Implementation split

The boundary is the SDL plus [fixtures.json](fixtures.json). Backend never renders, times or knows about intents. Web never computes availability, resolves revisions or writes progress on its own initiative.

| Slice | Owner | Delivers | Starts after |
| --- | --- | --- | --- |
| BE5-LEARN-A | Backend | Migration, publication command with the gate, `learnAlgorithms`, `learnLesson`, and the `Lessons` adapter for posts. Replaces the slug accepted by the BE4 test fixture with the UUID | Contract approved |
| BE5-LEARN-B | Backend | Paths, progress, marks, receipts, limits and the purge. PostgreSQL tests with concurrent writes | A |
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
| Favorites, review intervals and recognition training | Later revision, after D44 |
| Two-look sets, F2L and moves with slices, wide turns or rotations | Later revision. Sune needs none |
| Beginner path contents. The fixture uses Sune for the yellow face as an example | Editorial choice |

**Waiting for the review of #55.** Its types use the slug as `id`. The lesson ID becomes the UUID and the slug a separate field. Its single `gone` splits into withdrawn and not found. `originPostId` leaves the lesson request. `exact-solved` becomes one of two goals, and the player must show an `adjustment` before move 1. The review may also change the player, the texts, the grip wording and the offline rule. If it does, this proposal has to be checked again before approval.

**Found while preparing this.** The left-hand Sune in [Atlas L11](../../../design/atlas/inventory.md#l11), `U` then `L' U2 L U L' U L`, orients the last layer from this setup but does not solve the cube. Without the first `U` it does not even orient it. A contract with only `exact-solved` would have to reject it or teach it wrongly, hence `goal` and `adjustment`.
