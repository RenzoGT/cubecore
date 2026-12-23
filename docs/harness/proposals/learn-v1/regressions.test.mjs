// One pair per finding of the review of ee0b9dd. "before" runs the rejected
// files from Git and shows the defect. "after" runs this directory.
//   node --test docs/harness/proposals/learn-v1/regressions.test.mjs
// LEARN-R4 also has tables.test.mjs, and LEARN-R3 graphql.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { apply, face, parse, solved } from "../../../../packages/ui/src/motion/cube-model.ts";
import {
  HANDOFF_MS, LearnService, checkRevision, issuedBy, regularIntent,
} from "./reference.mjs";
import {
  answer, before, closed, fromPath, fromPost, json, noBefore, op, rig, ticking,
} from "./support.mjs";

const fixtures = json("./fixtures.json");
const { A, B } = fixtures.members;
const [sune, , secondLayer, , unpublished] = fixtures.lessons;
const [beginner, cfop] = fixtures.paths;
const content = sune.revisions[0].content;
const guide = secondLayer.revisions[0].content;

const was = (name, fn) => test(`before · ${name}`, { skip: noBefore }, fn);
const now = (name, fn) => test(`after · ${name}`, fn);
const old = () => new before.LearnService(before.fixtures, ticking());
const fresh = () => new LearnService(fixtures, ticking());
const changed = (value, change) => { const copy = structuredClone(value); change(copy); return copy; };
const edited = (title) => changed(content, (c) => (c.texts.EN.title = title));
const fails = (fn, reason) => assert.throws(fn, (error) => (error.reason ?? error.message) === reason || assert.fail(error));
const read = (learn, extra) => learn.as(A).learnLesson({ id: sune.id, locale: "EN", ...extra });
const position = (path, step, extra) => ({
  operationId: op(), pathId: path.id, stepId: path.steps[step].id, expectedRevision: 0, lessonRevision: 1, moveIndex: 0, ...extra,
});
const mark = (extra) => ({ operationId: op(), lessonId: sune.id, expectedRevision: 0, ...extra });

/** The production cube model, which shares no code with this proposal. */
const cube = (...parts) => {
  const state = solved();
  for (const move of parts.filter(Boolean).flatMap(parse)) apply(state, move);
  return [..."URFDLB"].flatMap((side) => face(state, side)).join("");
};
const topIsYellow = (state) => state.startsWith("UUUUUUUUU");
/** The two lower rows of each side and the whole bottom. */
const lowerLayers = (state) => [[12, 18], [21, 36], [39, 45], [48, 54]].map(([from, to]) => state.slice(from, to)).join("");

// --- LEARN-R1 · Adjusted drill ------------------------------------------------

was("R1 the left-hand drill loses its U and starts from another state", () => {
  const lesson = old().as(A).learnLesson({ id: sune.id, locale: "EN" });
  const intent = before.drillIntent(lesson, { variantKey: "left-hand", moveIndex: 6, assisted: false, repetitions: 5, context: { kind: "CATALOG" } });
  const { algorithm, adjustment } = lesson.case.variants[1];
  assert.equal(adjustment, "U");
  assert.ok(!("adjustment" in intent) && !("goal" in intent));
  assert.notEqual(before.boundaries(lesson.case, lesson.case.variants[1])[0], intent.diagram.facelets);
  assert.ok(!topIsYellow(cube(intent.setup, algorithm))); // What the Timer would teach.
});

