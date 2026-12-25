import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "graphql";
import {
  LearnPathDocument,
  LearnPathsDocument,
  LearnResumeDocument,
  SaveLearnPositionDocument,
  SetLearnMarkDocument,
  SetLearnStepDoneDocument,
} from "../../features/learning/generated/catalog.ts";
import {
  checkProgressRefusal,
  isPathId,
  matchingPosition,
  sameSavedPosition,
  pathAddress,
  writeProgress,
} from "../../features/learning/path-client.ts";

test("the generated Learn B documents send one root per authenticated request", () => {
  for (const [document, operation, name] of [
    [LearnPathsDocument, "query", "learnPaths"],
    [LearnPathDocument, "query", "learnPath"],
    [LearnResumeDocument, "query", "learnResume"],
    [SaveLearnPositionDocument, "mutation", "saveLearnPosition"],
    [SetLearnStepDoneDocument, "mutation", "setLearnStepDone"],
    [SetLearnMarkDocument, "mutation", "setLearnMark"],
  ]) {
    const [node] = parse(document).definitions;
    assert.equal(node.operation, operation);
    assert.deepEqual(
      node.selectionSet.selections.map((field) => field.name.value),
      [name],
    );
  }
});

test("resume requires the available step and its exact lesson identity", () => {
  const step = { id: "step", lessonId: "lesson", availability: "AVAILABLE" };
  const saved = {
    stepId: step.id,
    lessonId: step.lessonId,
    lessonRevision: 4,
    availability: "AVAILABLE",
    contentChanged: true,
    variantKey: "right",
    moveIndex: 0,
  };
  assert.equal(matchingPosition(saved, step), saved);
  assert.equal(matchingPosition({ ...saved, stepId: "old-step" }, step), null);
  assert.equal(
    matchingPosition({ ...saved, lessonId: "old-lesson" }, step),
    null,
  );
  assert.equal(
    matchingPosition({ ...saved, lessonRevision: null }, step),
    null,
  );
  assert.equal(
    matchingPosition(saved, { ...step, availability: "WITHDRAWN" }),
    null,
  );
});

test("a new save at the same move does not reuse an older checkpoint baseline", () => {
  const position = {
    stepId: "step",
    lessonId: "lesson",
    availability: "AVAILABLE",
    lessonRevision: 2,
    variantKey: "right",
    moveIndex: 5,
    contentChanged: false,
    savedAt: "2026-12-25T12:00:00Z",
  };
  assert.equal(sameSavedPosition({ ...position }, position), true);
  assert.equal(
    sameSavedPosition(
      { ...position, savedAt: "2026-12-25T12:00:01Z" },
      position,
    ),
    false,
  );
  assert.equal(
    sameSavedPosition({ ...position, lessonRevision: 3 }, position),
    false,
  );
  assert.equal(sameSavedPosition(null, position), false);
});

test("path routes contain canonical UUIDs and no member or resume payload", () => {
  const id = "80000000-0000-4000-8000-000000000001";
  assert.equal(isPathId(id), true);
  for (const bad of [
    "beginner-3x3",
    "me",
    "a0000000-0000-4000-8000-00000000000A",
    "../learn",
  ])
    assert.equal(isPathId(bad), false);
  assert.equal(pathAddress(id), "/learn/paths/" + id);
  assert.equal(pathAddress(id, id), "/learn/paths/" + id + "/" + id);
});

test("stale revision zero and lesson changes are definitive refusals", () => {
  for (const [code, reason, kind, currentRevision] of [
    ["CONFLICT", "STALE_REVISION", "stale", 0],
    ["CONFLICT", "LESSON_CHANGED", "lesson-changed"],
    ["CONFLICT", "LESSON_WITHDRAWN", "withdrawn"],
    ["CONFLICT", "ID_REUSED", "rejected"],
    ["NOT_FOUND", undefined, "removed"],
  ]) {
    const error = { extensions: { code, reason, currentRevision } };
    assert.throws(
      () => checkProgressRefusal({ errors: [error], data: null }),
      (refusal) =>
        refusal.kind === kind && refusal.currentRevision === currentRevision,
    );
    assert.doesNotThrow(() =>
      checkProgressRefusal({
        errors: [error],
        data: { saveLearnPosition: {} },
      }),
    );
  }
  assert.doesNotThrow(() =>
    checkProgressRefusal({
      errors: [{ extensions: { code: "UNAVAILABLE" } }],
      data: null,
    }),
  );
});

test("offline progress is refused before using the session or sending a request", async (t) => {
  t.mock.getter(globalThis, "navigator", () => ({ onLine: false }));
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Offline code contacted the server");
  });
  const signal = new AbortController().signal;
  await assert.rejects(
    writeProgress(
      {
        kind: "done",
        input: {
          operationId: "op",
          pathId: "path",
          stepId: "step",
          expectedRevision: 0,
          done: true,
        },
      },
      { member: "owner", signal, writeSignal: signal },
      signal,
    ),
    { kind: "offline" },
  );
  assert.equal(fetch.mock.callCount(), 0);
});
