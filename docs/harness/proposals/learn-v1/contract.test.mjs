// Run from the repository root:
//   node --test docs/harness/proposals/learn-v1/contract.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  LearnService, boundaries, checkRevision, facelets, parseMoves, reaches, readAnswer, regularIntent,
} from "./reference.mjs";
import { answer, closed, fromPath, fromPost, json, op, rig, text, ticking } from "./support.mjs";

const fixtures = json("./fixtures.json");
const reviewed = json("../../../architecture/fixtures/sune-facelets.json");
const training = json("../../training-v1/examples.json");
const { A, B } = fixtures.members;
const [sune, antiSune, secondLayer, , unpublished] = fixtures.lessons;
const [beginner, cfop] = fixtures.paths;
const content = sune.revisions[0].content;

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

/** A service whose clock moves one second per reading. */
function setup() {
  const learn = new LearnService(fixtures, ticking());
  return { learn, a: learn.as(A), b: learn.as(B) };
}
const rejects = (fn, code, reason) =>
  assert.throws(fn, (error) => {
    assert.deepEqual([error.code, error.reason], [code, reason]);
    return true;
  });
const open = (api, lesson, extra) => api.learnLesson({ id: lesson.id, locale: "PT_BR", ...extra });
const position = (path, step, extra) => ({
  input: {
    operationId: op(), pathId: path.id, stepId: path.steps[step].id, expectedRevision: 0,
    lessonRevision: 1, variantKey: null, moveIndex: 0, ...extra,
  },
});
const done = (path, step, expectedRevision, value = true) => ({
  input: { operationId: op(), pathId: path.id, stepId: path.steps[step].id, expectedRevision, done: value },
});
const everything = (learn) => structuredClone(learn.db);

// --- SDL conformance --------------------------------------------------------

/** Reads the small SDL subset the proposal uses. */
function parseSchema(source) {
  const types = {};
  const roots = {};
  const clean = source.replace(/#.*$/gm, "").replace(/"[^"\n]*"/g, "");
  for (const [, extend, kind, name, body] of clean.matchAll(/(extend )?(type|input|enum) (\w+) \{([^}]*)\}/g)) {
    const fields = Object.fromEntries(
      [...body.matchAll(/^ {2}(\w+)(\(.*\))?(?:: ([\w[\]!]+))?/gm)].map(([, field, args, type]) => [field, { args, type }]),
    );
    if (extend) Object.assign(roots, fields);
    else types[name] = { kind, fields };
  }
  for (const [, name, members] of clean.matchAll(/union (\w+) = (.*)$/gm))
    types[name] = { kind: "union", members: members.trim().split(" | ") };
  types.PageInfo = { kind: "type", fields: { endCursor: { type: "String" }, hasNextPage: { type: "Boolean!" } } };
  return { types, roots };
}
const schema = parseSchema(text("./schema.graphql"));

/** Same keys, same nullability, same enum values. Extra keys fail too. */
function conforms(type, value, at = type) {
  if (type.endsWith("!")) {
    assert.notEqual(value ?? null, null, `${at} is null`);
    return conforms(type.slice(0, -1), value, at);
  }
  assert.notEqual(value, undefined, `${at} is missing`);
  if (value === null) return;
  if (type.startsWith("[")) return value.forEach((item, i) => conforms(type.slice(1, -1), item, `${at}[${i}]`));
  const scalar = { ID: "string", String: "string", DateTime: "string", Boolean: "boolean", Int: "number" }[type];
  if (scalar) return assert.equal(typeof value, scalar, at);
  const definition = schema.types[type];
  assert.ok(definition, `unknown type ${type}`);
  if (definition.kind === "enum") return assert.ok(value in definition.fields, `${at}: ${value}`);
  if (definition.kind === "union") {
    const { __typename, ...rest } = value;
    assert.ok(definition.members.includes(__typename), `${at}: ${__typename}`);
    return conforms(__typename, rest, at);
  }
  assert.deepEqual(Object.keys(value).sort(), Object.keys(definition.fields).sort(), at);
  for (const [field, { type: child }] of Object.entries(definition.fields)) conforms(child, value[field], `${at}.${field}`);
}