now("R1 both hands reach the Timer whole, checked by an independent cube", async () => {
  const lesson = read(fresh());
  for (const expected of fixtures.handoffs) {
    const { variantKey, setup, adjustment, goal, diagramFacelets, startFacelets, endFacelets } = expected;
    const { intent } = await rig(fresh()).start({ variantKey, moveIndex: 6 });
    assert.deepEqual(
      [intent.setup, intent.adjustment, intent.goal, intent.diagram.facelets, intent.startFacelets],
      [setup, adjustment, goal, diagramFacelets, startFacelets],
    );
    assert.deepEqual(intent.orientation, content.orientation);
    assert.deepEqual([intent.returnTo.variantKey, intent.returnTo.moveIndex], [variantKey, 6]);
    const { algorithm, moveCount } = lesson.case.variants.find(({ key }) => key === variantKey);
    assert.equal(moveCount, 7); // The adjustment is never a counted move.
    assert.equal(cube(setup), diagramFacelets);
    assert.equal(cube(setup, adjustment), startFacelets);
    assert.equal(cube(setup, adjustment, algorithm), endFacelets);
    assert.ok(topIsYellow(endFacelets));
    assert.equal(lowerLayers(endFacelets), lowerLayers(cube()));
    assert.equal(endFacelets === cube(), goal === "EXACT_SOLVED");
    if (adjustment) {
      assert.ok(!topIsYellow(cube(setup, algorithm))); // Forgotten.
      assert.ok(!topIsYellow(cube(setup, adjustment, adjustment, algorithm))); // Applied twice.
    }
  }
});

now("R1 a redelivered left-hand intent keeps one drill, equal times and the same setup", async () => {
  const device = rig(fresh());
  const { intent, issued } = await device.start({ variantKey: "left-hand", repetitions: null });
  for (let i = 0; i < 2; i++) assert.equal(device.book.accept(intent, issued, device.session).state, "OPEN");
  await device.book.save(intent.intentId, 1840, device.session);
  await device.book.save(intent.intentId, 1840, device.session);
  const rows = await device.book.history(device.session);
  assert.equal(new Set(rows.map((row) => row.presentationId)).size, 2);
  for (const row of rows) {
    assert.deepEqual([row.variantKey, row.setup, row.adjustment, row.goal, row.rawMs], ["left-hand", content.setup, "U", "LAST_LAYER_ORIENTED", 1840]);
    assert.deepEqual(row.orientation, content.orientation);
    assert.equal(cube(row.setup, row.adjustment), intent.startFacelets); // Once per repetition.
  }
  assert.deepEqual(Object.keys(regularIntent("333")), ["contract", "kind", "event"]);
});

// --- LEARN-R2 · Session and authorization -------------------------------------

was("R2 a lost session still returns the private post link", async () => {
  const learn = old();
  const lesson = learn.as(A).learnLesson({ id: sune.id, locale: "EN" });
  const { returnTo } = before.drillIntent(lesson, { variantKey: "right-hand", assisted: false, repetitions: 5, context: fromPost });
  const issued = { memberId: A, generation: 1 };
  const lost = async () => { throw Object.assign(new Error(), { code: "UNAUTHENTICATED" }); };
  const run = (reads) => before.returnFromTimer(returnTo, issued, { ...issued }, {
    online: () => true, lesson: async () => lesson, post: async () => ({ id: fixtures.post.id }), ...reads,
  });
  const byLesson = await run({ lesson: lost });
  assert.deepEqual([byLesson.screen, byLesson.post], ["LOCKED", { state: "AVAILABLE", postId: fixtures.post.id }]);
  const byPost = await run({ post: lost });
  assert.deepEqual([byPost.screen, byPost.post.state], ["LESSON", "UNKNOWN"]);
  learn.withdraw(sune.id, 1);
  assert.ok(before.drillIntent(lesson, { variantKey: "right-hand", assisted: false, repetitions: 5, context: fromPost }).intentId);
});

const lost = { status: 401, body: answer("access cookie expired").body };
const later = (value, first = () => {}) => async () => { await new Promise((done) => setTimeout(done, 5)); first(); return value; };

