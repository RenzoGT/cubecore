import assert from "node:assert/strict";
import { test } from "node:test";
import examples from "../../../../docs/harness/training-v1/examples.json" with { type: "json" };
import enrollment from "../../../../docs/harness/training-v1/enrollment.json" with { type: "json" };
import { localAccess } from "../../features/training/access.ts";
import {
  average,
  inspectionPenalty,
  newPersonalBest,
  parseManual,
  single,
} from "../../features/training/scoring.ts";
import { transition } from "../../features/training/timing.ts";
import { ScrambleRequest } from "../../features/training/scramble.ts";
import {
  addSession,
  emptyRecords,
  projection,
  saveAttempt,
  changeAttempt,
  resolveConflict,
} from "../../features/training/records.ts";
import { nextBatch, syncTraining } from "../../features/training/sync.ts";
import { createPeer } from "./peer.ts";

const { A, B } = examples.members;
const signal = AbortSignal.timeout(2000);
const peerFixture = () => createPeer((member) => (member === A ? "a" : "b"));
const fixtureAttempts = examples.initial.operations
  .filter(({ kind }) => kind === "ATTEMPT")
  .map(({ payload }) => payload);

function memoryStore(initial) {
  let data = structuredClone(initial);
  return {
    async read() {
      return structuredClone(data);
    },
    async update(write) {
      const copy = structuredClone(data);
      write(copy);
      data = copy;
      return structuredClone(data);
    },
  };
}

function stats(records) {
  const attempts = records
    .filter(({ kind, payload }) => kind === "ATTEMPT" && payload)
    .sort((a, b) => a.payload.sourceOrder - b.payload.sourceOrder);
  const ao5 = average(
    attempts.map(({ payload }) => single(payload)),
    5,
  );
  return {
    attempts: attempts.length,
    ao5Ms: ao5 === "incomplete" ? null : ao5,
  };
}

for (const {
  id,
  familyDaysRemaining,
  elapsedSeconds,
  overrides,
  expected,
  apiAuthorized,
} of enrollment.cases) {
  test("AUTH-08 " + id, () => {
    const issuedAt = Date.parse(enrollment.issuedAt);
    const member = overrides.loggedOut
      ? null
      : (overrides.member ?? enrollment.subject);
    const gate = {
      member,
      installation: overrides.installation ?? enrollment.installation,
      generation: "initial",
      observedAt: issuedAt,
    };
    const grant = {
      subject: enrollment.subject,
      installation: enrollment.installation,
      audience: overrides.audience ?? enrollment.audience,
      scope: enrollment.scope,
      kid: "fixture-key",
      keyKnown: true,
      proofValid: true,
      signatureValid: overrides.signatureValid ?? true,
      issuedAt,
      expiresAt: issuedAt + 30 * 86_400_000,
      familyExpiresAt: issuedAt + familyDaysRemaining * 86_400_000,
    };
    const access = localAccess(gate, grant, issuedAt + elapsedSeconds * 1000);
    assert.equal(access?.mode ?? "LOCKED", expected);
    assert.equal(access?.mode === "ONLINE", apiAuthorized);
    assert.equal(
      localAccess(gate, { ...grant, proofValid: false }, issuedAt + 1000),
      null,
    );
    assert.equal(
      localAccess(gate, { ...grant, keyKnown: false }, issuedAt + 1000),
      null,
    );
    assert.equal(
      localAccess(
        { ...gate, observedAt: issuedAt + 1001 },
        grant,
        issuedAt + 1000,
      ),
      null,
    );
  });
}

test("TIMER-02 consumes one stop and keeps event-time duration across a blocked frame and wall correction", () => {
  let state = { phase: "ready" };
  const effects = [];
  const send = (
    type,
    timestamp,
    now = timestamp,
    wall = 1000,
    input = "space",
  ) => {
    const [next, effect] = transition(
      state,
      { type, edge: { input, timestamp, now, wall } },
      false,
    );
    state = next;
    if (effect) effects.push(effect);
  };
  send("down", 10);
  send("down", 100);
  send("up", 310);
  send("down", 8310, 9200, -10_000);
  send("down", 8350, 9201);
  send("up", 8500, 9202);
  assert.deepEqual(effects, [
    { type: "start", wall: 1000, inspectionMs: null },
    { type: "stop", wall: 1000, inspectionMs: null, rawMs: 8000 },
  ]);
  assert.equal(state.phase, "blocked");
});