test("every response and input matches the proposed SDL", () => {
  const { learn, a } = setup();
  const run = (field, args) => {
    const result = a[field](args);
    conforms(schema.roots[field].type, result, field);
    if (args.input) conforms(schema.roots[field].args.match(/input: (\w+)!/)[1], args.input);
    return result;
  };
  for (const locale of ["PT_BR", "EN"]) {
    run("learnLesson", { id: sune.id, locale });
    run("learnLesson", { slug: secondLayer.slug, locale });
    run("learnAlgorithms", { locale });
    run("learnPaths", { locale });
    run("learnPath", { id: cfop.id, locale });
  }
  assert.equal(run("learnResume", { locale: "EN" }), null);
  run("saveLearnPosition", position(cfop, 1, { variantKey: "right-hand", moveIndex: 3 }));
  run("setLearnStepDone", done(cfop, 1, 1));
  run("setLearnMark", { input: { operationId: op(), lessonId: sune.id, expectedRevision: 0, mark: "LEARNING" } });
  run("learnResume", { locale: "EN" });
  learn.withdraw(sune.id, 1);
  run("learnLesson", { id: sune.id, locale: "EN" });
  run("learnPath", { id: cfop.id, locale: "EN" });
  run("learnResume", { locale: "EN" });
  assert.equal(Object.keys(schema.roots).length, 8);
  // No field, argument or input names a member or a post.
  const names = JSON.stringify([schema.roots, schema.types]).match(/[a-z]+|[A-Z][a-z]*/g);
  for (const word of ["member", "owner", "post"])
    assert.ok(!names.some((name) => name.toLowerCase() === word), word);
});

// --- Content ----------------------------------------------------------------

test("fixtures separate stable UUIDs, slugs and revisions", () => {
  const rows = [...fixtures.lessons, ...fixtures.paths, ...fixtures.paths.flatMap((path) => path.steps)];
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
  for (const { id } of rows) assert.match(id, uuid);
  for (const { slug } of [...fixtures.lessons, ...fixtures.paths]) assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  for (const path of fixtures.paths)
    for (const step of path.steps) assert.ok(fixtures.lessons.find((lesson) => lesson.id === step.lessonId).currentRevision);
  // The post holds the UUID, which the WEB4 draft store requires.
  assert.deepEqual(fixtures.post.lesson, { lessonId: sune.id, revision: 1 });
  assert.equal(sune.slug, reviewed.caseId);
});

test("the publication gate refuses wrong, unsafe or incomplete revisions", () => {
  const breaks = (reason, change, kind = "CASE") => {
    const copy = structuredClone(kind === "CASE" ? content : secondLayer.revisions[0].content);
    change(copy);
    assert.throws(() => checkRevision(kind, copy), { message: reason });
  };
  breaks("GOAL", (c) => (c.variants[0].algorithm = "R U R' U R U R'"));
  breaks("START", (c) => (c.variants[1].adjustment = null));
  breaks("GOAL", (c) => Object.assign(c.variants[1], { adjustment: null, startFacelets: c.diagram.facelets }));
  breaks("GOAL", (c) => (c.variants[1].goal = "EXACT_SOLVED"));
  breaks("DIAGRAM", (c) => (c.diagram.facelets = antiSune.revisions[0].content.diagram.facelets));
  breaks("GROUPS", (c) => (c.variants[0].groups = [[1, 3], [5, 7]]));
  breaks("SHAPE content.orientation.frontColor", (c) => (c.orientation.frontColor = "GREEN"));
  breaks("SHAPE content.texts.EN", (c) => delete c.texts.EN);
  breaks("SHAPE content.texts.EN.variants", (c) => c.texts.EN.variants.pop());
  breaks("SHAPE content.texts.EN.sections", (c) => c.texts.EN.sections.pop(), "GUIDE");
  for (const notation of ["(R U)99", "R  U", "x R", "M2", "R3", "<b>R</b>", "", Array(41).fill("R").join(" ")])
    breaks("SHAPE content.variants.0.algorithm", (c) => (c.variants[0].algorithm = notation));
});