now("R2 losing the session in any read, in any order, closes the whole return", async () => {
  for (const context of [fromPost, fromPath])
    for (const failing of ["lesson", context.postId ? "post" : "path"])
      for (const slow of [true, false]) {
        const device = rig(fresh());
        const { intent, issued } = await device.start({ context });
        device[failing] = slow ? later(lost) : async () => lost;
        assert.deepEqual(await device.back(intent, issued), closed("LOCKED"), `${context.kind} ${failing} ${slow}`);
      }
  // The answer of a switched account is dropped, whichever read notices.
  for (const failing of ["lesson", "post"])
    for (const response of [lost, answer("post visible")]) {
      const device = rig(fresh());
      const { intent, issued } = await device.start({ context: fromPost });
      device[failing] = later(response, () => device.switchTo(B));
      assert.deepEqual(await device.back(intent, issued), closed("LEARN_HOME"));
      device.switchTo(A); // The same member again, in another generation.
      assert.deepEqual(await device.back(intent, issued), closed("LEARN_HOME"));
    }
});

now("R2 after one renewal the same generation may ask again", async () => {
  const device = rig(fresh());
  const { intent, issued } = await device.start({ context: fromPost });
  const { post } = device;
  device.post = async () => lost;
  assert.equal((await device.back(intent, issued)).screen, "LOCKED");
  device.post = post;
  const again = await device.back(intent, issued);
  assert.deepEqual([again.screen, again.destination.kind], ["LESSON", "POST"]);
});

now("R2 a drill is authorized when it starts, not when the lesson was opened", async () => {
  const learn = fresh();
  const device = rig(learn);
  const lesson = device.lesson;
  const refused = async (outcome, request) => {
    const result = await device.start(request);
    assert.deepEqual([result.outcome, result.intent], [outcome, null]);
  };
  device.lesson = async () => lost;
  await refused("LOCKED");
  device.lesson = async (...args) => { const value = await lesson(...args); device.switchTo(B); return value; };
  await refused("LEARN_HOME");
  device.switchTo(A);
  device.lesson = async () => { throw new Error("network"); };
  await refused("RETRY");
  // A withdrawal that lands while the answer travels still wins.
  device.lesson = async (...args) => { learn.withdraw(sune.id, 1); return lesson(...args); };
  await refused("WITHDRAWN");
  device.lesson = lesson;
  await refused("WITHDRAWN");
  learn.publish(sune.id, 2, edited("Sune, corrected"));
  await refused("CHANGED"); // The brief on screen was revision 1.
  assert.equal((await device.start({ revision: 2 })).outcome, "STARTED");
  device.session.mode = "LOCAL_ONLY";
  await refused("OFFLINE");
  device.session.mode = "LOCKED";
  await refused("LEARN_HOME");
  Object.assign(device.session, { mode: "ONLINE", until: device.now });
  await refused("LEARN_HOME"); // Locks at the exact end.
});

now("R2 the Timer takes an intent once, for its session and within the handoff", async () => {
  const device = rig(fresh());
  const { intent, issued } = await device.start();
  device.now += HANDOFF_MS + 1;
  assert.equal(device.book.accept(intent, issued, device.session).state, "REFUSED");
  device.now -= 1;
  device.switchTo(B);
  assert.equal(device.book.accept(intent, issued, device.session).state, "REFUSED");
  assert.equal(await device.book.save(intent.intentId, 1840, device.session), null);
});

