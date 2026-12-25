import assert from "node:assert/strict";
import test from "node:test";
import { FACES, facelets, HANDOFF_MS, parseMoves, reaches, readAnswer } from "../learn-v1/reference.mjs";
import {
  antiSune, createRehearsal, denied, fullSolveSnapshot, handoffs, player,
  regularSetup, repeat, shareAndFollow, sune, suneFacelets, taggedPost,
} from "./rehearsal.mjs";

function published() {
  const rig = createRehearsal();
  const context = shareAndFollow(rig);
  const lesson = rig.openPost(context.postId, "EN");
  return { rig, context, lesson };
}

async function active({ rig, lesson, context }, cursor = player(lesson)) {
  const handoff = await rig.start(lesson, cursor, context);
  assert.equal(handoff.outcome, "STARTED");
  assert.equal(rig.book.accept(handoff.intent, handoff.issued, rig.session).state, "OPEN");
  return handoff;
}

function closed(result, screen) {
  assert.deepEqual(result, {
    screen, lesson: null, variantKey: null, moveIndex: 0,
    contentChanged: false, postState: null, destination: null,
  });
}

test("the synthetic Solve needs owner, online confirmation, eligible attempt, ready owned video and reviewed tag", () => {
  const rig = createRehearsal();
  const publish = (options) => rig.publish(rig.owner, { confirmed: true, ...options });
  assert.equal(publish(), null);
  rig.switchTo(rig.owner);
  rig.session.mode = "LOCAL_ONLY";
  assert.equal(publish(), null);
  rig.session.mode = "ONLINE";
  assert.equal(publish({ confirmed: false }), null);
  for (const video of [
    null, { ...rig.media, state: "PROCESSING" }, { ...rig.media, owner: rig.follower }, { ...rig.media, kind: "PHOTO" },
  ]) {
    assert.equal(publish({ video }), null);
  }
  for (const candidate of [
    { ...rig.draft, attempt: null },
    { ...rig.draft, attempt: { ...rig.draft.attempt, revision: 2 } },
    { ...rig.draft, lesson: { ...rig.draft.lesson, revision: 2 } },
  ]) assert.equal(publish({ candidate }), null);
  const record = rig.training.base[`ATTEMPT/${rig.draft.attempt.attemptId}`];
  // Keep the matching revision and stale result to exercise the deletion guard itself.
  record.deletedAt = "2026-12-23T12:00:00.000Z";
  assert.equal(publish(), null);
  record.deletedAt = null;
  const { payload } = record;
  for (const invalid of [{ event: null }, { rawMs: null }, { mode: "REPEAT" }]) {
    const original = { ...payload };
    Object.assign(payload, invalid);
    assert.equal(publish(), null);
    Object.assign(payload, original);
  }
  assert.equal(rig.state.post, null);
  assert.deepEqual(publish(), { id: taggedPost.id, lesson: taggedPost.lesson, solve: true, source: "TIMER" });
  rig.switchTo(rig.follower);
  rig.state.approvedFollower = false;
  assert.equal(rig.playback(taggedPost.id), null);
  assert.equal(rig.addComment(taggedPost.id, "Denied"), false);
  rig.state.approvedFollower = true;
  assert.equal(rig.playback(taggedPost.id).purpose, "PLAYBACK");
  assert.equal(rig.addComment(taggedPost.id, "Allowed"), true);
  assert.deepEqual(rig.comments(taggedPost.id), ["Allowed"]);
});

test("the pinned Sune opens in both locales with a fixed grip and all 54 facelets across right-hand steps", () => {
  const { rig, context, lesson } = published();
  const pt = rig.openPost(context.postId, "PT_BR");
  assert.equal(lesson.id, sune.id);
  assert.equal(lesson.slug, suneFacelets.caseId);
  assert.equal(lesson.revision, suneFacelets.revision);
  assert.equal(lesson.locale, "EN");
  assert.equal(pt.locale, "PT_BR");
  assert.equal(lesson.case.grip, "Yellow on top, orange in front.");
  assert.equal(pt.case.grip, "Amarelo em cima, laranja na frente.");
  for (const localized of [lesson, pt]) {
    assert.deepEqual(localized.case.orientation, { up: "U", front: "F", upColor: "YELLOW", frontColor: "ORANGE" });
    const cursor = player(localized);
    assert.equal(cursor.variant.algorithm, suneFacelets.solution);
    assert.equal(localized.case.setup, suneFacelets.setup);
    assert.equal(cursor.variant.moveCount, 7);
    for (const state of suneFacelets.states) {
      const view = state.step === 0 ? cursor.view() : cursor.step(1);
      assert.deepEqual(view, {
        index: state.step, move: state.step === 0 ? null : state.after,
        facelets: [...FACES].map((face) => state[face]).join(""),
      });
    }
    assert.equal(cursor.step(1).index, 7);
    assert.equal(cursor.step(-1).move, "U2");
    assert.equal(cursor.step(-1).index, 5);
    assert.equal(cursor.restart().facelets, localized.case.diagram.facelets);
    assert.equal(cursor.step(-1).index, 0);
  }
});