test("published content is immutable and a correction is a new revision", () => {
  const { learn, a } = setup();
  const fixed = structuredClone(content);
  fixed.texts.EN.summary = "Orient the four corners of the last layer.";
  assert.throws(() => learn.publish(sune.id, 1, fixed), { message: "IMMUTABLE_REVISION" });
  learn.publish(sune.id, 1, content); // An identical publication changes nothing.
  assert.throws(() => learn.publish(sune.id, 3, fixed), { message: "REVISION_ORDER" });
  learn.publish(sune.id, 2, fixed);
  const pinned = open(a, sune, { revision: 1, locale: "EN" });
  assert.deepEqual([pinned.revision, pinned.currentRevision], [1, 2]);
  assert.equal(pinned.summary, content.texts.EN.summary);
  assert.equal(open(a, sune, { locale: "EN" }).summary, fixed.texts.EN.summary);
});

// --- LEARN-01 to LEARN-06 ---------------------------------------------------

test("LEARN-01 a tagged post opens one reviewed case in both languages", () => {
  const { a } = setup();
  const { lessonId: id, revision } = fixtures.post.lesson;
  const [pt, en] = ["PT_BR", "EN"].map((locale) => a.learnLesson({ id, revision, locale }));
  assert.deepEqual([pt.locale, en.locale], ["PT_BR", "EN"]);
  const puzzle = ({ case: c }) => ({
    setup: c.setup, orientation: c.orientation, facelets: c.diagram.facelets,
    variants: c.variants.map(({ key, adjustment, startFacelets, algorithm, goal, groups }) =>
      ({ key, adjustment, startFacelets, algorithm, goal, groups: groups.map(({ from, to }) => [from, to]) })),
  });
  assert.deepEqual(puzzle(pt), puzzle(en));
  assert.deepEqual([pt.case.setup, pt.case.variants[0].algorithm], [reviewed.setup, reviewed.solution]);
  assert.notEqual(pt.case.recognition, en.case.recognition);
  assert.ok(pt.case.grip && en.case.grip && pt.case.grip !== en.case.grip);
});

test("LEARN-02 all 54 facelets match at eight boundaries, forward and back", () => {
  const { a } = setup();
  const lessonCase = open(a, sune).case;
  const [right, left] = lessonCase.variants;
  const expected = reviewed.states.map((state) => [..."URFDLB"].map((face) => state[face]).join(""));
  assert.equal(right.moveCount, 7);
  assert.equal(parseMoves(right.algorithm)[5], "U2");
  assert.deepEqual(boundaries(lessonCase, right), expected);
  // Backwards from the end, each inverse lands on the previous boundary.
  const inverse = (move) => (move.endsWith("2") ? move : move.endsWith("'") ? move[0] : `${move}'`);
  const moves = [...parseMoves(lessonCase.setup), ...parseMoves(right.algorithm)];
  for (let step = 7; step > 0; step--) {
    moves.push(inverse(parseMoves(right.algorithm)[step - 1]));
    assert.equal(facelets(moves), expected[step - 1], `back to ${step - 1}`);
  }
  // The left-hand algorithm of Atlas L11 needs its U first and leaves a PLL.
  const end = boundaries(lessonCase, left).at(-1);
  assert.deepEqual([left.adjustment, left.moveCount], ["U", 7]);
  assert.ok(reaches("LAST_LAYER_ORIENTED", end));
  assert.ok(!reaches("EXACT_SOLVED", end));
});

test("LEARN-03 view, theme and speed are not lesson data or progress", () => {
  const { learn, a } = setup();
  const lesson = open(a, sune);
  assert.doesNotMatch(JSON.stringify(schema.types), /camera|theme|speed|tempo|zoom/i);
  a.saveLearnPosition(position(cfop, 1, { variantKey: "right-hand", moveIndex: 3 }));
  const before = everything(learn);
  // Changing the language reads again and keeps revision and step.
  const [pt, en] = ["PT_BR", "EN"].map((locale) => a.learnResume({ locale }));
  assert.deepEqual(pt.position, en.position);
  assert.equal(open(a, sune, { locale: "EN" }).case.diagram.facelets, lesson.case.diagram.facelets);
  assert.deepEqual(everything(learn), before);
});