now("R2 a drill in progress finishes offline and stops at lock, expiry and switch", async () => {
  const learn = fresh();
  for (const stop of [
    (device) => (device.session.mode = "LOCKED"),
    (device) => (device.now = device.session.until),
    (device) => device.switchTo(B),
    (device) => device.switchTo(A),
  ]) {
    const device = rig(learn);
    const { intent, issued } = await device.start({ context: fromPost });
    device.book.accept(intent, issued, device.session);
    device.session.mode = "LOCAL_ONLY";
    const row = await device.book.save(intent.intentId, 1840, device.session);
    assert.equal(row.memberId, A);
    assert.ok(!JSON.stringify(device.book.rows).includes(fixtures.post.id)); // Never durable.
    // The stop lands between the end of the solve and the write.
    device.book.disk = async () => stop(device);
    assert.equal(await device.book.save(intent.intentId, 1900, device.session), null);
    device.book.disk = async () => {};
    assert.equal(device.book.rows.length, 1);
    assert.equal(await device.book.save(intent.intentId, 1900, device.session), null);
    // Unlocking the same generation does not reopen the drill.
    Object.assign(device.session, { memberId: A, generation: issued.generation, mode: "ONLINE", until: device.now + 1000 });
    assert.equal(await device.book.save(intent.intentId, 1900, device.session), null);
    assert.equal(device.book.accept(intent, issued, device.session).state, "ENDED");
    assert.equal((await device.book.history(device.session)).length, 1);
    // A list that was being read when the account changed is dropped.
    device.book.disk = async () => device.switchTo(B);
    assert.equal(await device.book.history(device.session), null);
    device.book.disk = async () => {};
    assert.deepEqual(await device.book.history(device.session), []);
  }
});

// --- LEARN-R3 · Publication gate ----------------------------------------------

const incomplete = changed(content, (c) => {
  delete c.texts.EN.variants[0].label;
  delete c.texts.EN.variants[0].fingerTip;
  c.texts.EN.variants[0].groups[0] = { title: "", body: "" };
  c.diagram.kind = "UNKNOWN";
});
const untitled = changed(guide, (c) => (c.texts.PT_BR.sections[0] = { body: "No title" }));

was("R3 the gate publishes content that the SDL cannot carry", () => {
  const strip = (value) => changed(value, (c) => c.variants?.forEach((variant) => delete variant.startFacelets));
  const learn = old();
  before.checkRevision("CASE", strip(incomplete));
  before.checkRevision("GUIDE", untitled);
  learn.publish(sune.id, 2, strip(incomplete));
  const lesson = learn.as(A).learnLesson({ id: sune.id, locale: "EN" });
  assert.deepEqual([lesson.case.variants[0].label, lesson.case.diagram.kind], [undefined, "UNKNOWN"]);
});

/** Every place in a value, as [holder, key]. */
function* places(value) {
  if (value === null || typeof value !== "object") return;
  for (const key of Object.keys(value)) {
    yield [value, key];
    yield* places(value[key]);
  }
}
const locate = (value, index) => [...places(value)][index];

now("R3 no key can be missing, blank, null by accident or unknown", () => {
  assert.throws(() => checkRevision("CASE", incomplete), /SHAPE/);
  assert.throws(() => checkRevision("GUIDE", untitled), /SHAPE content\.texts\.PT_BR\.sections\.0/);
  for (const [kind, value] of [["CASE", content], ["GUIDE", guide]]) {
    checkRevision(kind, value);
    const total = [...places(value)].length;
    for (let i = 0; i < total; i++) {
      const [holder, key] = locate(value, i);
      const at = `${kind} ${key} #${i}`;
      const broken = (change) => changed(value, (copy) => change(...locate(copy, i)));
      if (!Array.isArray(holder)) assert.throws(() => checkRevision(kind, broken((h, k) => delete h[k])), `${at} missing`);
      if (typeof holder[key] === "string") assert.throws(() => checkRevision(kind, broken((h, k) => (h[k] = " "))), `${at} blank`);
      if (!["adjustment", "fingerTip", "algorithm"].includes(key) && holder[key] !== null)
        assert.throws(() => checkRevision(kind, broken((h, k) => (h[k] = null))), `${at} null`);
      if (holder[key] && typeof holder[key] === "object" && !Array.isArray(holder[key]))
        assert.throws(() => checkRevision(kind, broken((h, k) => (h[k].extra = 1))), `${at} unknown`);
    }
  }
  assert.throws(() => checkRevision("CASE", changed(content, (c) => (c.variants[0].algorithm = null))));
  assert.throws(() => checkRevision("CASE", changed(content, (c) => (c.variants[1].startFacelets = c.diagram.facelets))), { message: "START" });
  // LAST_LAYER promises intact lower layers.
  const cross = changed(content, (c) => {
    c.setup = "R";
    c.diagram.facelets = cube("R");
    c.variants = [{ ...c.variants[0], algorithm: "R'", startFacelets: cube("R"), groups: [[1, 1]] }];
    for (const locale of Object.values(c.texts)) locale.variants = [{ ...locale.variants[0], groups: [locale.variants[0].groups[0]] }];
  });
  assert.throws(() => checkRevision("CASE", cross), { message: "DIAGRAM" });
  checkRevision("CASE", changed(cross, (c) => (c.diagram.kind = "FULL_CUBE")));
});