test("both hands have seven boundaries after move zero, one U2 step, and distinct reviewed goals", () => {
  const { lesson } = published();
  for (const fixture of handoffs) {
    const cursor = player(lesson, fixture.variantKey);
    const { algorithm, adjustment, goal } = cursor.variant;
    const setup = parseMoves(lesson.case.setup);
    const adjusted = adjustment === null ? setup : [...setup, ...parseMoves(adjustment)];
    assert.equal(lesson.case.diagram.facelets, fixture.diagramFacelets);
    assert.equal(adjustment, fixture.adjustment);
    assert.equal(cursor.view().facelets, fixture.startFacelets);
    for (const [index, move] of parseMoves(algorithm).entries()) {
      const previous = cursor.view();
      const next = cursor.step(1);
      assert.equal(next.index, index + 1);
      assert.equal(next.move, move);
      if (move === "U2") {
        const prefix = parseMoves(algorithm).slice(0, index);
        assert.equal(next.facelets, facelets([...adjusted, ...prefix, "U", "U"]));
      }
      assert.deepEqual(cursor.step(-1), previous);
      assert.deepEqual(cursor.step(1), next);
    }
    assert.equal(cursor.view().index, 7);
    assert.equal(cursor.view().facelets, fixture.endFacelets);
    assert.equal(goal, fixture.goal);
    assert.ok(reaches(goal, fixture.endFacelets));
    assert.equal(cursor.restart().facelets, fixture.startFacelets);
    if (adjustment !== null) {
      const moves = parseMoves(algorithm);
      assert.ok(!reaches("EXACT_SOLVED", fixture.endFacelets));
      assert.ok(!reaches(goal, facelets([...setup, ...moves])));
      assert.ok(!reaches(goal, facelets([...adjusted, ...parseMoves(adjustment), ...moves])));
    }
  }
});

test("post to each variant to local Timer and back preserves the authorized cursor without solves, sync or progress", async () => {
  const run = published();
  const { rig, context, lesson } = run;
  const baseline = fullSolveSnapshot(rig.training);
  const records = structuredClone(rig.training);
  assert.deepEqual(baseline, { attempts: 5, pb: 8000, ao5: 10000, outbox: 0 });
  for (const [index, fixture] of handoffs.entries()) {
    const cursor = player(lesson, fixture.variantKey);
    cursor.step(3);
    const reads = rig.reads.length;
    const handoff = await rig.start(lesson, cursor, context, { assisted: index === 1, repetitions: 5 });
    const { intent, issued } = handoff;
    assert.deepEqual(rig.reads.slice(reads), [["learnLesson", lesson.id, lesson.revision, "EN"]]);
    assert.equal(intent.adjustment, fixture.adjustment);
    assert.equal(intent.startFacelets, fixture.startFacelets);
    assert.deepEqual(intent.orientation, lesson.case.orientation);
    assert.equal(intent.assisted, index === 1);
    assert.equal(intent.repetitions, 5);
    assert.ok(!Object.hasOwn(intent, "algorithm"));
    assert.equal(rig.book.accept(intent, issued, rig.session).state, "OPEN");
    rig.session.mode = "LOCAL_ONLY";
    assert.equal(rig.book.accept(intent, issued, rig.session).state, "OPEN");
    const first = await repeat(rig, intent, 1385);
    const second = await repeat(rig, intent, 1385);
    assert.equal(first.rawMs, 1385);
    assert.equal(second.rawMs, first.rawMs);
    assert.notEqual(second.presentationId, first.presentationId);
    for (const row of [first, second]) {
      assert.deepEqual(row, {
        memberId: rig.follower, presentationId: row.presentationId, intentId: intent.intentId,
        occurredAt: rig.state.now, rawMs: 1385, lessonId: lesson.id, revision: lesson.revision,
        variantKey: fixture.variantKey, event: "333", setup: fixture.setup, adjustment: fixture.adjustment,
        orientation: lesson.case.orientation, goal: fixture.goal, assisted: index === 1,
      });
    }
    const beforeReturn = rig.reads.length;
    closed(await rig.back(handoff, "EN"), "OFFLINE");
    assert.equal(rig.reads.length, beforeReturn);
    rig.session.mode = "ONLINE";
    const restored = await rig.back(handoff, "EN");
    assert.equal(restored.screen, "LESSON");
    assert.equal(restored.variantKey, fixture.variantKey);
    assert.equal(restored.moveIndex, 3);
    assert.deepEqual(restored.destination, context);
    assert.deepEqual(rig.reads.slice(beforeReturn), [
      ["learnLesson", lesson.id, lesson.revision, "EN"], ["post", context.postId],
    ]);
    assert.equal(rig.book.accept(intent, issued, rig.session).state, "ENDED");
  }
  assert.equal((await rig.book.history(rig.session)).length, 4);
  assert.deepEqual(rig.training, records);
  assert.deepEqual(fullSolveSnapshot(rig.training), baseline);
  assert.deepEqual(rig.learn.db.marks, new Map());
  assert.deepEqual(rig.learn.db.progress, new Map());
  assert.deepEqual(rig.learn.db.receipts, new Map());
  const { intent, setup } = await regularSetup(lesson.case.event);
  assert.deepEqual(intent, { contract: "learn-v1", kind: "REGULAR", event: "333" });
  assert.equal(setup.source, "GENERATED");
  assert.notEqual(setup.notation, lesson.case.setup);
  assert.notEqual(setup.presentationId, (await regularSetup("333")).setup.presentationId);
});