test("TIMER-03 inspection release edges, short holds, pointer cancellation and fallback clock", () => {
  for (const [ms, penalty] of [
    [14999, "OK"],
    [15000, "PLUS_TWO"],
    [16999, "PLUS_TWO"],
    [17000, "DNF"],
  ]) {
    const edge = (type, timestamp, input = "pointer:1") => ({
      type,
      edge: { input, timestamp, now: timestamp || 1, wall: 0 },
    });
    let [state] = transition({ phase: "ready" }, edge("down", 1), true);
    [state] = transition(state, edge("up", 2), true);
    [state] = transition(state, edge("down", 3), true);
    [state] = transition(state, { type: "cancel" }, true);
    assert.equal(state.hold, undefined);
    [state] = transition(state, edge("down", 4), true);
    [state] = transition(state, edge("up", 4, "pointer:2"), true);
    assert.equal(state.hold.input, "pointer:1");
    [state] = transition(state, edge("up", 5), true);
    assert.equal(state.phase, "inspection");
    [state] = transition(state, edge("down", 2 + ms - 300), true);
    const [running, effect] = transition(state, edge("up", 2 + ms), true);
    assert.equal(running.phase, "running");
    assert.equal(effect.inspectionMs, ms);
    assert.equal(inspectionPenalty(ms), penalty);
    const [, interrupted] = transition(running, { type: "interrupt" }, true);
    assert.equal(interrupted.type, "interrupted");
  }
  let [state] = transition(
    { phase: "ready" },
    { type: "down", edge: { input: "space", timestamp: 0, now: 1, wall: 0 } },
    false,
  );
  [state] = transition(
    state,
    { type: "up", edge: { input: "space", timestamp: 301, now: 401, wall: 0 } },
    false,
  );
  const [, stop] = transition(
    state,
    {
      type: "down",
      edge: { input: "space", timestamp: 500, now: 601, wall: 99 },
    },
    false,
  );
  assert.equal(stop.rawMs, 200);
});

test("TIMER-04 trims equal times and DNF, rounds means, preserves evidence and handles manual input", () => {
  assert.equal(average(fixtureAttempts.map(single), 5), 10_000);
  const [first] = fixtureAttempts;
  const plus = {
    ...first,
    rawMs: 8429,
    inspectionMs: 15000,
    incidents: [{ id: "one", reason: "FINISH", penalty: "PLUS_TWO" }],
  };
  assert.equal(single(plus), 12420);
  assert.equal(single({ ...plus, override: "OK" }), 8420);
  assert.equal(single({ ...plus, override: "DNF" }), null);
  assert.equal(single({ ...first, rawMs: 601999 }), 601000);
  assert.equal(average([8000, 8000, 9000, 10000, null], 5), 9000);
  assert.equal(average([8000, 9000, 10000, null, null], 5), "DNF");
  assert.equal(average([10, 20, 20, 30, 40], 5), 20);
  assert.equal(parseManual("8,429"), 8429);
  assert.equal(parseManual("8.429"), 8429);
  assert.equal(parseManual("0"), null);
  assert.equal(parseManual("8e2"), null);
});

test("stale worker success or rejection cannot replace the current presentation", async () => {
  const manager = new ScrambleRequest();
  const seen = [];
  let resolveOld;
  const old = manager.next(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    (setup) => seen.push(setup.notation),
    () => seen.push("error"),
  );
  await manager.next(
    async () => ({ notation: "F2 U", version: "0.66.1" }),
    (setup) => seen.push(setup.notation),
    () => seen.push("error"),
  );
  resolveOld({ notation: "R", version: "0.66.1" });
  await old;
  await manager.next(
    async () => {
      throw new Error("bad worker");
    },
    () => seen.push("unexpected"),
    () => seen.push("error"),
  );
  assert.deepEqual(seen, ["F2 U", "error"]);
});

