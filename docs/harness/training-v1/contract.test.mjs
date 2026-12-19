import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const examples = JSON.parse(
  readFileSync(new URL("./examples.json", import.meta.url), "utf8"),
);
const { initial, members, receipts, pages, cases } = examples;
const [session, ...attempts] = initial.operations;
const scenario = (step) => cases.find((c) => c.step === step);
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

test("enrollment examples respect local expiry and never issue network access", () => {
  const v = JSON.parse(
    readFileSync(new URL("./enrollment.json", import.meta.url), "utf8"),
  );
  assert.equal(v.subject, members.A);
  for (const row of v.cases) {
    const o = row.overrides;
    const valid =
      row.elapsedSeconds < Math.min(7, row.familyDaysRemaining) * 86400 &&
      (o.member ?? v.subject) === v.subject &&
      (o.installation ?? v.installation) === v.installation &&
      (o.audience ?? v.audience) === v.audience &&
      o.signatureValid !== false &&
      !o.loggedOut;
    assert.equal(row.expected, valid ? "LOCAL_ONLY" : "LOCKED", row.id);
    assert.equal(row.apiAuthorized, false, row.id);
  }
});

// This checks the shared vectors only. Neither runtime imports a reference engine.
test("one private session and five distinct timed attempts", () => {
  assert.equal(examples.contract, "training-v1");
  assert.notEqual(members.A, members.B);
  assert.equal(session.kind, "SESSION");
  assert.equal(attempts.length, 5);
  const ids = new Set();
  for (const op of initial.operations) {
    assert.equal(op.action, "CREATE");
    assert.equal(op.expectedRevision, 0);
    assert.equal(op.payload.event, "333");
    assert.equal(op.payload.mode, "REGULAR");
    for (const id of [
      op.entityId,
      op.operationId,
      ...(op.kind === "ATTEMPT" ? [op.payload.setup.presentationId] : []),
    ]) {
      assert.match(id, uuid);
      assert.ok(!ids.has(id));
      ids.add(id);
    }
    for (const field of [
      "owner",
      "memberId",
      "effectiveMs",
      "isPB",
      "official",
    ]) {
      assert.ok(!(field in op) && !(field in op.payload));
    }
  }
  attempts.forEach(({ kind, payload: p }, i) => {
    assert.equal(kind, "ATTEMPT");
    assert.equal(p.sessionId, session.entityId);
    assert.equal(p.sourceOrder, i + 1);
    assert.equal(p.rawMs, 8000 + i * 1000);
    assert.equal(p.source, "TIMER");
    assert.equal(new Date(p.occurredAt).toISOString(), p.occurredAt);
  });
});

test("lost reply, retry identity, two pages and a separate member", () => {
  assert.deepEqual(
    receipts,
    initial.operations.map(({ operationId, entityId }, i) => ({
      operationId,
      entityId,
      status: "APPLIED",
      revision: 1,
      sequence: String(i + 1),
    })),
  );
  assert.deepEqual(
    pages.flatMap((p) => p.sequences),
    receipts.map((r) => r.sequence),
  );
  assert.equal(pages[0].after, null);
  assert.equal(pages[0].hasMore, true);
  assert.equal(pages[1].after, pages[0].nextCursor);
  assert.equal(pages[1].hasMore, false);
  const replay = scenario("REPLAY_TWICE");
  assert.deepEqual([replay.repeat, replay.attempts, replay.head], [2, 5, "6"]);
  const changed = scenario("CHANGED_REPLAY");
  assert.equal(changed.operation.operationId, attempts[0].operationId);
  assert.notDeepEqual(changed.operation.payload, attempts[0].payload);
  assert.deepEqual([changed.error, changed.head], ["ID_REUSED", "6"]);
  const b = scenario("B_NO_PARENT");
  assert.deepEqual(b.operation, attempts[0]);
  assert.deepEqual([b.error, b.head], ["PARENT_MISSING", "0"]);
  const cursor = scenario("B_CURSOR");
  assert.deepEqual(
    [cursor.after, cursor.error, cursor.head],
    [pages[0].nextCursor, "INVALID_CURSOR", "0"],
  );
});

test("penalty edit, stale revision, deletion fence and snapshot", () => {
  const times = attempts.map((a) => a.payload.rawMs);
  const mean = (values) =>
    Math.round(
      [...values]
        .sort((a, b) => a - b)
        .slice(1, 4)
        .reduce((a, b) => a + b, 0) / 30,
    ) * 10;
  assert.equal(scenario("REPLAY_TWICE").ao5Ms, mean(times));
  const edit = scenario("EDIT");
  assert.equal(edit.operation.payload.incidents[0].penalty, "PLUS_TWO");
  assert.equal(edit.operation.entityId, attempts[0].entityId);
  assert.equal(edit.revision, edit.operation.expectedRevision + 1);
  times[0] += 2000;
  assert.equal(edit.ao5Ms, mean(times));
  const stale = scenario("STALE");
  assert.equal(stale.operation.entityId, edit.operation.entityId);
  assert.ok(stale.operation.expectedRevision < edit.revision);
  assert.deepEqual(
    [stale.error, stale.currentRevision, stale.head],
    ["STALE_REVISION", edit.revision, edit.head],
  );
  const del = scenario("DELETE");
  assert.equal(del.change.entityId, attempts[4].entityId);
  assert.equal(del.operation.entityId, del.change.entityId);
  assert.equal(del.change.sequence, del.head);
  assert.equal(del.change.payload, null);
  assert.ok(del.change.deletedAt);
  assert.deepEqual([del.attempts, del.ao5Ms], [4, null]);
  const late = scenario("STALE_AFTER_DELETE");
  assert.equal(late.operation.entityId, del.change.entityId);
  assert.deepEqual(
    [late.error, late.currentRevision, late.head],
    ["DELETED", del.change.revision, del.head],
  );
  const expired = scenario("EXPIRED");
  assert.deepEqual(
    [expired.error, expired.attempts, expired.head],
    ["CURSOR_EXPIRED", 4, del.head],
  );
});
