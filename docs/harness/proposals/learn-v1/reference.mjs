// Executable reading of the learn-v1 proposal. It is not production code: the
// storage is a few Maps, the member is a plain argument and nothing is served.
// The tests use it to show that the written rules fit together. Three parts
// have different owners: LearnService is BE5, startDrill and returnFromTimer
// are WEB5, and DrillBook is the Timer.
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

export const FACES = "URFDLB";
const MOVE = /^[URFDLB][2']?$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const LOCALES = ["PT_BR", "EN"];
const CATEGORIES = ["BEGINNER", "CROSS", "F2L", "OLL", "PLL"];
const GOALS = ["EXACT_SOLVED", "LAST_LAYER_ORIENTED"];
const FACE_COLORS = {
  U: "YELLOW", R: "BLUE", F: "ORANGE", D: "WHITE", L: "GREEN", B: "RED",
};

// --- Cube state -----------------------------------------------------------

const PLACE = {
  U: (x, y) => [x, 1, -y],
  R: (x, y) => [1, y, -x],
  F: (x, y) => [x, y, 1],
  D: (x, y) => [x, -1, y],
  L: (x, y) => [-1, y, x],
  B: (x, y) => [-x, y, -1],
};
const LAYER = { R: [0, 1], L: [0, -1], U: [1, 1], D: [1, -1], F: [2, 1], B: [2, -1] };
// A quarter turn, clockwise when looking at R, U or F.
const QUARTER = [
  ([x, y, z]) => [x, z, -y],
  ([x, y, z]) => [-z, y, x],
  ([x, y, z]) => [y, -x, z],
];

/** Flat outer turns only, at most 40. Nothing is expanded or evaluated. */
export function parseMoves(notation) {
  if (typeof notation !== "string" || notation.length > 200) throw new Error("NOTATION");
  const moves = notation.split(" ");
  if (moves.length > 40 || !moves.every((move) => MOVE.test(move)))
    throw new Error("NOTATION");
  return moves;
}

/** 54 letters in URFDLB order after the moves, starting from a solved cube. */
export function facelets(moves) {
  const stickers = [...FACES].flatMap((color) =>
    Array.from({ length: 9 }, (_, i) => ({
      color,
      point: PLACE[color]((i % 3) - 1, 1 - Math.floor(i / 3)),
      normal: PLACE[color](0, 0),
    })),
  );
  const key = ({ point, normal }) => `${point}/${normal}`;
  const slots = stickers.map(key);
  for (const move of moves) {
    const [axis, side] = LAYER[move[0]];
    const turns = move[1] === "2" ? 2 : move[1] === "'" ? 3 : 1;
    for (const sticker of stickers) {
      if (sticker.point[axis] !== side) continue;
      for (let i = 0; i < (side === 1 ? turns : 4 - turns); i++) {
        sticker.point = QUARTER[axis](sticker.point);
        sticker.normal = QUARTER[axis](sticker.normal);
      }
    }
  }
  const at = new Map(stickers.map((sticker) => [key(sticker), sticker.color]));
  return slots.map((slot) => at.get(slot)).join("");
}

// The top face and the top row of each side belong to the last layer.
const lowerLayersIntact = (state) =>
  [...FACES].every((face, f) =>
    face === "U" || [...state.slice(f * 9, f * 9 + 9)].every(
      (color, i) => color === face || (face !== "D" && i < 3),
    ),
  );

export function reaches(goal, state) {
  if (goal === "EXACT_SOLVED") return state === facelets([]);
  return state.startsWith("UUUUUUUUU") && lowerLayersIntact(state);
}

const start = (lessonCase, variant) => [
  ...parseMoves(lessonCase.setup),
  ...(variant.adjustment === null ? [] : parseMoves(variant.adjustment)),
];

/** Every state of a variant: index k is the cube after k counted moves. */
export function boundaries(lessonCase, variant) {
  const before = start(lessonCase, variant);
  const moves = parseMoves(variant.algorithm);
  return Array.from({ length: moves.length + 1 }, (_, k) =>
    facelets([...before, ...moves.slice(0, k)]),
  );
}

// --- Publication gate -----------------------------------------------------
// The only way into the catalog, for fixtures and for real content alike.

const plain = (max) => (value) =>
  typeof value === "string" && value.trim() !== "" && value.length <= max && !/\p{Cc}/u.test(value);
const orNull = (check) => (value) => value === null || check(value);
const oneOf = (...values) => (value) => values.includes(value);
const count = (value) => Number.isInteger(value) && value > 0;
const notation = (value) => { try { return parseMoves(value).length > 0; } catch { return false; } };
const TITLE = plain(120);
const BODY = plain(2000);

/** Exact keys, exact lengths, a check per leaf. A missing key is never null. */
function shape(spec, value, at = "content") {
  const fail = () => { throw new Error(`SHAPE ${at}`); };
  if (typeof spec === "function") return spec(value) || fail();
  if (Array.isArray(spec)) {
    if (!Array.isArray(value) || value.length !== spec.length) fail();
    return spec.forEach((item, i) => shape(item, value[i], `${at}.${i}`));
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) fail();
  for (const key of new Set([...Object.keys(spec), ...Object.keys(value)])) {
    if (!(key in spec) || !(key in value)) throw new Error(`SHAPE ${at}.${key}`);
    shape(spec[key], value[key], `${at}.${key}`);
  }
}
const bilingual = (spec) => Object.fromEntries(LOCALES.map((locale) => [locale, spec]));
const each = (list, item) => (Array.isArray(list) && list.length ? list.map(item) : () => false);

/** Rejects a revision that is unsafe, wrong or unable to fill the SDL. */
export function checkRevision(kind, content) {
  const fail = (reason) => { throw new Error(reason); };
  const credit = { author: TITLE, license: TITLE };
  if (kind === "GUIDE")
    return shape({
      credit,
      sections: each(content.sections, () => ({ algorithm: orNull(notation) })),
      texts: bilingual({ title: TITLE, summary: BODY, sections: each(content.sections, () => ({ title: TITLE, body: BODY })) }),
    }, content);
  if (kind !== "CASE") fail("KIND");
  shape({
    credit,
    setup: notation,
    // learn-v1 supports one grip. Another grip is another contract revision.
    orientation: { up: oneOf("U"), front: oneOf("F"), upColor: oneOf(FACE_COLORS.U), frontColor: oneOf(FACE_COLORS.F) },
    diagram: { kind: oneOf("LAST_LAYER", "FULL_CUBE"), facelets: plain(54) },
    variants: each(content.variants, (variant) => ({
      key: (key) => typeof key === "string" && /^[a-z0-9-]{1,40}$/.test(key),
      adjustment: orNull(notation), algorithm: notation, goal: oneOf(...GOALS),
      startFacelets: plain(54), groups: each(variant?.groups, () => [count, count]),
    })),
    sections: [],
    texts: bilingual({
      title: TITLE, summary: BODY, recognition: BODY, grip: BODY, diagramAlt: BODY, sections: [],
      variants: each(content.variants, (variant) => ({
        label: TITLE, fingerTip: orNull(BODY), groups: each(variant?.groups, () => ({ title: TITLE, body: BODY })),
      })),
    }),
  }, content);
  const pattern = facelets(parseMoves(content.setup));
  if (content.diagram.facelets !== pattern) fail("DIAGRAM");
  if (content.diagram.kind === "LAST_LAYER" && !lowerLayersIntact(pattern)) fail("DIAGRAM");
  if (new Set(content.variants.map(({ key }) => key)).size !== content.variants.length) fail("VARIANT_KEY");
  for (const variant of content.variants) {
    const states = boundaries(content, variant);
    if (variant.startFacelets !== states[0]) fail("START");
    if (!reaches(variant.goal, states.at(-1))) fail("GOAL");
    let next = 1;
    for (const [from, to] of variant.groups) {
      if (from !== next || to < from) fail("GROUPS");
      next = to + 1;
    }
    if (next !== states.length) fail("GROUPS");
  }
}

const SLUG = (slug) => typeof slug === "string" && slug.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
const uuid = (id) => typeof id === "string" && UUID.test(id);

// --- Service --------------------------------------------------------------

export class LearnError extends Error {
  constructor(code, reason, extra = {}) {
    super(reason ?? code);
    Object.assign(this, { code, reason, ...extra });
    // What the GraphQL error carries, at errors[n].extensions.
    this.extensions = { code, ...(reason && { reason }), ...extra };
  }
}
const deny = (code, reason, extra) => { throw new LearnError(code, reason, extra); };
const bad = (reason) => deny("BAD_USER_INPUT", reason);

const canonical = (value) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)}}`
    : Array.isArray(value) ? `[${value.map(canonical)}]` : JSON.stringify(value);
export const digest = (value) => createHash("sha256").update(canonical(value)).digest("hex");

/** Case, accents, spaces and typographic primes never change a match. */
const fold = (text) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’′]/g, "'").toLowerCase().replace(/\s+/g, "");

export class LearnService {
  constructor(fixtures, clock = () => "2026-12-23T12:00:00Z") {
    this.clock = clock;
    this.key = randomBytes(32);
    this.db = {
      lessons: new Map(),
      paths: new Map(),
      steps: new Map(), // step -> path and lesson, for life
      progress: new Map(), // member/path
      marks: new Map(), // member/lesson
      receipts: new Map(), // member/operation
    };
    for (const { revisions, currentRevision, ...identity } of structuredClone(fixtures.lessons)) {
      this.createLesson(identity);
      for (const row of revisions) this.publish(identity.id, row.revision, row.content, row);
      if (this.db.lessons.get(identity.id).currentRevision !== currentRevision) throw new Error("FIXTURE");
    }
    for (const { id, slug, position, revision, texts, steps } of structuredClone(fixtures.paths)) {
      this.createPath({ id, slug, position });
      this.publishPath(id, revision, { texts, steps });
    }
  }

  // Internal editorial commands. No GraphQL field reaches them.

  createLesson(identity) {
    shape({
      id: uuid, slug: SLUG, kind: oneOf("GUIDE", "CASE"), event: oneOf("333"),
      category: oneOf(...CATEGORIES), number: orNull(count), position: count,
    }, identity, "lesson");
    // The same three keys that are unique in tables.sql.
    if ([...this.db.lessons.values()].some((row) =>
      row.id === identity.id || row.slug === identity.slug ||
      (identity.number !== null && ["event", "category", "number"].every((key) => row[key] === identity[key]))))
      throw new Error("IDENTITY_TAKEN");
    // Everything a pinned revision shows from here is fixed. See tables.sql.
    this.db.lessons.set(identity.id, { ...identity, currentRevision: null, revisions: [] });
  }

  publish(lessonId, revision, content, { reviewedAt, publishedAt } = {}) {
    const lesson = this.db.lessons.get(lessonId);
    const existing = lesson.revisions.find((row) => row.revision === revision);
    if (existing) {
      if (digest(existing.content) !== digest(content)) throw new Error("IMMUTABLE_REVISION");
      return;
    }
    if (revision !== lesson.revisions.length + 1) throw new Error("REVISION_ORDER");
    checkRevision(lesson.kind, content);
    const at = publishedAt ?? this.clock();
    lesson.revisions.push({
      revision, reviewedAt: reviewedAt ?? at, publishedAt: at, withdrawnAt: null, content: structuredClone(content),
    });
    lesson.currentRevision = revision;
  }

  withdraw(lessonId, revision, at = this.clock()) {
    const lesson = this.db.lessons.get(lessonId);
    lesson.revisions.find((row) => row.revision === revision).withdrawnAt ??= at;
    // Never falls back to an older revision, which may carry the same mistake.
    if (lesson.currentRevision === revision) lesson.currentRevision = null;
  }

  createPath(identity) {
    shape({ id: uuid, slug: SLUG, position: count }, identity, "path");
    // Creating is never replacing: a published path and its revisions stay.
    if ([...this.db.paths.values()].some((row) => ["id", "slug", "position"].some((key) => row[key] === identity[key])))
      throw new Error("IDENTITY_TAKEN");
    this.db.paths.set(identity.id, { ...identity, revisions: [] });
  }

  publishPath(pathId, revision, content) {
    const path = this.db.paths.get(pathId);
    if (revision !== path.revisions.length + 1) throw new Error("REVISION_ORDER");
    shape({
      texts: bilingual({ title: TITLE, summary: BODY }),
      steps: each(content.steps, () => ({ id: uuid, lessonId: uuid, minutes: orNull(count), titles: bilingual(TITLE) })),
    }, content, "path");
    if (content.steps.length > 50) throw new Error("STEPS");
    if (new Set(content.steps.map((step) => step.id)).size !== content.steps.length) throw new Error("STEPS");
    for (const { id, lessonId } of content.steps) {
      const known = this.db.steps.get(id);
      if (known && (known.pathId !== pathId || known.lessonId !== lessonId)) throw new Error("STEP_IDENTITY");
      if (!this.db.lessons.get(lessonId)?.currentRevision) throw new Error("STEP_LESSON");
    }
    for (const { id, lessonId } of content.steps) this.db.steps.set(id, { pathId, lessonId });
    path.revisions.push({ revision, ...structuredClone(content) });
  }

  /** A path with the content of its latest revision, or nothing. */
  #pathView(id) {
    const path = this.db.paths.get(id);
    return path?.revisions.length ? { ...path, ...path.revisions.at(-1) } : undefined;
  }

  #pathViews() {
    return [...this.db.paths.keys()].map((id) => this.#pathView(id)).filter(Boolean)
      .sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
  }

  /** What BE4 asks before it shows a lesson on a post. */
  reviewed(lessonId, revision) {
    const row = this.#revision(this.db.lessons.get(lessonId), revision);
    return row !== undefined && row.withdrawnAt === null;
  }

  /** The API as one member sees it. A null member has no session. */
  as(member) {
    const call = (fn) => (args) => {
      if (!member) deny("UNAUTHENTICATED");
      return structuredClone(fn.call(this, member, args));
    };
    return {
      learnAlgorithms: call(this.#algorithms),
      learnLesson: call(this.#lesson),
      learnPaths: call(this.#paths),
      learnPath: call(this.#path),
      learnResume: call(this.#resume),
      saveLearnPosition: call(this.#savePosition),
      setLearnStepDone: call(this.#setStepDone),
      setLearnMark: call(this.#setMark),
    };
  }

  // Reads

  #revision(lesson, revision) {
    return lesson?.revisions.find((row) => row.revision === revision);
  }

  #markOf(member, lessonId) {
    const row = this.db.marks.get(`${member}/${lessonId}`);
    return { mark: row?.mark ?? null, revision: row?.revision ?? 0 };
  }

  #lesson(member, { id = null, slug = null, revision = null, locale }) {
    if ((id === null) === (slug === null)) bad("INVALID_REFERENCE");
    if (id !== null && !UUID.test(id)) bad("INVALID_ID");
    if (revision !== null && !(revision > 0)) bad("INVALID_REVISION");
    const lesson = id !== null
      ? this.db.lessons.get(id)
      : [...this.db.lessons.values()].find((row) => row.slug === slug);
    const number = revision ?? lesson?.currentRevision ?? lesson?.revisions.at(-1)?.revision;
    const row = this.#revision(lesson, number);
    // Unknown and never published are one answer.
    if (!row) deny("NOT_FOUND");
    const head = { id: lesson.id, revision: number, currentRevision: lesson.currentRevision };
    const viewer = this.#markOf(member, lesson.id);
    if (row.withdrawnAt !== null)
      return {
        __typename: "LearnWithdrawnLesson", ...head,
        category: lesson.category, withdrawnAt: row.withdrawnAt, viewer,
      };
    const { content } = row;
    const text = content.texts[locale];
    return {
      __typename: "LearnLesson", ...head,
      slug: lesson.slug, kind: lesson.kind, locale,
      title: text.title, summary: text.summary,
      reviewedAt: row.reviewedAt, credit: content.credit,
      sections: content.sections.map((section, i) => ({ ...text.sections[i], ...section })),
      case: lesson.kind === "CASE" ? this.#case(lesson, content, text) : null,
      viewer,
    };
  }

  #case(lesson, content, text) {
    return {
      event: lesson.event, category: lesson.category, number: lesson.number,
      setup: content.setup, orientation: content.orientation,
      diagram: { ...content.diagram, alt: text.diagramAlt },
      recognition: text.recognition, grip: text.grip,
      variants: content.variants.map((variant, v) => ({
        key: variant.key, label: text.variants[v].label,
        adjustment: variant.adjustment, startFacelets: variant.startFacelets, algorithm: variant.algorithm,
        moveCount: parseMoves(variant.algorithm).length, goal: variant.goal,
        groups: variant.groups.map(([from, to], g) => ({ from, to, ...text.variants[v].groups[g] })),
        fingerTip: text.variants[v].fingerTip,
      })),
    };
  }

  #algorithms(member, { locale, category = null, search = null, first: size = null, after = null }) {
    const first = size ?? 20;
    if (!Number.isInteger(first) || first < 1 || first > 50) bad("INVALID_PAGE");
    if (search !== null && search.length > 80) bad("INVALID_SEARCH");
    const needle = fold(search ?? "");
    const order = (lesson) => [CATEGORIES.indexOf(lesson.category), lesson.position, lesson.id];
    const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0);
    // The cursor is an authenticated position, bound to who asked and how.
    const seal = (body) =>
      createHmac("sha256", this.key).update(canonical([body, member, locale, category, needle])).digest("base64url");
    let from = null;
    if (after !== null) {
      const [body, tag] = after.split(".");
      if (!tag || seal(body) !== tag) bad("INVALID_CURSOR");
      from = JSON.parse(Buffer.from(body, "base64url"));
    }
    const rows = [...this.db.lessons.values()]
      .filter((lesson) => lesson.kind === "CASE" && lesson.currentRevision !== null)
      .filter((lesson) => category === null || lesson.category === category)
      .map((lesson) => ({ lesson, content: this.#revision(lesson, lesson.currentRevision).content }))
      .filter(({ lesson, content }) =>
        [content.texts[locale].title, `${lesson.category} ${lesson.number ?? ""}`,
          ...content.variants.map((variant) => variant.algorithm)]
          .some((value) => fold(value).includes(needle)))
      .sort((a, b) => compare(order(a.lesson), order(b.lesson)))
      .filter(({ lesson }) => from === null || compare(order(lesson), from) > 0);
    const page = rows.slice(0, first);
    const last = page.at(-1) && Buffer.from(JSON.stringify(order(page.at(-1).lesson))).toString("base64url");
    return {
      nodes: page.map(({ lesson, content }) => {
        const view = this.#case(lesson, content, content.texts[locale]);
        // A search by notation shows the variant it found, otherwise the default.
        const { key, adjustment, algorithm, moveCount } =
          (needle && view.variants.find((variant) => fold(variant.algorithm).includes(needle))) || view.variants[0];
        return {
          id: lesson.id, slug: lesson.slug, revision: lesson.currentRevision,
          category: lesson.category, number: lesson.number, title: content.texts[locale].title,
          diagram: view.diagram, variantKey: key, adjustment, algorithm, moveCount, viewer: this.#markOf(member, lesson.id),
        };
      }),
      pageInfo: { endCursor: last ? `${last}.${seal(last)}` : null, hasNextPage: rows.length > first },
    };
  }

  #steps(member, path, locale) {
    const done = this.db.progress.get(`${member}/${path.id}`)?.done ?? {};
    return path.steps.map((step, i) => {
      const lesson = this.db.lessons.get(step.lessonId);
      return {
        id: step.id, position: i + 1, title: step.titles[locale], minutes: step.minutes,
        lessonId: step.lessonId, kind: lesson.kind,
        availability: lesson.currentRevision === null ? "WITHDRAWN" : "AVAILABLE",
        done: step.id in done,
      };
    });
  }

  #position(row, path) {
    const saved = row.position;
    const step = path.steps.find((s) => s.id === saved?.stepId);
    if (!step) return null;
    const lesson = this.db.lessons.get(step.lessonId);
    const base = { stepId: step.id, lessonId: lesson.id, savedAt: saved.savedAt };
    if (lesson.currentRevision === null)
      return { ...base, availability: "WITHDRAWN", lessonRevision: null, variantKey: null, moveIndex: 0, contentChanged: false };
    const changed = lesson.currentRevision !== saved.lessonRevision;
    const { content } = this.#revision(lesson, lesson.currentRevision);
    return {
      ...base, availability: "AVAILABLE", lessonRevision: lesson.currentRevision,
      variantKey: changed ? (content.variants?.[0].key ?? null) : saved.variantKey,
      moveIndex: changed ? 0 : saved.moveIndex, contentChanged: changed,
    };
  }

  #progress(member, path) {
    const row = this.db.progress.get(`${member}/${path.id}`);
    if (!row) return null;
    const steps = this.#steps(member, path, "EN");
    const next = steps.find((step) => !step.done && step.availability === "AVAILABLE");
    const doneSteps = steps.filter((step) => step.done).length;
    return {
      revision: row.revision, startedAt: row.startedAt, doneSteps,
      completed: doneSteps > 0 && !next, nextStepId: next?.id ?? null,
      position: this.#position(row, path),
    };
  }

  #card(member, path, locale) {
    return {
      id: path.id, slug: path.slug, revision: path.revision, ...path.texts[locale],
      totalSteps: path.steps.length,
      doneSteps: this.#steps(member, path, locale).filter((step) => step.done).length,
      started: this.db.progress.has(`${member}/${path.id}`),
    };
  }

  #paths(member, { locale }) {
    return this.#pathViews().map((path) => this.#card(member, path, locale));
  }

  #path(member, { id, locale }) {
    if (!UUID.test(id)) bad("INVALID_ID");
    const path = this.#pathView(id) ?? deny("NOT_FOUND");
    return {
      id, slug: path.slug, revision: path.revision, locale, ...path.texts[locale],
      steps: this.#steps(member, path, locale), viewer: this.#progress(member, path),
    };
  }

  #resume(member, { locale }) {
    // Two saves at the same instant fall back to editorial order, then ID.
    const [best] = this.#pathViews()
      .map((path) => {
        const row = this.db.progress.get(`${member}/${path.id}`);
        return { path, position: row ? this.#position(row, path) : null };
      })
      .filter(({ position }) => position)
      .sort((a, b) => Date.parse(b.position.savedAt) - Date.parse(a.position.savedAt));
    if (!best) return null;
    const { path, position } = best;
    const lesson = this.db.lessons.get(position.lessonId);
    const content = this.#revision(lesson, position.lessonRevision)?.content;
    const variant = content?.variants?.find((v) => v.key === position.variantKey);
    return {
      path: this.#card(member, path, locale),
      stepTitle: path.steps.find((step) => step.id === position.stepId).titles[locale],
      lessonTitle: content?.texts[locale].title ?? null,
      moveCount: variant ? parseMoves(variant.algorithm).length : null,
      position,
    };
  }

  // Writes. Order: shape, receipt, target, availability, revision, commit.

  // An omitted nullable field is null, before validation and before the digest.

  #write(member, operation, input, { read, check, apply }) {
    if (!UUID.test(input.operationId)) bad("INVALID_ID");
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0) bad("INVALID_REVISION");
    const receiptKey = `${member}/${input.operationId}`;
    const hash = digest([operation, input]);
    const receipt = this.db.receipts.get(receiptKey);
    if (receipt) {
      if (receipt.hash !== hash) deny("CONFLICT", "ID_REUSED");
      return receipt.revision;
    }
    check();
    const current = read()?.revision ?? 0;
    if (current !== input.expectedRevision) deny("CONFLICT", "STALE_REVISION", { currentRevision: current });
    apply(current + 1);
    this.db.receipts.set(receiptKey, { hash, revision: current + 1, at: this.clock() });
    return current + 1;
  }

  #pathWrite(member, operation, input, check, apply) {
    if (!UUID.test(input.pathId) || !UUID.test(input.stepId)) bad("INVALID_ID");
    const key = `${member}/${input.pathId}`;
    const path = this.#pathView(input.pathId);
    const step = path?.steps.find((s) => s.id === input.stepId);
    const appliedRevision = this.#write(member, operation, input, {
      read: () => this.db.progress.get(key),
      check: () => check(step ? this.db.lessons.get(step.lessonId) : deny("NOT_FOUND")),
      apply: (revision) => {
        const row = this.db.progress.get(key) ?? { startedAt: this.clock(), done: {}, position: null };
        apply(row);
        this.db.progress.set(key, { ...row, revision });
      },
    });
    return { operationId: input.operationId, appliedRevision, progress: this.#progress(member, path) };
  }

  #savePosition(member, args) {
    const input = { ...args.input, variantKey: args.input.variantKey ?? null };
    const { lessonRevision, variantKey, moveIndex, stepId } = input;
    return this.#pathWrite(member, "POSITION", input, (lesson) => {
      // A path follows the current revision. A pin belongs to a post.
      if (lesson.currentRevision === null) deny("CONFLICT", "LESSON_WITHDRAWN");
      const row = this.#revision(lesson, lessonRevision) ?? deny("NOT_FOUND");
      if (lessonRevision !== lesson.currentRevision) deny("CONFLICT", "LESSON_CHANGED");
      const variant = row.content.variants?.find((v) => v.key === variantKey);
      if (lesson.kind === "CASE" ? !variant : variantKey !== null) bad("INVALID_POSITION");
      const last = variant ? parseMoves(variant.algorithm).length : 0;
      if (!Number.isInteger(moveIndex) || moveIndex < 0 || moveIndex > last) bad("INVALID_POSITION");
    }, (row) => {
      row.position = { stepId, lessonRevision, variantKey, moveIndex, savedAt: this.clock() };
    });
  }

  #setStepDone(member, { input }) {
    return this.#pathWrite(member, "STEP_DONE", input, (lesson) => {
      // Undoing stays possible. Only a new claim needs an available lesson.
      if (input.done && lesson.currentRevision === null) deny("CONFLICT", "LESSON_WITHDRAWN");
    }, (row) => {
      if (input.done) row.done[input.stepId] ??= this.clock();
      else delete row.done[input.stepId];
    });
  }

  #setMark(member, args) {
    const input = { ...args.input, mark: args.input.mark ?? null };
    if (!UUID.test(input.lessonId)) bad("INVALID_ID");
    const key = `${member}/${input.lessonId}`;
    const appliedRevision = this.#write(member, "MARK", input, {
      read: () => this.db.marks.get(key),
      check: () => {
        const lesson = this.db.lessons.get(input.lessonId);
        if (!lesson?.revisions.length || lesson.kind !== "CASE") deny("NOT_FOUND");
        if (input.mark !== null && lesson.currentRevision === null) deny("CONFLICT", "LESSON_WITHDRAWN");
      },
      apply: (revision) => this.db.marks.set(key, { mark: input.mark, revision }),
    });
    return { operationId: input.operationId, appliedRevision, viewer: this.#markOf(member, input.lessonId) };
  }
}

// --- Session fence ----------------------------------------------------------

/**
 * `session` is the live device state, shaped like the training access gate:
 * memberId, generation, mode (ONLINE, LOCAL_ONLY or LOCKED) and until. `issued`
 * is the member and generation that were active when the work began.
 */
export const issuedBy = ({ memberId, generation }) => ({ memberId, generation });
const holds = (issued, session, now) =>
  session.mode !== "LOCKED" && now < session.until &&
  session.memberId === issued.memberId && session.generation === issued.generation;

/**
 * Null when this moment may use the network's authority, otherwise the closed
 * screen. `holds` alone also accepts LOCAL_ONLY, which is enough to finish and
 * list the member's own drills and nothing else. A gate can turn LOCAL_ONLY and
 * keep its generation, so every answer is followed by this check again.
 */
const offlineOrGone = (issued, session, now) =>
  !holds(issued, session, now) ? "LEARN_HOME" : session.mode !== "ONLINE" ? "OFFLINE" : null;

// --- Reading GraphQL answers --------------------------------------------------

const GONE = { learnLesson: "NOT_FOUND", learnPath: "NOT_FOUND", post: "UNAVAILABLE" };

/**
 * OK, GONE, AUTH or FAILED for one HTTP answer. Only a deliberate answer to
 * this field counts as GONE. be4-posts-1 uses UNAVAILABLE for a revoked post,
 * and the shared gate uses the same code with a requestId for an outage.
 */
export function readAnswer(field, id, response) {
  const errors = response?.body?.errors ?? [];
  if (response?.status === 401 || errors.some((e) => e.extensions?.code === "UNAUTHENTICATED"))
    return { state: "AUTH" };
  if (response?.status !== 200) return { state: "FAILED" };
  if (errors.length) {
    const [{ path, extensions }] = errors;
    const confirmed = errors.length === 1 && path?.length === 1 && path[0] === field &&
      extensions?.code === GONE[field] && extensions.requestId === undefined;
    return { state: confirmed ? "GONE" : "FAILED" };
  }
  const value = response.body?.data?.[field];
  // A null without an error, or another object, confirms nothing.
  return value?.id === id ? { state: "OK", value } : { state: "FAILED" };
}

class SessionLost extends Error {}

/** Reads together. One lost session rejects at once, whatever the others say. */
const readAll = (reads) =>
  Promise.all(reads.map(async (read) => {
    if (!read) return null;
    const [field, id, send] = read;
    let answer;
    try { answer = readAnswer(field, id, await send()); } catch { answer = { state: "FAILED" }; }
    if (answer.state === "AUTH") throw new SessionLost();
    return answer;
  }));

// --- Learn to Timer -----------------------------------------------------------

export const REPETITIONS = [5, 10, 20, null];
/** Longest wait between the authorization of a drill and the Timer taking it. */
export const HANDOFF_MS = 60_000;

/** A post pins its revision. Algorithms and paths follow the current one. */
const revisionFor = ({ context, revision }) => (context.kind === "POST" ? revision : null);

/**
 * The authorization point of a new drill. It reads the lesson again when the
 * member taps Start and builds the intent only from that answer, so a lesson
 * kept on screen can never start one.
 */
export async function startDrill(request, issued, session, { clock, lesson }) {
  const refuse = (outcome) => ({ outcome, intent: null });
  const fence = () => offlineOrGone(issued, session, clock());
  if (fence()) return refuse(fence());
  if (!REPETITIONS.includes(request.repetitions) || typeof request.assisted !== "boolean")
    throw new Error("INVALID_DRILL");
  let answer;
  try {
    [answer] = await readAll([["learnLesson", request.lessonId, () => lesson(request.lessonId, revisionFor(request))]]);
  } catch {
    return refuse(fence() ?? "LOCKED");
  }
  if (fence()) return refuse(fence());
  if (answer.state !== "OK") return refuse(answer.state === "GONE" ? "GONE" : "RETRY");
  const { value } = answer;
  if (value.__typename === "LearnWithdrawnLesson") return refuse("WITHDRAWN");
  const variant = value.case?.variants.find(({ key }) => key === request.variantKey);
  // The brief on screen described something else. Show the new one first.
  if (value.revision !== request.revision || !variant) return refuse("CHANGED");
  if (!(request.moveIndex >= 0 && request.moveIndex <= variant.moveCount)) throw new Error("INVALID_DRILL");
  const { event, setup, orientation, diagram } = value.case;
  const reference = { lessonId: value.id, revision: value.revision, variantKey: variant.key };
  return {
    outcome: "STARTED",
    intent: {
      contract: "learn-v1", kind: "DRILL", intentId: randomUUID(), authorizedAt: clock(), ...reference,
      event, setup, adjustment: variant.adjustment, orientation, goal: variant.goal,
      diagram, startFacelets: variant.startFacelets,
      assisted: request.assisted, repetitions: request.repetitions,
      returnTo: { ...reference, moveIndex: request.moveIndex, context: request.context },
    },
  };
}

/** Regular timing takes nothing from the lesson. The Timer makes a scramble. */
export const regularIntent = (event) => ({ contract: "learn-v1", kind: "REGULAR", event });

// --- Timer side ---------------------------------------------------------------

/**
 * Drills on the device, owned by the Timer and partitioned by member. `disk`
 * stands for the asynchronous part of a local transaction.
 */
export class DrillBook {
  constructor({ clock, disk = async () => {} }) {
    Object.assign(this, { clock, disk });
    this.rows = [];
    this.drills = new Map();
  }

  /**
   * The first acceptance still spends the online authorization, so it needs to
   * be online. From then on the drill is local: a redelivered intent finds it,
   * offline too, and never opens a second one.
   */
  accept(intent, issued, session) {
    const known = this.drills.get(intent.intentId);
    if (!holds(known?.issued ?? issued, session, this.clock())) return { state: "REFUSED" };
    if (known) return { state: known.open ? "OPEN" : "ENDED" };
    if (offlineOrGone(issued, session, this.clock())) return { state: "REFUSED" };
    if (this.clock() - intent.authorizedAt > HANDOFF_MS) return { state: "REFUSED" };
    this.drills.set(intent.intentId, { intent, issued, open: true, saved: 0 });
    return { state: "OPEN" };
  }

  /**
   * One repetition. The cube starts solved, takes `setup`, then `adjustment`
   * once, and the clock starts on `startFacelets`. The fence is checked again
   * in the step that writes, so a late save cannot cross a lock or a switch.
   */
  async save(intentId, rawMs, session) {
    const drill = this.drills.get(intentId);
    const usable = () => {
      if (drill?.open && !holds(drill.issued, session, this.clock())) drill.open = false;
      return drill?.open === true;
    };
    if (!usable()) return null;
    const occurredAt = this.clock();
    await this.disk();
    if (!usable()) return null;
    const { lessonId, revision, variantKey, event, setup, adjustment, orientation, goal, assisted, repetitions } = drill.intent;
    const row = {
      memberId: drill.issued.memberId, presentationId: randomUUID(), intentId, occurredAt, rawMs,
      lessonId, revision, variantKey, event, setup, adjustment, orientation, goal, assisted,
    };
    this.rows.push(row);
    drill.saved += 1;
    if (drill.saved === repetitions) drill.open = false;
    return row;
  }

  end(intentId) {
    const drill = this.drills.get(intentId);
    if (drill) drill.open = false;
  }

  /** The active member's own drills, or null when the device is locked. */
  async history(session) {
    const issued = issuedBy(session);
    if (!holds(issued, session, this.clock())) return null;
    await this.disk();
    if (!holds(issued, session, this.clock())) return null;
    return structuredClone(this.rows.filter((row) => row.memberId === issued.memberId));
  }
}

// --- Timer back to Learn ------------------------------------------------------

/**
 * Lesson, post and path are asked again, separately. A lost session in any of
 * them closes the whole return. An answer for another member or generation, or
 * one that arrives after the device went local-only, is dropped. The result is complete: the caller needs nothing from `returnTo`.
 */
export async function returnFromTimer(returnTo, issued, session, { clock, lesson, post, path }) {
  const closed = (screen) => ({
    screen, lesson: null, variantKey: null, moveIndex: 0, contentChanged: false, postState: null, destination: null,
  });
  const fence = () => offlineOrGone(issued, session, clock());
  if (fence()) return closed(fence());
  const { lessonId, context } = returnTo;
  let answers;
  try {
    answers = await readAll([
      ["learnLesson", lessonId, () => lesson(lessonId, revisionFor(returnTo))],
      context.kind === "POST" && ["post", context.postId, () => post(context.postId)],
      context.kind === "PATH" && ["learnPath", context.pathId, () => path(context.pathId)],
    ]);
  } catch {
    // Same member and generation after one renewal: call again. Else, home.
    return closed(fence() ?? "LOCKED");
  }
  if (fence()) return closed(fence());
  const [found, origin, trail] = answers;

  const postState = origin && { OK: "AVAILABLE", GONE: "UNAVAILABLE", FAILED: "UNKNOWN" }[origin.state];
  let destination = { kind: "ALGORITHMS" };
  if (postState === "AVAILABLE") destination = { kind: "POST", postId: context.postId };
  if (trail) {
    const kept = trail.state !== "OK" ||
      trail.value.steps.some((step) => step.id === context.stepId && step.lessonId === lessonId);
    destination = trail.state === "GONE" ? { kind: "PATHS" }
      : { kind: "PATH", pathId: context.pathId, stepId: kept ? context.stepId : null };
  }
  const result = { ...closed("RETRY"), postState, destination };
  if (found.state !== "OK") return { ...result, screen: found.state === "GONE" ? "GONE" : "RETRY" };
  const { value } = found;
  if (value.__typename === "LearnWithdrawnLesson") return { ...result, screen: "WITHDRAWN", lesson: value };
  const same = value.revision === returnTo.revision;
  return {
    ...result, screen: "LESSON", lesson: value, contentChanged: !same,
    variantKey: same ? returnTo.variantKey : value.case.variants[0].key,
    moveIndex: same ? returnTo.moveIndex : 0,
  };
}