test("TIMER-05 shared fixture: lost reply, identical replay twice, parent isolation and pages", () => {
  const peer = peerFixture();
  const { operations, after } = examples.initial;
  peer.write(A, operations, after); // Response deliberately discarded after commit.
  for (let replay = 0; replay < examples.cases[0].repeat; replay += 1) {
    assert.deepEqual(
      peer.write(A, operations, after).results,
      examples.receipts,
    );
  }
  assert.equal(peer.head(A), "6");
  assert.deepEqual(stats(peer.read(A)), { attempts: 5, ao5Ms: 10000 });
  for (const {
    after: from,
    first,
    sequences,
    nextCursor,
    hasMore,
  } of examples.pages) {
    const page = peer.pull(A, from, first);
    assert.deepEqual(
      {
        sequences: page.changes.map(({ sequence }) => sequence),
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      },
      { sequences, nextCursor, hasMore },
    );
  }
  for (const item of examples.cases.slice(1)) {
    if (item.step === "EXPIRED" || item.step === "B_CURSOR") {
      assert.throws(
        () => peer.pull(item.step === "B_CURSOR" ? B : A, item.after),
        { message: item.error },
      );
      continue;
    }
    const member = item.step === "B_NO_PARENT" ? B : A;
    const { results } = peer.write(member, [item.operation], null);
    if (item.error) {
      assert.equal(results[0].reason, item.error);
      assert.equal(results[0].currentRevision, item.currentRevision);
    } else {
      assert.equal(results[0].revision, item.revision ?? item.change.revision);
      if (item.change)
        assert.deepEqual(
          peer
            .read(A)
            .find(({ entityId }) => entityId === item.change.entityId),
          item.change,
        );
    }
    assert.equal(peer.head(member), item.head);
    if ("ao5Ms" in item) assert.equal(stats(peer.read(A)).ao5Ms, item.ao5Ms);
  }
  assert.equal(peer.head(B), "0");
  assert.equal(
    peer.read(A).find(({ entityId }) => entityId === operations[1].entityId)
      .payload.rawMs,
    8000,
  );
  assert.deepEqual(peer.write(A, operations, null).results, examples.receipts);
});

test("client drains account queue, retains original IDs on loss and recovers expired snapshots with pending work", async () => {
  const peer = peerFixture();
  const store = memoryStore({
    ...emptyRecords(),
    queue: examples.initial.operations,
  });
  const base = peer.transport(A);
  const batches = [];
  let lose = true;
  const adapter = {
    ...base,
    async write(operations, after, active) {
      batches.push(operations.map(({ operationId }) => operationId));
      const reply = await base.write(operations, after, active);
      if (lose) {
        lose = false;
        throw new Error("UNAVAILABLE");
      }
      return reply;
    },
  };
  await assert.rejects(syncTraining(store, adapter, signal), /UNAVAILABLE/u);
  assert.deepEqual((await store.read()).queue, examples.initial.operations);
  const synced = await syncTraining(store, adapter, signal);
  assert.deepEqual(batches[0], [examples.initial.operations[0].operationId]);
  assert.deepEqual(batches[1], batches[0]);
  assert.equal(batches[2].length, 5);
  assert.equal(synced.cursor, "a6");
  assert.deepEqual(synced.queue, []);
  assert.deepEqual(stats(Object.values(projection(synced))), {
    attempts: 5,
    ao5Ms: 10000,
  });

  for (const { step, operation } of examples.cases) {
    if (step === "EDIT" || step === "DELETE") peer.write(A, [operation], null);
  }
  const repeated = {
    ...examples.initial.operations[1],
    entityId: crypto.randomUUID(),
    operationId: crypto.randomUUID(),
    payload: {
      ...fixtureAttempts[0],
      sourceOrder: 6,
      setup: {
        ...fixtureAttempts[0].setup,
        presentationId: crypto.randomUUID(),
      },
    },
  };
  const expired = examples.cases.find(({ step }) => step === "EXPIRED");
  await store.update((data) => {
    data.cursor = expired.after;
    data.queue.push(repeated);
  });
  const recovered = await syncTraining(store, base, signal);
  assert.equal(recovered.cursor, "a9");
  assert.deepEqual(recovered.queue, []);
  assert.equal(
    Object.values(recovered.base).filter(
      ({ kind, payload }) => kind === "ATTEMPT" && payload?.rawMs === 8000,
    ).length,
    2,
  );
  assert.equal(
    Object.values(recovered.base).filter(({ deletedAt }) => deletedAt).length,
    1,
  );
});