test("the same route/Timer handles Anti-Sune, a changed current revision, and an older pinned post", async () => {
  const rig = createRehearsal();
  rig.draft.lesson = { lessonId: antiSune.id, revision: 1 };
  const context = shareAndFollow(rig);
  const pinned = rig.openPost(context.postId, "PT_BR");
  assert.equal(pinned.id, antiSune.id);
  assert.notEqual(pinned.case.setup, suneFacelets.setup);
  const cursor = player(pinned);
  cursor.step(2);
  const run = await active({ rig, context, lesson: pinned }, cursor);
  const row = await repeat(rig, run.intent, 2240);
  const revision2 = structuredClone(antiSune.revisions[0].content);
  revision2.variants[0].key = "alternate-grip";
  const catalog = { kind: "CATALOG" };
  const catalogRun = await active({ rig, context: catalog, lesson: pinned }, cursor);
  rig.learn.publish(antiSune.id, 2, revision2);
  assert.equal((await rig.start(pinned, cursor, catalog)).outcome, "CHANGED");
  const current = await rig.back(catalogRun, "PT_BR");
  assert.equal(current.contentChanged, true);
  assert.equal(current.lesson.revision, 2);
  assert.equal(current.variantKey, "alternate-grip");
  assert.equal(current.moveIndex, 0);
  assert.deepEqual(current.destination, { kind: "ALGORITHMS" });
  const restored = await rig.back(run, "PT_BR");
  assert.equal(restored.lesson.revision, 1);
  assert.equal(restored.variantKey, row.variantKey);
  assert.equal(restored.moveIndex, 2);
  assert.deepEqual(restored.destination, context);
  const newRun = await active({ rig, context: catalog, lesson: current.lesson });
  assert.equal((await repeat(rig, newRun.intent, 2000)).variantKey, "alternate-grip");
});

test("revoked and missing posts give the same neutral return while an outage is unconfirmed", async () => {
  const results = [];
  for (const remove of [(rig) => { rig.state.approvedFollower = false; }, (rig) => { rig.state.post = null; }]) {
    const run = published();
    const { rig, context } = run;
    const handoff = await active(run);
    const row = await repeat(rig, handoff.intent, 1700);
    remove(rig);
    const direct = rig.readPost(context.postId);
    assert.equal(rig.playback(context.postId), null);
    assert.equal(rig.addComment(context.postId, "Denied"), false);
    assert.deepEqual(rig.comments(context.postId), []);
    const restored = await rig.back(handoff, "EN");
    assert.equal(restored.screen, "LESSON");
    assert.equal(restored.postState, "UNAVAILABLE");
    assert.deepEqual(restored.destination, { kind: "ALGORITHMS" });
    assert.deepEqual(await rig.book.history(rig.session), [row]);
    const outage = await rig.back(handoff, "EN", {
      post: () => denied("post", { code: "UNAVAILABLE", requestId: "synthetic-outage" }),
    });
    assert.equal(outage.postState, "UNKNOWN");
    assert.deepEqual(outage.destination, { kind: "ALGORITHMS" });
    results.push({ direct, restored });
  }
  assert.deepEqual(results[0], results[1]);
});