test("LEARN-04 text and diagrams alone are enough to read and to practice", async () => {
  const { learn, a } = setup();
  // Through JSON, so nothing depends on code, images or a renderer.
  const lesson = JSON.parse(JSON.stringify(open(a, sune)));
  for (const variant of lesson.case.variants) {
    const drawings = boundaries(lesson.case, variant);
    assert.equal(drawings.length, variant.moveCount + 1);
    assert.equal(drawings[0], variant.startFacelets);
    assert.equal(variant.groups.at(-1).to, variant.moveCount);
  }
  assert.ok(lesson.case.diagram.alt);
  assert.doesNotMatch(JSON.stringify(lesson), /https?:|<\w/);
  const { intent } = await rig(learn).start();
  assert.equal(intent.setup, lesson.case.setup);
});

// --- Practice, on one device ------------------------------------------------

test("LEARN-05 repeated drills never reach regular history", async () => {
  const { learn, a } = setup();
  const lesson = open(a, sune);
  const before = everything(learn);
  const device = rig(learn);
  const { intent, issued } = await device.start({ assisted: true, repetitions: 5 });
  // A double tap delivers the same intent twice.
  for (let i = 0; i < 2; i++) assert.equal(device.book.accept(intent, issued, device.session).state, "OPEN");
  for (const ms of [1900, 1840, 1840, 1700, 1520]) assert.ok(await device.book.save(intent.intentId, ms, device.session));
  // Five were asked for. The sixth and a late redelivery change nothing.
  assert.equal(await device.book.save(intent.intentId, 1500, device.session), null);
  assert.equal(device.book.accept(intent, issued, device.session).state, "ENDED");
  const drills = await device.book.history(device.session);
  assert.equal(drills.length, 5); // Equal times stay separate.
  assert.equal(new Set(drills.map((drill) => drill.presentationId)).size, 5);
  assert.ok(drills.every((drill) => drill.setup === lesson.case.setup && drill.assisted && drill.revision === 1));

  // Regular timing says only which event. The Timer makes its own scramble.
  assert.deepEqual(regularIntent("333"), { contract: "learn-v1", kind: "REGULAR", event: "333" });
  // training-v1 has no key for a lesson, so a drill cannot be disguised as one.
  assert.doesNotMatch(JSON.stringify(training.initial), /lesson|variant|drill/i);
  assert.deepEqual(everything(learn), before);
});

test("LEARN-06 a lesson withdrawn while offline closes on return and keeps drills", async () => {
  const { learn, a } = setup();
  const device = rig(learn);
  const { intent, issued } = await device.start();
  device.book.accept(intent, issued, device.session);
  device.session.mode = "LOCAL_ONLY";
  assert.ok(await device.book.save(intent.intentId, 1840, device.session));
  learn.withdraw(sune.id, 1);
  assert.deepEqual(await device.back(intent, issued), closed("OFFLINE"));
  assert.equal((await device.start()).outcome, "OFFLINE");
  device.session.mode = "ONLINE";
  const result = await device.back(intent, issued);
  assert.equal(result.screen, "WITHDRAWN");
  assert.equal(result.lesson.category, "OLL");
  // Nothing of the case itself is in the answer.
  for (const secret of [content.setup, content.variants[0].algorithm, content.texts.PT_BR.title, content.diagram.facelets])
    assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal((await device.book.history(device.session)).length, 1);
  assert.equal((await device.start()).outcome, "WITHDRAWN");
  // The feed stops offering it, and Algorithms no longer lists it.
  assert.equal(learn.reviewed(sune.id, 1), false);
  assert.deepEqual(a.learnAlgorithms({ locale: "EN" }).nodes.map((n) => n.id), [antiSune.id]);
});

test("LEARN-06 a revoked post drops only its link", async () => {
  const { learn } = setup();
  const device = rig(learn);
  const { intent, issued } = await device.start({ context: fromPost });
  const back = async () => {
    const { screen, variantKey, moveIndex, postState, destination } = await device.back(intent, issued);
    assert.deepEqual([screen, variantKey, moveIndex], ["LESSON", "right-hand", 3]);
    return [postState, destination];
  };
  assert.deepEqual(await back(), ["AVAILABLE", { kind: "POST", postId: fixtures.post.id }]);
  device.post = async () => answer("post revoked, deleted or missing");
  assert.deepEqual(await back(), ["UNAVAILABLE", { kind: "ALGORITHMS" }]);
  // A failure is not a revocation: no link, and no claim either.
  device.post = async () => answer("outage inside GraphQL");
  assert.deepEqual(await back(), ["UNKNOWN", { kind: "ALGORITHMS" }]);
  // An independent lesson never asks about a post.
  device.post = () => assert.fail("no post to check");
  const own = await device.start({ context: fromPath });
  const result = await device.back(own.intent, own.issued);
  assert.deepEqual([result.screen, result.postState, result.destination], ["LESSON", null, fromPath]);
});