test("stale local edit fences dependent edits until explicit rebase with a fresh ID", async () => {
  const peer = peerFixture();
  const store = memoryStore({
    ...emptyRecords(),
    queue: examples.initial.operations,
  });
  await syncTraining(store, peer.transport(A), signal);
  const edit = examples.cases.find(({ step }) => step === "EDIT").operation;
  const stale = examples.cases.find(({ step }) => step === "STALE").operation;
  peer.write(A, [edit], null);
  await store.update((data) => {
    data.queue.push(stale);
    changeAttempt(data, stale.entityId, crypto.randomUUID(), {
      incidents: [],
      override: "OK",
    });
  });
  const blocked = await syncTraining(store, peer.transport(A), signal);
  assert.equal(blocked.conflicts[stale.operationId].reason, "STALE_REVISION");
  assert.equal(blocked.queue.length, 2);
  assert.equal(nextBatch(blocked).length, 0);
  assert.equal(peer.head(A), "7");
  const newId = crypto.randomUUID();
  await store.update((data) => resolveConflict(data, stale.operationId, newId));
  const resolved = await syncTraining(store, peer.transport(A), signal);
  assert.equal(resolved.queue.length, 0);
  assert.equal(peer.head(A), "8");
  assert.equal(
    peer.read(A).find(({ entityId }) => entityId === stale.entityId).payload
      .override,
    "OK",
  );
});

test("transaction model allocates unique order for equal durations and consumes each presentation once", async () => {
  const session = examples.initial.operations[0];
  const data = { ...emptyRecords(), queue: [session] };
  const measurement = { ...fixtureAttempts[0] };
  delete measurement.sourceOrder;
  delete measurement.sessionId;
  delete measurement.mode;
  delete measurement.event;
  const attempt = {
    entityId: crypto.randomUUID(),
    operationId: crypto.randomUUID(),
    sessionId: session.entityId,
    measurement,
  };
  saveAttempt(data, attempt);
  saveAttempt(data, attempt);
  assert.equal(data.queue.length, 2);
  const other = {
    ...attempt,
    entityId: crypto.randomUUID(),
    operationId: crypto.randomUUID(),
  };
  assert.throws(() => saveAttempt(data, other), /PRESENTATION_CONSUMED/u);
  saveAttempt(data, {
    ...other,
    measurement: {
      ...measurement,
      setup: { ...measurement.setup, presentationId: crypto.randomUUID() },
    },
  });
  assert.deepEqual(
    data.queue
      .slice(1)
      .map(({ payload }) => [payload.rawMs, payload.sourceOrder]),
    [
      [8000, 1],
      [8000, 2],
    ],
  );
});

test("a malformed snapshot never replaces the acknowledged base or pending queue", async () => {
  const peer = peerFixture();
  const store = memoryStore({
    ...emptyRecords(),
    queue: examples.initial.operations,
  });
  const base = peer.transport(A);
  await syncTraining(store, base, signal);
  const pending = examples.cases.find(({ step }) => step === "EDIT").operation;
  const expired = examples.cases.find(({ step }) => step === "EXPIRED").after;
  await store.update((records) => {
    records.cursor = expired;
    records.queue.push(pending);
  });
  const before = await store.read();
  const invalid = {
    ...base,
    async *snapshot() {
      const first = (await base.snapshot(signal).next()).value;
      yield { ...first, nextCursor: "repeated-cursor", hasMore: true };
      yield { changes: [], nextCursor: "repeated-cursor", hasMore: true };
    },
  };
  await assert.rejects(
    syncTraining(store, invalid, signal),
    /INVALID_SNAPSHOT/u,
  );
  assert.deepEqual(await store.read(), before);
});