test("an approved follower cannot request playback, read comments or add a comment offline", () => {
  const { rig, context } = published();
  const { postId } = context;
  const originalComments = rig.comments(postId);

  rig.session.mode = "LOCAL_ONLY";
  assert.equal(rig.playback(postId), null);
  assert.deepEqual(rig.comments(postId), []);
  assert.equal(rig.addComment(postId, "Offline comment"), false);

  rig.session.mode = "ONLINE";
  assert.equal(rig.playback(postId)?.purpose, "PLAYBACK");
  assert.deepEqual(rig.comments(postId), originalComments);
});

test("post reads deny other IDs and local-only reads fail at transport instead of reporting gone or auth", () => {
  const { rig, context, lesson } = published();
  const missingPost = "50000000-0000-4000-8000-000000000099";
  const missing = rig.readPost(missingPost);
  assert.deepEqual(missing, denied("post", { code: "UNAVAILABLE" }));
  assert.deepEqual(readAnswer("post", missingPost, missing), { state: "GONE" });
  assert.equal(readAnswer("post", context.postId, rig.readPost(context.postId)).state, "OK");

  const readBoth = () => [
    ["post", context.postId, rig.readPost(context.postId)],
    ["learnLesson", lesson.id, rig.lesson(lesson.id, lesson.revision, "EN")],
  ];
  rig.session.mode = "LOCAL_ONLY";
  for (const [field, id, response] of readBoth()) {
    assert.deepEqual(response, { status: 0, body: null });
    assert.deepEqual(readAnswer(field, id, response), { state: "FAILED" });
  }
  rig.session.mode = "LOCKED";
  for (const [field, id, response] of readBoth()) {
    assert.deepEqual(readAnswer(field, id, response), { state: "AUTH" });
  }
});

test("post and lesson reads require authentication at and beyond the online session time limit", () => {
  const { rig, context, lesson } = published();
  const readBoth = () => [
    readAnswer("post", context.postId, rig.readPost(context.postId)),
    readAnswer("learnLesson", lesson.id, rig.lesson(lesson.id, lesson.revision, "EN")),
  ];
  rig.state.now = rig.session.until - 1;
  assert.deepEqual(readBoth().map(({ state }) => state), ["OK", "OK"]);

  for (const now of [rig.session.until, rig.session.until + 1]) {
    rig.state.now = now;
    assert.deepEqual(readBoth(), [{ state: "AUTH" }, { state: "AUTH" }]);
  }
});

test("an accepted offline drill survives withdrawal, while return and a new start respect withdrawal", async () => {
  const run = published();
  const { rig, lesson, context } = run;
  const handoff = await active(run);
  rig.session.mode = "LOCAL_ONLY";
  rig.learn.withdraw(lesson.id, lesson.revision);
  const row = await repeat(rig, handoff.intent, 1800);
  closed(await rig.back(handoff, "EN"), "OFFLINE");
  rig.session.mode = "ONLINE";
  const visiblePost = readAnswer("post", context.postId, rig.readPost(context.postId));
  assert.equal(visiblePost.state, "OK");
  assert.equal(visiblePost.value.lesson, null);
  assert.equal(rig.openPost(context.postId, "EN"), null);
  assert.equal((await rig.start(lesson, player(lesson), context)).outcome, "WITHDRAWN");
  const restored = await rig.back(handoff, "EN");
  assert.equal(restored.screen, "WITHDRAWN");
  assert.equal(restored.variantKey, null);
  assert.ok(!Object.hasOwn(restored.lesson, "case"));
  assert.deepEqual(restored.destination, context);
  assert.deepEqual(await rig.book.history(rig.session), [row]);
});

test("connectivity loss fences fresh start and held return even with the same generation", async () => {
  const run = published();
  const { rig, lesson, context } = run;
  const handoff = await active(run);
  rig.session.mode = "LOCAL_ONLY";
  const before = rig.reads.length;
  assert.equal((await rig.start(lesson, player(lesson), context)).outcome, "OFFLINE");
  assert.equal(rig.reads.length, before);
  rig.session.mode = "ONLINE";
  const delayed = await rig.start(lesson, player(lesson), context, {
    read(id, revision) {
      const answer = rig.lesson(id, revision, "EN");
      return Promise.resolve().then(() => { rig.session.mode = "LOCAL_ONLY"; return answer; });
    },
  });
  assert.deepEqual({ outcome: delayed.outcome, intent: delayed.intent }, { outcome: "OFFLINE", intent: null });
  rig.session.mode = "ONLINE";
  closed(await rig.back(handoff, "EN", {
    post: async (id) => {
      const answer = rig.readPost(id);
      await Promise.resolve();
      rig.session.mode = "LOCAL_ONLY";
      return answer;
    },
  }), "OFFLINE");
  rig.session.mode = "ONLINE";
  assert.deepEqual((await rig.back(handoff, "EN")).destination, context);
});