test("each recorded HTTP answer has one reading", () => {
  for (const { name, field, id, reads, ...response } of fixtures.answers)
    assert.equal(readAnswer(field, id, response).state, reads, name);
  assert.equal(readAnswer("post", fixtures.post.id, undefined).state, "FAILED");
});

// --- Two tabs and private progress ------------------------------------------

test("looking up Sune writes nothing and returns to the same beginner lesson", () => {
  const { learn, a } = setup();
  a.saveLearnPosition(position(beginner, 0));
  const path = () => a.learnPath({ id: beginner.id, locale: "PT_BR" });
  const [paused, before] = [path(), everything(learn)];
  const { nodes } = a.learnAlgorithms({ locale: "PT_BR", category: "OLL", search: "sune" });
  assert.deepEqual(nodes.map((n) => n.title), ["Anti-Sune", "Sune"]);
  const card = nodes[1];
  assert.deepEqual([card.algorithm, card.moveCount, card.diagram.facelets.length], [reviewed.solution, 7, 54]);
  const looked = open(a, sune);
  // The guided step and the lookup resolve to one lesson and one revision.
  const step = path().steps[1];
  assert.deepEqual([card.id, card.revision], [step.lessonId, looked.revision]);
  assert.deepEqual(everything(learn), before);
  assert.deepEqual(path(), paused);
  assert.deepEqual(looked.viewer, { mark: null, revision: 0 });
  assert.equal(a.learnResume({ locale: "PT_BR" }).stepTitle, "Segunda camada");
});

test("Algorithms needs no path, finds notation and pages with a bound cursor", () => {
  const { a, b } = setup();
  const find = (search, locale = "PT_BR") => a.learnAlgorithms({ locale, search }).nodes.map((n) => n.number);
  assert.deepEqual(find(null), [26, 27]);
  assert.deepEqual([find("oll 27"), find("R U R′ U R U2 R′"), find("ruR'uRu2"), find("  SÜNE ")], [[27], [27], [27], [26, 27]]);
  assert.deepEqual([find("segunda"), find("pi")], [[], []]); // A guide and an unpublished case.
  const page = { locale: "EN", first: 1 };
  const one = a.learnAlgorithms(page);
  const two = a.learnAlgorithms({ ...page, after: one.pageInfo.endCursor });
  assert.deepEqual([one.nodes[0].number, one.pageInfo.hasNextPage], [26, true]);
  assert.deepEqual([two.nodes[0].number, two.pageInfo.hasNextPage], [27, false]);
  const after = one.pageInfo.endCursor;
  rejects(() => b.learnAlgorithms({ ...page, after }), "BAD_USER_INPUT", "INVALID_CURSOR");
  rejects(() => a.learnAlgorithms({ ...page, after, category: "PLL" }), "BAD_USER_INPUT", "INVALID_CURSOR");
  rejects(() => a.learnAlgorithms({ ...page, first: 51 }), "BAD_USER_INPUT", "INVALID_PAGE");
  rejects(() => a.learnAlgorithms({ ...page, search: "R".repeat(81) }), "BAD_USER_INPUT", "INVALID_SEARCH");
  assert.ok(a.learnPaths({ locale: "EN" }).every((path) => !path.started));
});

test("only a deliberate write starts a path, and done, position and mark are independent", () => {
  const { a } = setup();
  const view = () => a.learnPath({ id: cfop.id, locale: "EN" });
  assert.equal(view().viewer, null);
  a.saveLearnPosition(position(cfop, 1, { variantKey: "right-hand", moveIndex: 7 }));
  assert.deepEqual([view().viewer.doneSteps, view().viewer.nextStepId], [0, cfop.steps[0].id]);
  const { progress } = a.setLearnStepDone(done(cfop, 1, 1));
  assert.deepEqual([progress.doneSteps, progress.revision, progress.position.moveIndex], [1, 2, 7]);
  // Sune is also in the beginner path, whose step stays open.
  assert.equal(a.learnPath({ id: beginner.id, locale: "EN" }).steps[1].done, false);
  assert.equal(open(a, sune).viewer.mark, null);
  a.setLearnMark({ input: { operationId: op(), lessonId: sune.id, expectedRevision: 0, mark: "LEARNED" } });
  assert.equal(view().viewer.doneSteps, 1);
  a.setLearnStepDone(done(cfop, 0, 2));
  assert.equal(a.setLearnStepDone(done(cfop, 2, 3)).progress.completed, true);
  assert.equal(a.setLearnStepDone(done(cfop, 2, 4, false)).progress.completed, false);
});