test("a personal best is judged on the committed regular attempts, never on repeats or the attempt itself", () => {
  const data = emptyRecords();
  const session = (mode) => {
    const id = crypto.randomUUID();
    addSession(data, id, crypto.randomUUID(), {
      event: "333",
      mode,
      name: mode,
      createdAt: "2026-12-20T10:00:00.000Z",
    });
    return id;
  };
  const regular = session("REGULAR");
  const repeat = session("REPEAT");
  let minute = 0;
  const save = (sessionId, rawMs, extra = {}) => {
    const entityId = crypto.randomUUID();
    saveAttempt(data, {
      entityId,
      operationId: crypto.randomUUID(),
      sessionId,
      measurement: {
        occurredAt: `2026-12-20T10:${String(++minute).padStart(2, "0")}:00.000Z`,
        rawMs,
        source: "MANUAL",
        inspectionMs: null,
        incidents: [],
        override: null,
        interrupted: false,
        setup: null,
        ...extra,
      },
    });
    const entries = Object.values(projection(data))
      .filter((value) => value.kind === "ATTEMPT")
      .map((value) => ({ id: value.entityId, attempt: value.payload }));
    return newPersonalBest(entries, entityId);
  };
  assert.equal(
    save(regular, 10_000),
    null,
    "first attempt has nothing to beat",
  );
  assert.deepEqual(save(regular, 9_000), { value: 9_000, previous: 10_000 });
  assert.equal(save(regular, 9_000), null, "a tie is not a record");
  assert.equal(save(repeat, 1_000), null, "repeat attempts never celebrate");
  assert.deepEqual(
    save(regular, 8_500),
    { value: 8_500, previous: 9_000 },
    "repeats never become the record to beat",
  );
  assert.equal(
    save(regular, 7_000, { override: "PLUS_TWO" }),
    null,
    "+2 is judged on its effective 9.00",
  );
  assert.deepEqual(save(regular, 6_000, { override: "PLUS_TWO" }), {
    value: 8_000,
    previous: 8_500,
  });
  assert.equal(
    save(regular, 1_000, { override: "DNF" }),
    null,
    "DNF has no result",
  );
  // Another tab committed 7.50 first: the same transaction sees it.
  save(regular, 7_500);
  assert.equal(
    save(regular, 7_900),
    null,
    "a concurrent save in the same account raises the bar",
  );
});

test("sync progress counts committed receipts by operation ID, not queue length", async () => {
  const [session, first] = examples.initial.operations;
  const peer = peerFixture();
  const store = memoryStore({ ...emptyRecords(), queue: [session] });
  const base = peer.transport(A);
  let release;
  const held = new Promise((done) => (release = done));
  const adapter = {
    ...base,
    async write(operations, after, active) {
      const reply = await base.write(operations, after, active);
      if (
        operations.some(
          ({ operationId }) => operationId === session.operationId,
        )
      )
        await held;
      return reply;
    },
  };
  const events = [];
  const running = syncTraining(store, adapter, signal, true, (progress) =>
    events.push(progress),
  );
  await new Promise((done) => setTimeout(done, 20));
  // Another operation is queued in the same account while the response is held.
  await store.update((data) => data.queue.push(first));
  release();
  await running;
  assert.deepEqual(events[0], { done: 0, conflicted: 0, total: 1 });
  assert.deepEqual(
    events[1],
    { done: 1, conflicted: 0, total: 1 },
    "the held receipt counts as soon as it commits",
  );
  assert.deepEqual(
    events.slice(2),
    [
      { done: 1, conflicted: 0, total: 2 },
      { done: 2, conflicted: 0, total: 2 },
    ],
    "a later enqueue joins the count when this sync sends it, and completes only with its receipt",
  );

  // A stale revision is a conflict: it stays queued and is reported, not completed.
  const edit = examples.cases.find(({ step }) => step === "EDIT").operation;
  const stale = examples.cases.find(({ step }) => step === "STALE").operation;
  await syncTraining(store, base, signal);
  peer.write(A, [edit], null);
  await store.update((data) => {
    data.queue.push(stale);
  });
  const conflict = [];
  const done = await syncTraining(store, base, signal, true, (progress) =>
    conflict.push(progress),
  );
  assert.deepEqual(conflict.at(-1), { done: 0, conflicted: 1, total: 1 });
  assert.equal(
    done.queue[0]?.operationId,
    stale.operationId,
    "the conflicted operation keeps its original ID",
  );
});