now("R3 fixtures, lessons and paths go through the same gate", () => {
  for (const change of [
    (f) => (f.lessons[0].revisions[0].content = incomplete),
    (f) => (f.lessons[0].category = "OTHER"),
    (f) => (f.lessons[1].slug = f.lessons[0].slug),
    (f) => delete f.paths[0].texts.EN.title,
    (f) => (f.paths[0].texts.PT_BR = null),
    (f) => (f.paths[0].steps[0].titles.EN = " "),
    (f) => delete f.paths[0].steps[0].titles.PT_BR,
    (f) => (f.paths[0].steps = []),
    (f) => (f.paths[0].steps[0].minutes = 0),
    (f) => (f.paths[0].steps[1].id = f.paths[0].steps[0].id),
    (f) => (f.paths[0].steps[0].lessonId = unpublished.id),
  ]) assert.throws(() => new LearnService(changed(fixtures, change)));
  assert.doesNotThrow(fresh);
});

// --- LEARN-R4 · Identity of what was published --------------------------------

was("R4 a path can show a lesson that was never published", () => {
  const learn = new before.LearnService(changed(before.fixtures, (f) => (f.paths[0].steps[0].lessonId = unpublished.id)), ticking());
  const [step] = learn.as(A).learnPath({ id: beginner.id, locale: "EN" }).steps;
  assert.deepEqual([step.lessonId, step.availability], [unpublished.id, "WITHDRAWN"]);
});

now("R4 a step keeps its lesson, and leaving the path keeps its history", () => {
  const learn = fresh();
  const a = learn.as(A);
  const view = () => a.learnPath({ id: cfop.id, locale: "EN" });
  const revise = (steps) => learn.publishPath(cfop.id, learn.db.paths.get(cfop.id).revisions.length + 1, { texts: cfop.texts, steps });
  fails(() => revise([{ ...cfop.steps[1], lessonId: secondLayer.id }]), "STEP_IDENTITY");
  fails(() => learn.publishPath(beginner.id, 2, { texts: beginner.texts, steps: [cfop.steps[1]] }), "STEP_IDENTITY");
  fails(() => revise([{ ...cfop.steps[1], id: "82000000-0000-4000-8000-000000000099", lessonId: unpublished.id }]), "STEP_LESSON");

  const save = { input: position(cfop, 1, { variantKey: "right-hand", moveIndex: 3 }) };
  const done = { input: { operationId: op(), pathId: cfop.id, stepId: cfop.steps[1].id, expectedRevision: 1, done: true } };
  a.saveLearnPosition(save);
  a.setLearnStepDone(done);
  revise(cfop.steps.filter((step) => step !== cfop.steps[1]));
  // Not counted, not resumed, not next. The stored row stays.
  assert.deepEqual([view().viewer.doneSteps, view().viewer.position, view().viewer.nextStepId], [0, null, cfop.steps[0].id]);
  assert.equal(a.learnResume({ locale: "EN" }), null);
  // A lost reply still replays. A new write to that step has no target.
  assert.deepEqual([a.setLearnStepDone(done).appliedRevision, a.saveLearnPosition(save).appliedRevision], [2, 1]);
  assert.throws(() => a.setLearnStepDone({ input: { ...done.input, operationId: op(), expectedRevision: 2 } }), { code: "NOT_FOUND" });
  revise(cfop.steps);
  assert.deepEqual([view().viewer.doneSteps, view().viewer.position.moveIndex], [1, 3]);
});