test("a position outside the lesson is refused", () => {
  const { a } = setup();
  const save = (step, extra) => () => a.saveLearnPosition(position(cfop, step, extra));
  rejects(save(1, { variantKey: "right-hand", moveIndex: 8 }), "BAD_USER_INPUT", "INVALID_POSITION");
  rejects(save(1, { variantKey: "other" }), "BAD_USER_INPUT", "INVALID_POSITION");
  rejects(save(0, { variantKey: "right-hand" }), "BAD_USER_INPUT", "INVALID_POSITION");
  rejects(save(0, { moveIndex: 1 }), "BAD_USER_INPUT", "INVALID_POSITION");
  rejects(save(0, { lessonRevision: 9 }), "NOT_FOUND", undefined);
  rejects(save(0, { stepId: beginner.steps[0].id }), "NOT_FOUND", undefined);
  assert.equal(a.learnPath({ id: cfop.id, locale: "EN" }).viewer, null);
});

test("a lost reply is replayed once, and a reused ID or stale device conflicts", () => {
  const { learn, a } = setup();
  const first = position(cfop, 1, { variantKey: "right-hand", moveIndex: 3 });
  const reply = a.saveLearnPosition(first);
  const before = everything(learn);
  assert.deepEqual(a.saveLearnPosition(first), reply);
  assert.deepEqual(a.saveLearnPosition(first), reply);
  assert.deepEqual(everything(learn), before);
  rejects(() => a.saveLearnPosition({ input: { ...first.input, moveIndex: 4 } }), "CONFLICT", "ID_REUSED");
  rejects(() => a.setLearnStepDone({ input: { ...done(cfop, 1, 1).input, operationId: first.input.operationId } }), "CONFLICT", "ID_REUSED");

  // A second device still at revision 0 cannot rewind the first.
  assert.throws(() => a.saveLearnPosition(position(cfop, 0)), { code: "CONFLICT", reason: "STALE_REVISION", currentRevision: 1 });
  a.setLearnStepDone(done(cfop, 1, 1));
  // A late replay keeps its own revision and shows the current state.
  const late = a.saveLearnPosition(first);
  assert.deepEqual([late.appliedRevision, late.progress.revision, late.progress.doneSteps], [1, 2, 1]);
  // Once the receipt is purged, the old command still cannot apply twice.
  learn.db.receipts.clear();
  rejects(() => a.saveLearnPosition(first), "CONFLICT", "STALE_REVISION");
});

test("a withdrawn lesson keeps progress, blocks new claims and reopens corrected", () => {
  const { learn, a } = setup();
  a.saveLearnPosition(position(cfop, 1, { variantKey: "left-hand", moveIndex: 5 }));
  a.setLearnStepDone(done(cfop, 1, 1));
  a.setLearnMark({ input: { operationId: op(), lessonId: sune.id, expectedRevision: 0, mark: "LEARNED" } });
  learn.withdraw(sune.id, 1);

  const path = a.learnPath({ id: cfop.id, locale: "PT_BR" });
  assert.deepEqual([path.steps[1].availability, path.steps[1].done], ["WITHDRAWN", true]);
  assert.deepEqual([path.viewer.position.moveIndex, path.viewer.position.lessonRevision], [0, null]);
  assert.equal(open(a, sune).viewer.mark, "LEARNED");
  assert.equal(a.learnResume({ locale: "PT_BR" }).lessonTitle, null);
  rejects(() => a.saveLearnPosition(position(cfop, 1, { expectedRevision: 2, variantKey: "left-hand" })), "CONFLICT", "LESSON_WITHDRAWN");
  rejects(() => a.setLearnStepDone(done(beginner, 1, 0)), "CONFLICT", "LESSON_WITHDRAWN");
  assert.equal(a.setLearnStepDone(done(cfop, 1, 2, false)).progress.doneSteps, 0);
  a.setLearnMark({ input: { operationId: op(), lessonId: sune.id, expectedRevision: 1, mark: null } });

  const fixed = structuredClone(content);
  fixed.variants.pop();
  for (const text of Object.values(fixed.texts)) text.variants.pop();
  learn.publish(sune.id, 2, fixed);
  const { position: resumed } = a.learnResume({ locale: "PT_BR" });
  assert.deepEqual(
    [resumed.lessonRevision, resumed.variantKey, resumed.moveIndex, resumed.contentChanged],
    [2, "right-hand", 0, true],
  );
  // The post still points at revision 1, which stays closed but names the fix.
  const old = a.learnLesson({ id: sune.id, revision: 1, locale: "PT_BR" });
  assert.deepEqual([old.__typename, old.currentRevision], ["LearnWithdrawnLesson", 2]);
});