test("sync progress survives a lost acknowledgement and stops at an account switch", async () => {
  const peer = peerFixture();
  const operations = examples.initial.operations;
  const store = memoryStore({ ...emptyRecords(), queue: operations });
  const base = peer.transport(A);
  let lose = true;
  const losing = {
    ...base,
    async write(batch, after, active) {
      const reply = await base.write(batch, after, active);
      if (lose) {
        lose = false;
        throw new Error("UNAVAILABLE");
      }
      return reply;
    },
  };
  const lost = [];
  await assert.rejects(
    syncTraining(store, losing, signal, true, (progress) =>
      lost.push(progress),
    ),
    /UNAVAILABLE/u,
  );
  assert.deepEqual(
    lost.at(-1),
    { done: 0, conflicted: 0, total: operations.length },
    "no receipt was committed",
  );
  const replay = [];
  await syncTraining(store, losing, signal, true, (progress) =>
    replay.push(progress),
  );
  assert.deepEqual(replay.at(-1), {
    done: operations.length,
    conflicted: 0,
    total: operations.length,
  });

  // A/B switch while A's response is held: the abort wins and nothing more is reported.
  const other = memoryStore({
    ...emptyRecords(),
    queue: operations.map((operation) => ({
      ...operation,
      operationId: crypto.randomUUID(),
    })),
  });
  const switching = new AbortController();
  const holding = {
    ...peerFixture().transport(A),
    async write() {
      switching.abort(new Error("ACCOUNT_SWITCHED"));
      throw switching.signal.reason;
    },
  };
  const afterSwitch = [];
  await assert.rejects(
    syncTraining(other, holding, switching.signal, true, (progress) =>
      afterSwitch.push(progress),
    ),
    /ACCOUNT_SWITCHED/u,
  );
  assert.equal(afterSwitch.length, 1, "only the starting count was reported");
  assert.equal(
    (await other.read()).queue.length,
    operations.length,
    "the queue keeps every original operation",
  );
});