// --- LEARN-R5 · Writes --------------------------------------------------------

was("R5 omitted and null inputs diverge, and a path accepts an old pin", () => {
  const learn = old();
  const a = learn.as(A);
  const input = position(beginner, 0);
  fails(() => a.saveLearnPosition({ input }), "INVALID_POSITION");
  a.saveLearnPosition({ input: { ...input, variantKey: null } });
  a.setLearnMark({ input: mark({ mark: "LEARNED" }) });
  const strip = changed(edited("r2"), (c) => c.variants.forEach((variant) => delete variant.startFacelets));
  learn.publish(sune.id, 2, strip);
  learn.withdraw(sune.id, 2);
  fails(() => a.setLearnMark({ input: mark({ expectedRevision: 1 }) }), "LESSON_WITHDRAWN");
  a.setLearnMark({ input: mark({ expectedRevision: 1, mark: null }) });
  const { progress } = a.saveLearnPosition({ input: position(cfop, 1, { variantKey: "right-hand" }) });
  assert.equal(progress.position.availability, "WITHDRAWN");
  fails(() => a.setLearnStepDone({ input: { operationId: op(), pathId: cfop.id, stepId: cfop.steps[1].id, expectedRevision: 1, done: true } }), "LESSON_WITHDRAWN");
});

now("R5 omitted and null are one input and one receipt", () => {
  for (const flip of [false, true]) {
    const learn = fresh();
    const a = learn.as(A);
    const pair = (input, key) => {
      const both = [input, { ...input, [key]: null }];
      return flip ? both.reverse() : both;
    };
    const [save, sameSave] = pair(position(beginner, 0), "variantKey");
    const reply = a.saveLearnPosition({ input: save });
    assert.deepEqual(a.saveLearnPosition({ input: sameSave }), reply);
    a.setLearnMark({ input: mark({ mark: "LEARNED" }) });
    learn.withdraw(sune.id, 1);
    const [clear, sameClear] = pair(mark({ expectedRevision: 1 }), "mark");
    assert.equal(a.setLearnMark({ input: clear }).viewer.mark, null);
    assert.equal(a.setLearnMark({ input: sameClear }).appliedRevision, 2);
    fails(() => a.setLearnMark({ input: { ...clear, mark: "LEARNED" } }), "ID_REUSED");
  }
  const { learnAlgorithms } = fresh().as(A);
  assert.deepEqual(learnAlgorithms({ locale: "EN", first: null, search: null }), learnAlgorithms({ locale: "EN" }));
});

now("R5 a path follows the current revision on save, resume and return", async () => {
  const learn = fresh();
  const a = learn.as(A);
  const device = rig(learn);
  const starts = {};
  for (const context of [{ kind: "CATALOG" }, fromPath, fromPost]) starts[context.kind] = await device.start({ context, moveIndex: 6, variantKey: "left-hand" });
  a.saveLearnPosition({ input: position(cfop, 1, { variantKey: "left-hand", moveIndex: 6 }) });
  const returned = async (kind) => {
    const { screen, lesson, variantKey, moveIndex, contentChanged, destination } = await device.back(starts[kind].intent, starts[kind].issued);
    return [screen, lesson.revision, variantKey, moveIndex, contentChanged, destination.kind];
  };
  const save = (lessonRevision) => a.saveLearnPosition({ input: position(cfop, 1, { expectedRevision: 1, lessonRevision, variantKey: "left-hand" }) });

  assert.deepEqual(await returned("PATH"), ["LESSON", 1, "left-hand", 6, false, "PATH"]);
  learn.publish(sune.id, 2, edited("r2"));
  const { position: resumed } = a.learnResume({ locale: "EN" });
  assert.deepEqual([resumed.lessonRevision, resumed.variantKey, resumed.moveIndex], [2, "right-hand", 0]);
  assert.deepEqual(await returned("PATH"), ["LESSON", 2, "right-hand", 0, true, "PATH"]);
  assert.deepEqual(await returned("CATALOG"), ["LESSON", 2, "right-hand", 0, true, "ALGORITHMS"]);
  assert.deepEqual(await returned("POST"), ["LESSON", 1, "left-hand", 6, false, "POST"]); // The post pinned it.
  fails(() => save(1), "LESSON_CHANGED");

  learn.withdraw(sune.id, 2);
  // Revision 1 still opens from the post, and is still no target for a path.
  assert.equal(read(learn, { revision: 1 }).__typename, "LearnLesson");
  fails(() => save(1), "LESSON_WITHDRAWN");
  fails(() => a.setLearnStepDone({ input: { operationId: op(), pathId: cfop.id, stepId: cfop.steps[1].id, expectedRevision: 1, done: true } }), "LESSON_WITHDRAWN");
  assert.equal(a.learnPath({ id: cfop.id, locale: "EN" }).viewer.revision, 1);
  const [screen, , variantKey, , , destination] = await returned("PATH");
  assert.deepEqual([screen, variantKey, destination], ["WITHDRAWN", null, "PATH"]);
});