test("withdrawing the current revision never revives an older one", () => {
  const { learn, a } = setup();
  const next = structuredClone(content);
  next.texts.EN.title = "Sune, second edition";
  learn.publish(sune.id, 2, next);
  learn.withdraw(sune.id, 2);
  assert.equal(open(a, sune).__typename, "LearnWithdrawnLesson");
  assert.equal(open(a, sune).currentRevision, null);
  assert.equal(open(a, sune, { revision: 1 }).__typename, "LearnLesson");
});

// --- Access -----------------------------------------------------------------

test("no session, unknown and unpublished lessons reveal nothing", () => {
  const { learn, a } = setup();
  const anonymous = learn.as(null);
  for (const field of Object.keys(anonymous)) rejects(() => anonymous[field]({}), "UNAUTHENTICATED", undefined);
  const unknown = { id: "70000000-0000-4000-8000-000000000999" };
  for (const lesson of [unknown, unpublished]) {
    rejects(() => open(a, lesson), "NOT_FOUND", undefined);
    rejects(() => a.setLearnMark({ input: { operationId: op(), lessonId: lesson.id, expectedRevision: 0, mark: "LEARNED" } }), "NOT_FOUND", undefined);
    assert.equal(learn.reviewed(lesson.id, 1), false);
  }
  rejects(() => a.learnLesson({ slug: unpublished.slug, locale: "EN" }), "NOT_FOUND", undefined);
  rejects(() => a.learnLesson({ locale: "EN" }), "BAD_USER_INPUT", "INVALID_REFERENCE");
  rejects(() => a.learnLesson({ id: "333-oll-sune", locale: "EN" }), "BAD_USER_INPUT", "INVALID_ID");
});

test("switching accounts isolates progress, receipts and the way back", async () => {
  const { learn, a, b } = setup();
  const mine = position(cfop, 1, { variantKey: "right-hand", moveIndex: 3 });
  a.saveLearnPosition(mine);
  a.setLearnMark({ input: { operationId: op(), lessonId: sune.id, expectedRevision: 0, mark: "LEARNED" } });
  assert.equal(b.learnResume({ locale: "EN" }), null);
  assert.equal(b.learnPath({ id: cfop.id, locale: "EN" }).viewer, null);
  assert.deepEqual(open(b, sune).viewer, { mark: null, revision: 0 });
  // The same operation ID under B is B's own first write, not A's receipt.
  const theirs = b.saveLearnPosition({ input: { ...mine.input, moveIndex: 1 } });
  assert.deepEqual([theirs.appliedRevision, theirs.progress.position.moveIndex], [1, 1]);
  assert.equal(a.learnResume({ locale: "EN" }).position.moveIndex, 3);

  // B on the same device sees none of A's drills and gets none of A's way back.
  const device = rig(learn);
  const { intent, issued } = await device.start({ context: fromPost });
  device.book.accept(intent, issued, device.session);
  await device.book.save(intent.intentId, 1840, device.session);
  device.switchTo(B);
  device.post = () => assert.fail("B must not ask about A's post");
  assert.deepEqual(await device.back(intent, issued), closed("LEARN_HOME"));
  assert.deepEqual(await device.book.history(device.session), []);
  device.switchTo(A);
  assert.equal((await device.book.history(device.session)).length, 1);
});