test("an unauthenticated lesson or post read closes the whole return", async () => {
  const run = published();
  const { rig } = run;
  const handoff = await active(run);
  closed(await rig.back(handoff, "EN", { post: () => ({ status: 401 }) }), "LOCKED");
  closed(await rig.back(handoff, "EN", {
    lesson: () => denied("learnLesson", { code: "UNAUTHENTICATED" }),
  }), "LOCKED");
});

test("a late save, history read and post return are all fenced across an account change", async () => {
  let release;
  let disk = Promise.resolve();
  const rig = createRehearsal({ disk: () => disk });
  const context = shareAndFollow(rig);
  const lesson = rig.openPost(context.postId, "EN");
  const handoff = await active({ rig, context, lesson });
  const saved = await repeat(rig, handoff.intent, 900);
  const returning = await active({ rig, context, lesson });
  disk = new Promise((resolve) => { release = resolve; });
  const lateSave = repeat(rig, handoff.intent, 950);
  const lateHistory = rig.book.history(rig.session);
  let releasePost;
  const heldPost = new Promise((resolve) => { releasePost = resolve; });
  const lateReturn = rig.back(returning, "EN", {
    post: async (id) => {
      const answer = rig.readPost(id);
      await heldPost;
      return answer;
    },
  });
  rig.switchTo(rig.owner);
  release();
  releasePost();
  assert.equal(await lateSave, null);
  assert.equal(await lateHistory, null);
  closed(await lateReturn, "LEARN_HOME");
  assert.deepEqual(await rig.book.history(rig.session), []);
  assert.equal(rig.book.accept(handoff.intent, handoff.issued, rig.session).state, "REFUSED");
  rig.switchTo(rig.follower);
  assert.deepEqual(await rig.book.history(rig.session), [saved]);
  closed(await rig.back(handoff, "EN"), "LEARN_HOME");
});

test("first acceptance needs online authority, same generation and the existing handoff window", async () => {
  const { rig, lesson, context } = published();
  const { intent, issued } = await rig.start(lesson, player(lesson), context);
  rig.session.mode = "LOCAL_ONLY";
  assert.equal(rig.book.accept(intent, issued, rig.session).state, "REFUSED");
  rig.session.mode = "ONLINE";
  rig.state.now += HANDOFF_MS;
  assert.equal(rig.book.accept(intent, issued, rig.session).state, "OPEN");
  const late = await rig.start(lesson, player(lesson), context);
  rig.state.now += HANDOFF_MS + 1;
  assert.equal(rig.book.accept(late.intent, late.issued, rig.session).state, "REFUSED");
  const expired = await rig.start(lesson, player(lesson), context);
  rig.state.now = rig.session.until;
  assert.equal(rig.book.accept(expired.intent, expired.issued, rig.session).state, "REFUSED");
  assert.equal(await repeat(rig, intent, 900), null);
});

test("a save held across disconnection commits locally, and a finished drill needs fresh authorization to restart", async () => {
  let release;
  let disk = new Promise((resolve) => { release = resolve; });
  const rig = createRehearsal({ disk: () => disk });
  const context = shareAndFollow(rig);
  const lesson = rig.openPost(context.postId, "EN");
  const cursor = player(lesson, "left-hand");
  const { intent, issued } = await rig.start(lesson, cursor, context, { repetitions: 5 });
  assert.equal(rig.book.accept(intent, issued, rig.session).state, "OPEN");
  const saving = repeat(rig, intent, 1725);
  rig.session.mode = "LOCAL_ONLY";
  release();
  assert.equal((await saving).rawMs, 1725);
  disk = Promise.resolve();
  for (let i = 0; i < 4; i++) assert.ok(await repeat(rig, intent, 1725));
  assert.equal(await repeat(rig, intent, 1725), null);
  assert.equal(rig.book.accept(intent, issued, rig.session).state, "ENDED");
  assert.equal((await rig.start(lesson, cursor, context)).outcome, "OFFLINE");
  rig.session.mode = "ONLINE";
  const restarted = await active({ rig, context, lesson }, cursor);
  assert.notEqual(restarted.intent.intentId, intent.intentId);
  assert.equal(restarted.intent.startFacelets, intent.startFacelets);
  assert.equal((await rig.book.history(rig.session)).length, 5);
});
