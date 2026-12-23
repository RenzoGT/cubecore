// Executable reading of the learn-v1 proposal. It is not production code: the
// storage is a few Maps, the member is a plain argument and nothing is served.
// The tests use it to show that the written rules fit together.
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

export function reaches(goal, state) {
  if (goal === "EXACT_SOLVED") return state === facelets([]);
  // Last layer facing up, first two layers intact. The top row of each side
  // belongs to the last layer and may differ.
  return [...FACES].every((face, f) =>
    [...state.slice(f * 9, f * 9 + 9)].every(
      (color, i) => color === face || ("RFLB".includes(face) && i < 3),
    ),
  );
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

/** Rejects a revision whose data is unsafe, wrong or not equal across locales. */
export function checkRevision(kind, content) {
  const fail = (reason) => { throw new Error(reason); };
  const texts = LOCALES.map((locale) => content.texts[locale] ?? fail("LOCALE_MISSING"));
  if (!content.credit?.author || !content.credit?.license) fail("CREDIT");
  if (texts.some((text) => !text.title?.trim() || !text.summary?.trim())) fail("TEXT");
  if (texts.some((text) => text.sections.length !== content.sections.length)) fail("LOCALE_PARITY");
  for (const { algorithm } of content.sections) if (algorithm !== null) parseMoves(algorithm);
  if (kind === "GUIDE") {
    if (!content.sections.length || content.variants) fail("GUIDE_SHAPE");
    return;
  }
  if (content.sections.length || !content.variants?.length) fail("CASE_SHAPE");
  if (texts.some((t) => !t.recognition?.trim() || !t.grip?.trim() || !t.diagramAlt?.trim())) fail("TEXT");
  const { up, front, upColor, frontColor } = content.orientation;
  if (up !== "U" || front !== "F" || FACE_COLORS.U !== upColor || FACE_COLORS.F !== frontColor)
    fail("ORIENTATION");
  if (content.diagram.facelets !== facelets(parseMoves(content.setup))) fail("DIAGRAM");
  const keys = content.variants.map((variant) => variant.key);
  if (new Set(keys).size !== keys.length || keys.some((key) => !/^[a-z0-9-]{1,40}$/.test(key)))
    fail("VARIANT_KEY");
  content.variants.forEach((variant, v) => {
    if (!GOALS.includes(variant.goal)) fail("GOAL");
    if (!reaches(variant.goal, boundaries(content, variant).at(-1))) fail("GOAL");
    let next = 1;
    for (const [from, to] of variant.groups) {
      if (from !== next || to < from) fail("GROUPS");
      next = to + 1;
    }
    if (next !== parseMoves(variant.algorithm).length + 1) fail("GROUPS");
    if (texts.some((t) => t.variants[v]?.groups.length !== variant.groups.length)) fail("LOCALE_PARITY");
  });
  if (texts.some((text) => text.variants.length !== keys.length)) fail("LOCALE_PARITY");
}

// --- Service --------------------------------------------------------------

export class LearnError extends Error {
  constructor(code, reason, extra = {}) {
    super(reason ?? code);
    Object.assign(this, { code, reason, ...extra });
  }
}
const deny = (code, reason, extra) => { throw new LearnError(code, reason, extra); };
const bad = (reason) => deny("BAD_USER_INPUT", reason);

const canonical = (value) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)}}`
    : Array.isArray(value) ? `[${value.map(canonical)}]` : JSON.stringify(value);
const digest = (value) => createHash("sha256").update(canonical(value)).digest("hex");

/** Case, accents, spaces and typographic primes never change a match. */
const fold = (text) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’′]/g, "'").toLowerCase().replace(/\s+/g, "");

export class LearnService {
  constructor(fixtures, clock = () => "2026-12-23T12:00:00Z") {
    const { lessons, paths } = structuredClone(fixtures);
    for (const lesson of lessons)
      for (const { content } of lesson.revisions) checkRevision(lesson.kind, content);
    this.clock = clock;
    this.key = randomBytes(32);
    this.db = {
      lessons: new Map(lessons.map((lesson) => [lesson.id, lesson])),
      paths: new Map(paths.map((path) => [path.id, path])),
      progress: new Map(), // member/path
      marks: new Map(), // member/lesson
      receipts: new Map(), // member/operation
    };
  }

  // Internal editorial commands. No GraphQL field reaches them.

  publish(lessonId, revision, content, at = this.clock()) {
    const lesson = this.db.lessons.get(lessonId);
    const existing = lesson.revisions.find((row) => row.revision === revision);
    if (existing) {
      if (digest(existing.content) !== digest(content)) throw new Error("IMMUTABLE_REVISION");
      return;
    }
    if (revision !== (lesson.revisions.at(-1)?.revision ?? 0) + 1) throw new Error("REVISION_ORDER");
    checkRevision(lesson.kind, content);
    lesson.revisions.push({
      revision, reviewedAt: at, publishedAt: at, withdrawnAt: null, content: structuredClone(content),
    });
    lesson.currentRevision = revision;
  }

  withdraw(lessonId, revision, at = this.clock()) {
    const lesson = this.db.lessons.get(lessonId);
    const row = lesson.revisions.find((r) => r.revision === revision);
    row.withdrawnAt ??= at;
    // Never falls back to an older revision, which may carry the same mistake.
    if (lesson.currentRevision === revision) lesson.currentRevision = null;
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
        adjustment: variant.adjustment, algorithm: variant.algorithm,
        moveCount: parseMoves(variant.algorithm).length, goal: variant.goal,
        groups: variant.groups.map(([from, to], g) => ({ from, to, ...text.variants[v].groups[g] })),
        fingerTip: text.variants[v].fingerTip,
      })),
    };
  }

  #algorithms(member, { locale, category = null, search = null, first = 20, after = null }) {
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
        const [{ adjustment, algorithm, moveCount }] = view.variants;
        return {
          id: lesson.id, slug: lesson.slug, revision: lesson.currentRevision,
          category: lesson.category, number: lesson.number, title: content.texts[locale].title,
          diagram: view.diagram, adjustment, algorithm, moveCount, viewer: this.#markOf(member, lesson.id),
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
    return [...this.db.paths.values()]
      .sort((a, b) => a.position - b.position)
      .map((path) => this.#card(member, path, locale));
  }

  #path(member, { id, locale }) {
    if (!UUID.test(id)) bad("INVALID_ID");
    const path = this.db.paths.get(id) ?? deny("NOT_FOUND");
    return {
      id, slug: path.slug, revision: path.revision, locale, ...path.texts[locale],
      steps: this.#steps(member, path, locale), viewer: this.#progress(member, path),
    };
  }

  #resume(member, { locale }) {
    const [best] = [...this.db.paths.values()]
      .map((path) => {
        const row = this.db.progress.get(`${member}/${path.id}`);
        return { path, position: row ? this.#position(row, path) : null };
      })
      .filter(({ position }) => position)
      .sort((a, b) => (a.position.savedAt < b.position.savedAt ? 1 : -1));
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
    const path = this.db.paths.get(input.pathId);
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

  #savePosition(member, { input }) {
    const { lessonRevision, variantKey, moveIndex, stepId } = input;
    return this.#pathWrite(member, "POSITION", input, (lesson) => {
      const row = this.#revision(lesson, lessonRevision) ?? deny("NOT_FOUND");
      if (row.withdrawnAt !== null) deny("CONFLICT", "LESSON_WITHDRAWN");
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

  #setMark(member, { input }) {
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

// --- Client rules for the Timer handoff -------------------------------------

/**
 * A drill for the Timer. Built from an authorized lesson, held in memory and
 * never sent to the server. `context` is CATALOG, PATH or POST.
 */
export function drillIntent(lesson, { variantKey, moveIndex = 0, assisted, repetitions, context }) {
  if (lesson.__typename !== "LearnLesson" || !lesson.case) throw new Error("NOT_PRACTICABLE");
  if (!lesson.case.variants.some((variant) => variant.key === variantKey)) throw new Error("VARIANT");
  const { event, setup, orientation, diagram } = lesson.case;
  const reference = { lessonId: lesson.id, revision: lesson.revision, variantKey };
  return {
    contract: "learn-v1", kind: "DRILL", intentId: randomUUID(), ...reference,
    event, setup, orientation, diagram, assisted, repetitions,
    returnTo: { ...reference, moveIndex, context },
  };
}

/** Regular timing takes nothing from the lesson. The Timer makes a scramble. */
export const regularIntent = (event) => ({ contract: "learn-v1", kind: "REGULAR", event });

/**
 * Coming back from the Timer. Lesson and post are asked again, separately,
 * and an answer that belongs to another member or session is dropped.
 */
export async function returnFromTimer(returnTo, issued, session, { online, lesson, post }) {
  const same = () =>
    session.memberId === issued.memberId && session.generation === issued.generation;
  const home = { screen: "LEARN_HOME", lesson: null, moveIndex: 0, post: null };
  if (!same()) return home;
  const { context } = returnTo;
  if (!online()) return { ...home, screen: "OFFLINE" };
  const settle = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));
  const [found, origin] = await Promise.all([
    settle(lesson(returnTo.lessonId, returnTo.revision)),
    context.kind === "POST" ? settle(post(context.postId)) : { value: null },
  ]);
  if (!same()) return home;
  // The post never decides whether the lesson opens.
  const link = context.kind !== "POST" ? null
    : origin.value ? { state: "AVAILABLE", postId: context.postId }
      // be4-posts-1 answers UNAVAILABLE for missing, foreign and revoked posts.
      : !origin.error || origin.error.code === "UNAVAILABLE" ? { state: "UNAVAILABLE", postId: null }
        : { state: "UNKNOWN", postId: null };
  const failed = { NOT_FOUND: "GONE", UNAUTHENTICATED: "LOCKED" };
  if (found.error) return { ...home, screen: failed[found.error.code] ?? "RETRY", post: link };
  if (found.value.__typename === "LearnWithdrawnLesson")
    return { ...home, screen: "WITHDRAWN", lesson: found.value, post: link };
  return { screen: "LESSON", lesson: found.value, moveIndex: returnTo.moveIndex, post: link };
}
