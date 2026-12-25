import assert from "node:assert/strict";
import learnFixtures from "../learn-v1/fixtures.json" with { type: "json" };
import trainingFixtures from "../../training-v1/examples.json" with { type: "json" };
import suneFacelets from "../../../architecture/fixtures/sune-facelets.json" with { type: "json" };
import {
  boundaries, DrillBook, facelets, issuedBy, LearnService, parseMoves,
  readAnswer, regularIntent, returnFromTimer, startDrill,
} from "../learn-v1/reference.mjs";
import { emptyRecords, projection } from "../../../../apps/web/features/training/records.ts";
import { average, personalBest, single } from "../../../../apps/web/features/training/scoring.ts";
import { ScrambleRequest } from "../../../../apps/web/features/training/scramble.ts";
import { transition } from "../../../../apps/web/features/training/timing.ts";

export const { members, post: taggedPost, handoffs } = learnFixtures;
export const [sune, antiSune] = learnFixtures.lessons;
export { suneFacelets };

const ok = (field, value) => ({ status: 200, body: { data: { [field]: value } } });
export const denied = (field, extensions) => ({
  status: 200, body: { data: { [field]: null }, errors: [{ path: [field], extensions }] },
});
const unavailable = (field) => denied(field, { code: "UNAVAILABLE" });

/** The same cursor and step math for any case and variant. */
export function player(lesson, variantKey = lesson.case.variants[0].key) {
  const variant = lesson.case.variants.find(({ key }) => key === variantKey);
  const moves = parseMoves(variant.algorithm);
  const states = boundaries(lesson.case, variant);
  let index = 0;
  const view = () => ({ index, move: moves[index - 1] ?? null, facelets: states[index] });
  return {
    variant, view,
    step(delta) {
      index = Math.max(0, Math.min(index + delta, moves.length));
      return view();
    },
    restart() {
      index = 0;
      return view();
    },
  };
}

export function createRehearsal({ disk } = {}) {
  const learn = new LearnService(learnFixtures);
  const owner = members.A;
  const follower = members.B;
  const training = emptyRecords();
  for (const { entityId, kind, payload } of structuredClone(trainingFixtures.initial.operations)) {
    training.base[`${kind}/${entityId}`] = { entityId, kind, payload, revision: 1, deletedAt: null };
  }
  const attempt = trainingFixtures.initial.operations.find(({ kind }) => kind === "ATTEMPT");
  const draft = {
    attempt: { attemptId: attempt.entityId, revision: 1 },
    lesson: { ...taggedPost.lesson },
  };
  const media = { owner, state: "READY", kind: "VIDEO" };
  const comments = [];
  const reads = [];
  const session = { memberId: follower, generation: 1, mode: "ONLINE", until: 1_000_000 };
  const state = { now: 1000, approvedFollower: true, post: null };
  const clock = () => state.now;
  const book = new DrillBook({ clock, disk });
  const network = () => session.mode === "ONLINE" && clock() < session.until;

  function publish(author, { confirmed = false, candidate = draft, video = media } = {}) {
    const record = training.base[`ATTEMPT/${candidate.attempt?.attemptId}`];
    const result = record?.payload;
    // This candidate is an explicitly shared, approved-followers training video.
    // The fixture represents a fresh preview once all these inputs are present.
    if (!network() || session.memberId !== author || author !== owner || !confirmed ||
        record?.revision !== candidate.attempt?.revision || record?.deletedAt !== null ||
        result?.mode !== "REGULAR" || result.event !== "333" || !(result.rawMs > 0) ||
        video?.owner !== author || video?.kind !== "VIDEO" || video.state !== "READY" ||
        !learn.reviewed(candidate.lesson?.lessonId, candidate.lesson?.revision)) return null;
    state.post = { id: taggedPost.id, lesson: { ...candidate.lesson }, solve: true, source: result.source };
    return structuredClone(state.post);
  }

  function canView(id) {
    return network() && state.post?.id === id && (
      session.memberId === owner || (session.memberId === follower && state.approvedFollower)
    );
  }

  function readFailure(field) {
    // Status zero stands for a transport failure without an HTTP response.
    if (session.mode === "LOCAL_ONLY") return { status: 0, body: null };
    if (!network() || !session.memberId) return denied(field, { code: "UNAUTHENTICATED" });
    return null;
  }

  function readPost(id) {
    reads.push(["post", id]);
    const failure = readFailure("post");
    if (failure) return failure;
    if (!canView(id)) return unavailable("post");
    const post = structuredClone(state.post);
    if (!learn.reviewed(post.lesson.lessonId, post.lesson.revision)) post.lesson = null;
    return ok("post", post);
  }

  function lesson(id, revision, locale) {
    reads.push(["learnLesson", id, revision, locale]);
    const failure = readFailure("learnLesson");
    if (failure) return failure;
    try {
      return ok("learnLesson", learn.as(session.memberId).learnLesson({ id, revision, locale }));
    } catch (error) {
      if (!error.extensions) throw error;
      return denied("learnLesson", error.extensions);
    }
  }

  const client = (locale) => ({ clock, lesson: (id, revision) => lesson(id, revision, locale), post: readPost });
  return {
    learn, owner, follower, training, draft, media, reads, session, state, book, publish, readPost, lesson,
    switchTo(memberId) {
      Object.assign(session, { memberId, generation: session.generation + 1, mode: "ONLINE" });
    },
    playback(id) {
      return canView(id) ? { purpose: "PLAYBACK", expiresAt: clock() + 5000 } : null;
    },
    addComment(id, text) {
      if (!canView(id)) return false;
      comments.push({ id, text });
      return true;
    },
    comments(id) {
      return canView(id) ? comments.filter((comment) => comment.id === id).map(({ text }) => text) : [];
    },
    openPost(id, locale) {
      const post = readAnswer("post", id, readPost(id));
      if (post.state !== "OK" || !post.value.lesson) return null;
      const { lessonId, revision } = post.value.lesson;
      const result = readAnswer("learnLesson", lessonId, lesson(lessonId, revision, locale));
      return result.state === "OK" && result.value.__typename === "LearnLesson" ? result.value : null;
    },
    async start(lesson, cursor, context, { assisted = false, repetitions = null, read } = {}) {
      const issued = issuedBy(session);
      const response = await startDrill({
        lessonId: lesson.id, revision: lesson.revision, variantKey: cursor.variant.key,
        moveIndex: cursor.view().index, context, assisted, repetitions,
      }, issued, session, { ...client(lesson.locale), ...(read && { lesson: read }) });
      return { ...response, issued };
    },
    back({ intent, issued }, locale, overrides) {
      book.end(intent.intentId);
      return returnFromTimer(intent.returnTo, issued, session, { ...client(locale), ...overrides });
    },
  };
}

