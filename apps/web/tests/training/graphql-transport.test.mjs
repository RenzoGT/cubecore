import { setImmediate } from "node:timers";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { accountStore } from "../../features/training/database.ts";
import { graphqlTrainingTransport } from "../../features/training/graphql-transport.ts";
import {
  hasTrainingControl,
  validTrainingSetup,
  validTrainingText,
} from "../../features/training/entry-text.ts";
import { addSession, emptyRecords } from "../../features/training/records.ts";
import { nextBatch, syncTraining } from "../../features/training/sync.ts";

const examples = JSON.parse(
  await readFile(
    new URL(
      "../../../../docs/harness/training-v1/examples.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const [create, attempt] = examples.initial.operations;
const signal = new AbortController().signal;
const member = "fixture-a";
const ready = { kind: "ready", viewer: { id: member } };
const emptyPage = { changes: [], nextCursor: null, hasMore: false };
const response = (data) => Response.json({ data });
const error = (code, reason, status = 200) =>
  Response.json(
    {
      errors: [{ extensions: { code, reason } }],
    },
    { status },
  );

function boundary(overrides = {}) {
  let active = false;
  return {
    member,
    async lock(run) {
      assert.equal(active, false);
      active = true;
      try {
        return await run();
      } finally {
        active = false;
      }
    },
    async check() {
      assert.equal(active, true);
    },
    async viewer() {
      return ready;
    },
    async renew() {
      throw new Error("Unexpected renewal");
    },
    whileOpen: () => (send) => send(),
    isLocked: () => active,
    ...overrides,
  };
}

function adapter(request, session = boundary(), writesEnabled = true) {
  const delays = [];
  const transport = graphqlTrainingTransport(session, writesEnabled, {
    async request(path, init) {
      assert.equal(session.isLocked(), true);
      assert.equal(path, "/graphql");
      assert.equal(init.method, "POST");
      assert.equal(init.cache, "no-store");
      assert.equal(init.credentials, "same-origin");
      assert.equal(init.headers["X-CubeCore-CSRF"], "1");
      assert.equal(init.headers.Authorization, undefined);
      return request(JSON.parse(init.body), init.signal);
    },
    wait: async (ms) => {
      delays.push(ms);
    },
    random: () => 0.5,
  });
  return { transport, delays };
}

function memoryStore(records = emptyRecords()) {
  let current = structuredClone(records);
  return {
    async read() {
      return structuredClone(current);
    },
    async update(write) {
      const next = structuredClone(current);
      write(next);
      current = next;
      return structuredClone(current);
    },
  };
}

const receipt = (operation, index = 0) => ({
  __typename: "TrainingReceipt",
  operationId: operation.operationId,
  status: "APPLIED",
  entityId: operation.entityId,
  revision: operation.expectedRevision + 1,
  sequence: String(index + 1),
});
const synced = (results, page = emptyPage) =>
  response({ syncTraining: { results, page } });
const sessionChange = {
  kind: create.kind,
  entityId: create.entityId,
  revision: 1,
  sequence: "1",
  committedAt: create.payload.createdAt,
  deletedAt: null,
  payload: create.payload,
};

test("BE3 receipts are positional, match operation IDs, and derive kind from the submitted operation", async () => {
  const operations = [create, attempt];
  const expected = operations.map(receipt);
  const { transport } = adapter(({ query, variables }) => {
    assert.match(query, /^mutation SyncTraining/u);
    assert.deepEqual(variables, { operations, after: null });
    return synced(expected);
  });
  assert.deepEqual(
    (await transport.write(operations, null, signal)).results,
    expected.map(({ __typename, ...result }, i) => {
      assert.equal(__typename, "TrainingReceipt");
      return { ...result, kind: operations[i].kind };
    }),
  );
  for (const results of [
    expected.toReversed(),
    expected.slice(1),
    [{ ...expected[0], operationId: "wrong" }, expected[1]],
  ]) {
    const { transport: invalid } = adapter(() => synced(results));
    await assert.rejects(
      invalid.write(operations, null, signal),
      /INVALID_SYNC_RESULT/u,
    );
  }
});

for (const [reason, code, currentRevision] of [
  ["STALE_REVISION", "CONFLICT", 0],
  ["ID_REUSED", "CONFLICT", null],
  ["INVALID_INPUT", "BAD_USER_INPUT", null],
  ["PARENT_MISSING", "BAD_USER_INPUT", null],
]) {
  test("BE3 preserves " + reason + " when current is null", async () => {
    const { transport } = adapter(() =>
      synced([
        {
          __typename: "TrainingRejection",
          status: "REJECTED",
          operationId: create.operationId,
          reason,
          code,
          currentRevision,
          current: null,
        },
      ]),
    );
    const result = await syncTraining(
      memoryStore({ ...emptyRecords(), queue: [create] }),
      transport,
      signal,
    );
    assert.deepEqual(result.queue, [create]);
    assert.equal(result.conflicts[create.operationId].current, undefined);
    assert.equal(
      result.conflicts[create.operationId].currentRevision,
      currentRevision ?? undefined,
    );
    assert.equal(result.conflicts[create.operationId].reason, reason);
  });
}

test("CURSOR_EXPIRED installs a consistent snapshot and resumes from its final change cursor", async () => {
  const calls = [];
  const { transport } = adapter(({ query, variables }) => {
    calls.push(variables.after);
    if (query.startsWith("query TrainingSnapshot")) {
      return response({
        trainingSnapshot:
          variables.after === null
            ? {
                watermark: "2",
                changes: [sessionChange],
                nextCursor: "snapshot-1",
                hasMore: true,
              }
            : {
                watermark: "2",
                changes: [
                  {
                    ...sessionChange,
                    sequence: "2",
                    kind: "ATTEMPT",
                    entityId: attempt.entityId,
                    payload: attempt.payload,
                  },
                ],
                nextCursor: "changes-2",
                hasMore: false,
              },
      });
    }
    if (variables.after === "expired")
      return error("CONFLICT", "CURSOR_EXPIRED");
    return response({
      trainingChanges: { ...emptyPage, nextCursor: variables.after },
    });
  });
  const local = { ...emptyRecords(), cursor: "expired", queue: [create] };
  const result = await syncTraining(
    memoryStore(local),
    transport,
    signal,
    false,
  );
  assert.deepEqual(calls, ["expired", null, "snapshot-1", "changes-2"]);
  assert.equal(result.cursor, "changes-2");
  assert.equal(result.lastSequence, "2");
  assert.equal(Object.keys(result.base).length, 2);
  assert.deepEqual(result.queue, [create]);
});

for (const [name, pages] of [
  [
    "changed watermark",
    [
      {
        watermark: "1",
        changes: [sessionChange],
        nextCursor: "snapshot-1",
        hasMore: true,
      },
      { watermark: "2", changes: [], nextCursor: "changes-2", hasMore: false },
    ],
  ],
  [
    "missing intermediate cursor",
    [
      {
        watermark: "1",
        changes: [sessionChange],
        nextCursor: null,
        hasMore: true,
      },
    ],
  ],
]) {
  test(
    "snapshot " + name + " leaves base, cursor and queue intact",
    async () => {
      const original = {
        ...emptyRecords(),
        base: { sentinel: sessionChange },
        cursor: "expired",
        queue: [create],
      };
      const store = memoryStore(original);
      let step = 0;
      const { transport } = adapter(({ query }) =>
        query.startsWith("query TrainingSnapshot")
          ? response({ trainingSnapshot: pages[step++] })
          : error("CONFLICT", "CURSOR_EXPIRED"),
      );
      await assert.rejects(
        syncTraining(store, transport, signal, false),
        /INVALID_SNAPSHOT/u,
      );
      assert.deepEqual(await store.read(), original);
    },
  );
}

for (const status of [200, 401]) {
  test(
    "HTTP " +
      status +
      " auth failure renews once and retries the identical request",
    async () => {
      let sent = 0;
      let renewals = 0;
      const session = boundary({
        async viewer() {
          return sent === 1 && !renewals ? { kind: "expired" } : ready;
        },
        async renew() {
          renewals++;
          return ready;
        },
      });
      const calls = [];
      const { transport } = adapter((body) => {
        calls.push(body);
        return sent++ === 0
          ? error("UNAUTHENTICATED", undefined, status)
          : synced([receipt(create)]);
      }, session);
      const result = await syncTraining(
        memoryStore({ ...emptyRecords(), queue: [create] }),
        {
          ...transport,
          async pull() {
            return emptyPage;
          },
        },
        signal,
      );
      assert.deepEqual(calls, [calls[0], calls[0]]);
      assert.equal(renewals, 1);
      assert.equal(result.queue.length, 0);
    },
  );
}

for (const [name, failure] of [
  ["INVALID_CURSOR", () => error("BAD_USER_INPUT", "INVALID_CURSOR")],
  ["UNAVAILABLE", () => error("UNAVAILABLE")],
  [
    "TimeoutError",
    () => {
      throw new DOMException("expired", "TimeoutError");
    },
  ],
  ["PAYLOAD_TOO_LARGE", () => new Response("too big", { status: 413 })],
]) {
  test(name + " backs off with jitter and preserves the queue", async () => {
    const original = { ...emptyRecords(), cursor: "kept", queue: [create] };
    const store = memoryStore(original);
    let requests = 0;
    const { transport, delays } = adapter(() => {
      requests++;
      return failure();
    });
    await assert.rejects(
      syncTraining(store, transport, signal),
      (issue) => issue.name === name || issue.message === name,
    );
    assert.deepEqual(await store.read(), original);
    assert.deepEqual(delays, [275, 475]);
    assert.equal(requests, 3);
  });
}

test("HTTP 200 with data and errors never acknowledges", async () => {
  const { transport } = adapter(() =>
    Response.json({
      data: { syncTraining: { results: [receipt(create)], page: emptyPage } },
      errors: [
        { extensions: { code: "BAD_USER_INPUT", reason: "INVALID_OPERATION" } },
      ],
    }),
  );
  const store = memoryStore({ ...emptyRecords(), queue: [create] });
  await assert.rejects(
    syncTraining(store, transport, signal),
    /INVALID_OPERATION/u,
  );
  assert.deepEqual((await store.read()).queue, [create]);
});

test("write gate blocks mutations while allowing same-member pulls", async () => {
  const { transport } = adapter(
    ({ query }) => {
      assert.match(query, /^query TrainingChanges/u);
      return response({ trainingChanges: emptyPage });
    },
    boundary(),
    false,
  );
  await assert.rejects(
    transport.write([create], null, signal),
    /TRAINING_WRITES_DISABLED/u,
  );
  const result = await syncTraining(
    memoryStore({ ...emptyRecords(), queue: [create] }),
    transport,
    signal,
    false,
  );
  assert.deepEqual(result.queue, [create]);
});

test("an available cookie for B cannot send an operation queued for A", async () => {
  const { transport } = adapter(
    () => assert.fail("A's request must not send as B"),
    boundary({
      async viewer() {
        return { kind: "ready", viewer: { id: "fixture-b" } };
      },
    }),
  );
  await assert.rejects(
    transport.write([create], null, signal),
    /ACCESS_LOCKED/u,
  );
});

test("an acknowledgement switched to B during response decoding cannot update A or B", async () => {
  const initial = { ...emptyRecords(), queue: [create] };
  const access = {
    member,
    generation: "generation-a",
    installation: "installation-a",
    until: 1000,
  };
  let gate = { ...access, observedAt: 1 };
  const accounts = new Map([
    [member, initial],
    ["fixture-b", emptyRecords()],
  ]);
  // Drive the actual AccountStore with the minimal asynchronous IDB request surface it uses.
  const fakeDatabase = {
    transaction(names, mode) {
      assert.deepEqual(names, ["gate", "accounts"]);
      assert.equal(mode, "readwrite");
      let aborted = false;
      const tx = {
        abort() {
          aborted = true;
          queueMicrotask(() => tx.onabort());
        },
        objectStore(name) {
          return {
            get(key) {
              const result =
                name === "gate" ? gate : structuredClone(accounts.get(key));
              const request = { result };
              queueMicrotask(() => request.onsuccess());
              return request;
            },
            put() {
              assert.equal(name, "gate");
            },
          };
        },
      };
      setImmediate(() => {
        if (!aborted) tx.oncomplete();
      });
      return tx;
    },
  };
  const store = accountStore(fakeDatabase, access, () => 2);
  const session = boundary();
  const { transport } = adapter(
    () => ({
      status: 200,
      async json() {
        assert.equal(session.isLocked(), false);
        gate = {
          member: "fixture-b",
          generation: "generation-b",
          installation: "installation-b",
          observedAt: 2,
        };
        return {
          data: {
            syncTraining: { results: [receipt(create)], page: emptyPage },
          },
        };
      },
    }),
    session,
  );
  await assert.rejects(
    syncTraining(store, transport, signal),
    /ACCESS_LOCKED/u,
  );
  assert.deepEqual(accounts.get(member), initial);
  assert.deepEqual(accounts.get("fixture-b"), emptyRecords());
});

test("new entry text uses Unicode code points and retains existing queued text", () => {
  assert.equal(validTrainingText("🟩".repeat(100), 100), true);
  assert.equal(validTrainingText("🟩".repeat(101), 100), false);
  assert.equal(validTrainingText("\u2003", 100), false);
  assert.equal(hasTrainingControl("R\tU"), true);
  assert.equal(validTrainingText("Name\u0085", 100), false);
  assert.equal(
    validTrainingSetup({
      source: "GENERATED",
      generator: "🟩".repeat(64),
      version: "1",
      notation: "R".repeat(1000),
    }),
    true,
  );
  assert.equal(
    validTrainingSetup({
      source: "GENERATED",
      generator: "cube",
      version: "1".repeat(65),
      notation: "R U",
    }),
    false,
  );
  const prior = {
    ...create,
    payload: { ...create.payload, name: "Legacy\tname" },
  };
  const records = { ...emptyRecords(), queue: [prior] };
  assert.throws(
    () =>
      addSession(records, create.entityId, create.operationId, prior.payload),
    /SESSION_NAME/u,
  );
  assert.deepEqual(nextBatch(records), [prior]);
});

test("an oversized head operation is surfaced without pulling and is never rewritten", async () => {
  const tooLarge = {
    ...create,
    payload: { ...create.payload, name: "🟩".repeat(68_000) },
  };
  const original = { ...emptyRecords(), queue: [tooLarge] };
  const store = memoryStore(original);
  const { transport } = adapter(() =>
    assert.fail("no traffic for an oversized command"),
  );
  await assert.rejects(
    syncTraining(store, transport, signal),
    /OPERATION_TOO_LARGE/u,
  );
  assert.deepEqual(await store.read(), original);
});

test("the released transport sends more than twenty incidents unchanged", async () => {
  const incidents = Array.from({ length: 21 }, () => ({
    id: crypto.randomUUID(),
    reason: "FINISH",
    penalty: "PLUS_TWO",
  }));
  const operation = { ...attempt, payload: { ...attempt.payload, incidents } };
  const { transport } = adapter(({ variables }) => {
    assert.deepEqual(variables.operations, [operation]);
    return synced([receipt(operation)]);
  });
  assert.equal(
    (await transport.write([operation], null, signal)).results[0].kind,
    "ATTEMPT",
  );
});