now("R5 the way back to a path names what still exists", async () => {
  const learn = fresh();
  const device = rig(learn);
  const { intent, issued } = await device.start({ context: fromPath });
  const destination = async () => (await device.back(intent, issued)).destination;
  assert.deepEqual(await destination(), fromPath);
  learn.publishPath(cfop.id, 2, { texts: cfop.texts, steps: [cfop.steps[0]] });
  assert.deepEqual(await destination(), { ...fromPath, stepId: null });
  const { path } = device;
  device.path = async () => { throw new Error("network"); };
  assert.deepEqual(await destination(), fromPath); // Public, so a failure hides nothing.
  device.path = async (...args) => ({ ...(await path(...args)), body: { data: { learnPath: null }, errors: [{ message: "not found", path: ["learnPath"], extensions: { code: "NOT_FOUND" } }] } });
  assert.deepEqual(await destination(), { kind: "PATHS" });
});

now("R5 a stale write says where the revision travels", () => {
  const a = fresh().as(A);
  a.saveLearnPosition({ input: position(beginner, 0) });
  a.saveLearnPosition({ input: position(beginner, 0, { expectedRevision: 1 }) });
  const [{ extensions }] = fixtures.staleRevision.errors;
  assert.throws(() => a.saveLearnPosition({ input: position(beginner, 0) }), (error) => {
    assert.deepEqual(error.extensions, extensions);
    return true;
  });
});

// --- LEARN-R6 and R7 ----------------------------------------------------------

now("R6 only the UUID identifies a lesson outside a slug lookup", () => {
  const learn = fresh();
  assert.equal(learn.reviewed(sune.id, 1), true);
  assert.equal(learn.reviewed(sune.slug, 1), false); // A legacy slug on a post shows no lesson.
  fails(() => read(learn, { id: sune.slug }), "INVALID_ID");
  assert.equal(learn.as(A).learnLesson({ slug: sune.slug, locale: "EN" }).id, sune.id);
});

now("R7 equal save times and alternate notation have one answer", () => {
  const still = new LearnService(fixtures, () => "2026-12-23T12:00:00Z").as(A);
  still.saveLearnPosition({ input: position(cfop, 0) });
  still.saveLearnPosition({ input: position(beginner, 0) });
  assert.equal(still.learnResume({ locale: "EN" }).path.id, beginner.id);
  const find = (search) => still.learnAlgorithms({ locale: "EN", search }).nodes.map((node) => [node.number, node.variantKey, node.adjustment]);
  assert.deepEqual(find("L' U2 L U L' U L"), [[27, "left-hand", "U"]]);
  assert.deepEqual(find("oll 27"), [[27, "right-hand", null]]);
});