export function shareAndFollow(rig) {
  rig.switchTo(rig.owner);
  assert.equal(rig.publish(rig.owner), null);
  const post = rig.publish(rig.owner, { confirmed: true });
  assert.ok(post?.solve);
  rig.switchTo(rig.follower);
  assert.equal(rig.playback(post.id)?.purpose, "PLAYBACK");
  assert.equal(rig.addComment(post.id, "Synthetic practice comment"), true);
  assert.deepEqual(rig.comments(post.id), ["Synthetic practice comment"]);
  return { kind: "POST", postId: post.id };
}

/** Synthetic input edges exercise the existing timer after setup and adjustment. */
export async function repeat(rig, intent, elapsedMs) {
  const setup = parseMoves(intent.setup);
  const adjustment = intent.adjustment === null ? [] : parseMoves(intent.adjustment);
  assert.equal(facelets(setup), intent.diagram.facelets);
  assert.equal(facelets([...setup, ...adjustment]), intent.startFacelets);
  const action = (type, timestamp) => ({ type, edge: { input: "space", timestamp, now: timestamp, wall: rig.state.now } });
  const [held] = transition({ phase: "ready" }, action("down", 100), false);
  const [running, start] = transition(held, action("up", 450), false);
  assert.equal(start.type, "start");
  const [, stop] = transition(running, action("down", 450 + elapsedMs), false);
  assert.equal(stop.type, "stop");
  return rig.book.save(intent.intentId, stop.rawMs, rig.session);
}

export function fullSolveSnapshot(training) {
  const entries = Object.values(projection(training)).flatMap(({ kind, entityId, payload, deletedAt }) =>
    kind === "ATTEMPT" && payload?.mode === "REGULAR" && deletedAt === null ? [{ id: entityId, attempt: payload }] : [],
  );
  return {
    attempts: entries.length, pb: personalBest(entries), ao5: average(entries.map(({ attempt }) => single(attempt)), 5),
    outbox: training.queue.length,
  };
}

export async function regularSetup(event) {
  const intent = regularIntent(event);
  let setup;
  // Exercise the real scramble request with a disposable deterministic generator.
  await new ScrambleRequest().next(async () => ({ notation: "F2 U2", version: "0.0.0" }),
    (value) => { setup = value; }, (error) => { throw error; });
  assert.ok(setup);
  return { intent, setup };
}

if (import.meta.main) {
  const rig = createRehearsal();
  const context = shareAndFollow(rig);
  const lesson = rig.openPost(context.postId, "EN");
  const baseline = fullSolveSnapshot(rig.training);
  console.log(`Synthetic post → ${lesson.title} r${lesson.revision}. Grip: ${lesson.case.grip}`);
  for (const variant of lesson.case.variants) {
    const cursor = player(lesson, variant.key);
    const steps = Array.from({ length: variant.moveCount }, () => cursor.step(1).move);
    console.log(`${variant.label}: adjustment ${variant.adjustment ?? "none"}; ${steps.join(" ")}; goal ${variant.goal}`);
    cursor.restart();
    const handoff = await rig.start(lesson, cursor, context);
    assert.equal(handoff.outcome, "STARTED");
    assert.equal(rig.book.accept(handoff.intent, handoff.issued, rig.session).state, "OPEN");
    rig.session.mode = "LOCAL_ONLY";
    const row = await repeat(rig, handoff.intent, 1275);
    assert.equal(row.rawMs, 1275);
    assert.equal((await rig.back(handoff, "EN")).screen, "OFFLINE");
    rig.session.mode = "ONLINE";
    const restored = await rig.back(handoff, "EN");
    assert.deepEqual(restored.destination, context);
    console.log(`  Local drill ${row.rawMs} ms → return ${restored.screen} / ${restored.destination.kind}`);
  }
  assert.deepEqual(fullSolveSnapshot(rig.training), baseline);
  console.log(`Full-solve state after both drills ${JSON.stringify(baseline)}`);
}