test("a write queued during a held sync joins its outcome: a late rejection is a conflict and leftovers stay pending", async () => {
  const operations = examples.initial.operations;
  const last = operations.at(-1);
  const edit = examples.cases.find(({ step }) => step === "EDIT").operation;
  const stale = examples.cases.find(({ step }) => step === "STALE").operation;
  const remove = examples.cases.find(({ step }) => step === "DELETE").operation;
  const peer = peerFixture();
  const store = memoryStore({
    ...emptyRecords(),
    queue: operations.slice(0, -1),
  });
  const base = peer.transport(A);
  await syncTraining(store, base, signal);
  // Another device moves attempt 1 to revision 2.
  peer.write(A, [edit], null);
  const holding = (id) => {
    let release;
    let waiting;
    const reached = new Promise((done) => (waiting = done));
    const held = new Promise((done) => (release = done));
    return {
      release,
      reached,
      adapter: {
        ...base,
        async write(batch, after, active) {
          const reply = await base.write(batch, after, active);
          if (batch.some(({ operationId }) => operationId === id)) {
            waiting();
            await held;
          }
          return reply;
        },
      },
    };
  };

  // A new attempt is syncing with its response held; another tab of the
  // same account queues a stale edit of attempt 1.
  await store.update((data) => data.queue.push(last));
  const first = holding(last.operationId);
  const events = [];
  const running = syncTraining(store, first.adapter, signal, true, (p) =>
    events.push(p),
  );
  await first.reached;
  await store.update((data) => data.queue.push(stale));
  first.release();
  const records = await running;
  assert.ok(
    records.receipts[last.operationId],
    "the new attempt is acknowledged",
  );
  assert.equal(
    records.receipts[stale.operationId],
    undefined,
    "no receipt is invented",
  );
  assert.equal(records.conflicts[stale.operationId]?.reason, "STALE_REVISION");
  assert.deepEqual(
    records.queue.map(({ operationId }) => operationId),
    [stale.operationId],
    "the rejected edit keeps its ID in the queue",
  );
  assert.deepEqual(events.at(-1), { done: 1, conflicted: 1, total: 2 });

  // A dependent edit queued during the next held sync is fenced behind the
  // conflict: it is never sent, and the sync ends with it pending.
  const dependent = { ...stale, operationId: crypto.randomUUID() };
  const second = holding(remove.operationId);
  await store.update((data) => data.queue.push(remove));
  const pending = [];
  const again = syncTraining(store, second.adapter, signal, true, (p) =>
    pending.push(p),
  );
  await second.reached;
  await store.update((data) => data.queue.push(dependent));
  second.release();
  const after = await again;
  assert.ok(after.receipts[remove.operationId]);
  assert.equal(after.receipts[dependent.operationId], undefined);
  assert.deepEqual(
    pending.at(-1),
    { done: 1, conflicted: 1, total: 3 },
    "the fenced edit is counted as pending, not hidden",
  );
  assert.deepEqual(
    after.queue.map(({ operationId }) => operationId),
    [stale.operationId, dependent.operationId],
  );
});

test("a late write whose response is lost is replayed with the same ID and receipt; repeats stay idempotent", async () => {
  const operations = examples.initial.operations;
  const last = operations.at(-1);
  const peer = peerFixture();
  const store = memoryStore({
    ...emptyRecords(),
    queue: operations.slice(0, 2),
  });
  const base = peer.transport(A);
  let reached;
  const started = new Promise((done) => (reached = done));
  let release;
  const held = new Promise((done) => (release = done));
  const adapter = {
    ...base,
    async write(batch, after, active) {
      const reply = await base.write(batch, after, active);
      if (
        batch.some(
          ({ operationId }) => operationId === operations[0].operationId,
        )
      ) {
        reached();
        await held;
      }
      // The late attempt is committed by the server but its reply is lost.
      if (batch.some(({ operationId }) => operationId === last.operationId))
        throw new Error("UNAVAILABLE");
      return reply;
    },
  };
  const lost = [];
  const running = syncTraining(store, adapter, signal, true, (p) =>
    lost.push(p),
  );
  await started;
  await store.update((data) => data.queue.push(last));
  release();
  await assert.rejects(running, /UNAVAILABLE/u);
  // The session was acknowledged; the attempts wait for their parent, then
  // travel with the late attempt in the batch whose reply is lost.
  assert.deepEqual(lost.at(-1), { done: 1, conflicted: 0, total: 3 });
  assert.equal(
    (await store.read()).queue.at(-1)?.operationId,
    last.operationId,
    "the late attempt stays queued with its original ID",
  );
  const replay = [];
  const records = await syncTraining(store, base, signal, true, (p) =>
    replay.push(p),
  );
  assert.deepEqual(replay.at(-1), { done: 2, conflicted: 0, total: 2 });
  assert.ok(records.receipts[last.operationId]);
  // A repeat of the same operation ID is acknowledged again, never duplicated.
  const repeated = memoryStore({ ...structuredClone(records), queue: [last] });
  const repeat = [];
  const twice = await syncTraining(repeated, base, signal, true, (p) =>
    repeat.push(p),
  );
  assert.deepEqual(repeat.at(-1), { done: 1, conflicted: 0, total: 1 });
  assert.equal(twice.queue.length, 0);
  assert.equal(
    peer.read(A).filter(({ entityId }) => entityId === last.entityId).length,
    1,
    "the server holds one attempt for the replayed ID",
  );
});
