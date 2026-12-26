/* global setImmediate */
// What Learn, the social client and the Timer send while this device signs out,
// also while offline training is turned on. The gate, its fence, the session
// lock and the sign-out are the real ones. The server, the viewer it names, its
// signing key and the storage under the gate are synthetic.
//   node --test apps/web/tests/social/integration/dispatch.test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  readPaths,
  writeProgress,
} from "../../../features/learning/path-client.ts";
import { createSocialClient } from "../../../features/social/data/index.ts";
import { transitionAccess } from "../../../features/training/browser-access.ts";
import {
  encodeBytes,
  signProof,
  thumbprint,
} from "../../../features/training/be2-grant.ts";
import {
  accountStore,
  installationRecord,
  readGate,
} from "../../../features/training/database.ts";
import {
  installationFor,
  restoreEnrollment,
} from "../../../features/training/enrollment.ts";
import {
  graphqlTrainingTransport,
  verifiedTrainingBoundary,
} from "../../../features/training/graphql-transport.ts";
import { emptyRecords } from "../../../features/training/records.ts";
import { syncTraining } from "../../../features/training/sync.ts";
import {
  enrollTraining,
  logoutAcknowledged,
  logoutTraining,
  trainingSession,
  whileGate,
} from "../../../features/training/training-session.ts";
import {
  closureLimitMs,
  deadlineIn,
} from "../../../features/web2/open-views.ts";

/** The part of IndexedDB that the gate uses. A transaction ends when idle. */
function memoryDatabase() {
  const stores = new Map();
  return {
    transaction(names) {
      const tx = { error: null };
      let waiting = 0;
      let aborted = false;
      const settle = () =>
        queueMicrotask(() => waiting === 0 && !aborted && tx.oncomplete());
      tx.abort = () => {
        aborted = true;
        queueMicrotask(() => tx.onabort());
      };
      tx.objectStore = (name) => {
        assert.ok(names.includes(name));
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name);
        return {
          get(key) {
            const request = {};
            waiting++;
            setImmediate(() => {
              request.result = structuredClone(store.get(key));
              request.onsuccess();
              waiting--;
              settle();
            });
            return request;
          },
          put: (value, key) => void store.set(key, structuredClone(value)),
          add(value, key) {
            assert.equal(store.has(key), false);
            store.set(key, structuredClone(value));
          },
        };
      };
      return tx;
    },
  };
}

/** A promise that the test settles, for one moment in a request's life. */
function moment() {
  let reach;
  let go;
  const reached = new Promise((resolve) => (reach = resolve));
  const released = new Promise((resolve) => (go = resolve));
  return { reached, go, pass: () => (reach(), released) };
}

const never = new AbortController().signal;
const progress = {
  kind: "done",
  input: {
    operationId: "operation",
    pathId: "path",
    stepId: "step",
    expectedRevision: 0,
    done: true,
  },
};
const page = { nodes: [], pageInfo: { endCursor: null, hasNextPage: false } };
const refused =
  (outcome = "rejected") =>
  (error) =>
    error.code === "SESSION_CHANGED" && error.outcome === outcome;
const changed = (error) => error.kind === "changed";

const examples = JSON.parse(
  await readFile(
    new URL(
      "../../../../../docs/harness/training-v1/examples.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const [operation] = examples.initial.operations;
const synced = {
  syncTraining: {
    results: [
      {
        __typename: "TrainingReceipt",
        status: "APPLIED",
        operationId: operation.operationId,
        entityId: operation.entityId,
        revision: operation.expectedRevision + 1,
        sequence: "1",
      },
    ],
    page: { changes: [], nextCursor: null, hasMore: false },
  },
};
const locked = { message: "ACCESS_LOCKED" };

/** Each `run` sends one operation, named as in the log below. */
const clients = {
  "Learn read": {
    sends: "learnPaths",
    data: { learnPaths: [] },
    run: ({ learn }) => readPaths("en", learn, never),
    unsent: changed,
    unused: changed,
  },
  "Learn progress": {
    sends: "setLearnStepDone",
    data: {
      setLearnStepDone: { operationId: "operation", appliedRevision: 1 },
    },
    run: ({ learn }) => writeProgress(progress, learn, never),
    unsent: changed,
    unused: changed,
  },
  "Social read": {
    sends: "postFeed",
    data: { postFeed: page },
    run: ({ social }) => social.postFeed({ kind: "SAVED" }),
    unsent: refused(),
    unused: refused(),
  },
  "Social write": {
    sends: "createPost",
    data: { createPost: { postId: "post", revision: 1, deleted: false } },
    run: ({ social }) =>
      social.createPost({
        candidate: {
          caption: "Synthetic",
          requestFeedback: false,
          audience: "MEMBERS",
          share: [],
        },
        idempotencyKey: "key",
        previewId: "preview",
      }),
    unsent: refused(),
    // The server may have applied it, so it is not reported as refused.
    unused: refused("unknown"),
  },
  "Timer write": {
    sends: "syncTraining",
    data: synced,
    run: ({ timer }) => timer.write([operation], null, never),
    unsent: locked,
    unused: locked,
  },
  "Timer changes": {
    sends: "trainingChanges",
    data: { trainingChanges: synced.syncTraining.page },
    run: ({ timer }) => timer.pull(null, never),
    unsent: locked,
    unused: locked,
  },
  "Timer snapshot": {
    sends: "trainingSnapshot",
    data: { trainingSnapshot: { ...synced.syncTraining.page, watermark: "0" } },
    run: ({ timer }) => Array.fromAsync(timer.snapshot(never)),
    unsent: locked,
    unused: locked,
  },
};

const answers = {
  viewer: {
    me: {
      id: "A",
      handle: "synthetic",
      displayName: "Synthetic",
      createdAt: "2026-12-25T12:00:00Z",
    },
  },
  beginUpload: {
    beginUpload: {
      upload: {
        mediaId: "media",
        state: "UPLOADING",
        bytesExpected: 3,
        bytesReceived: 0,
        uploadExpiresAt: "2026-12-25T13:00:00Z",
        failure: null,
      },
      capability: {
        url: "/media/upload?grant=synthetic",
        expiresAt: "2026-12-25T13:00:00Z",
        contentType: "video/mp4",
      },
    },
  },
  ...Object.fromEntries(
    Object.values(clients).map(({ sends, data }) => [sends, data]),
  ),
};
/** The path, or for GraphQL the one field that the request asks for. */
function named(url, { body }) {
  if (url !== "/graphql") return url;
  const { query } = JSON.parse(body);
  const fields = Object.keys(answers).filter((name) =>
    new RegExp("\\b" + name + "\\(", "u").test(query),
  );
  assert.ok(fields.length < 2, query);
  return fields[0] ?? "viewer";
}

const offline = {
  nonce: "/auth/offline/nonce",
  enroll: "/auth/offline/enroll",
  keys: "/auth/offline/keys",
};
const signer = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign", "verify"],
);
const kid = "synthetic";
/** The server's side of offline training, for member A. */
const authority = {
  [offline.nonce]: () => ({ data: { nonce: "n".repeat(43) } }),
  async [offline.enroll]({ body }) {
    const { installationId, publicKey } = JSON.parse(body);
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + 86_400;
    const encode = (value) =>
      encodeBytes(new TextEncoder().encode(JSON.stringify(value)));
    const message = [
      { alg: "ES256", typ: "cubecore-offline+jwt", kid },
      {
        v: "training-v1",
        iss: "cubecore-api",
        aud: "cubecore-offline",
        scope: "training:local",
        sub: "A",
        ins: installationId,
        cnf: { jkt: await thumbprint(publicKey) },
        jti: crypto.randomUUID(),
        iat,
        exp,
      },
    ]
      .map(encode)
      .join(".");
    const signature = encodeBytes(await signProof(signer.privateKey, message));
    return {
      data: {
        grant: message + "." + signature,
        keyId: kid,
        expiresAt: new Date(exp * 1000).toISOString(),
      },
    };
  },
  async [offline.keys]() {
    const { x, y } = await crypto.subtle.exportKey("jwk", signer.publicKey);
    const key = { kty: "EC", crv: "P-256", x, y, kid, alg: "ES256" };
    return { keys: [{ ...key, use: "sig" }] };
  },
};

const session = { viewerId: "A", generation: "generation", signal: never };

/** Opens the gate for member A, as a sign-in does once other views closed. */
async function signedIn(db) {
  const { id } = await installationFor(db, "A");
  const closing = deadlineIn(closureLimitMs);
  return transitionAccess(
    db,
    "A",
    id,
    Date.now(),
    false,
    undefined,
    undefined,
    closing,
  );
}

/**
 * Member A on this device, with an open gate. `log` lists what leaves, in
 * order. `hold` stops at a request, before its answer.
 */
async function device(t, hold = {}) {
  const locks = navigator.locks;
  t.mock.getter(globalThis, "navigator", () => ({ onLine: true, locks }));
  const db = memoryDatabase();
  const gate = await signedIn(db);
  const log = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    init.signal?.throwIfAborted();
    const name = init.method === "PUT" ? "upload" : named(url, init);
    log.push(name);
    await hold[name]?.pass();
    if (name === "upload") return new Response(null, { status: 204 });
    return Response.json(
      (await authority[name]?.(init)) ?? { data: answers[name] ?? {} },
    );
  });
  const whileOpen = (signal) => whileGate(db, gate.generation, signal);
  return {
    db,
    log,
    ...timerOf(db, gate),
    learn: { member: "A", signal: never, writeSignal: never, whileOpen },
    social: createSocialClient({
      getSession: () => session,
      uploadOrigin: "https://upload.example.test",
      whileOpen,
    }),
  };
}

/** The Timer's own transport and records, for the member of this gate. */
function timerOf(db, gate) {
  const access = { ...gate, mode: "ONLINE", until: Date.now() + 120_000 };
  return {
    timer: graphqlTrainingTransport(verifiedTrainingBoundary(db, access), true),
    store: accountStore(db, access),
    access,
  };
}

/** Resolves once this device has recorded the sign-out. */
function signOut(db) {
  let done;
  const stored = new Promise((resolve) => {
    done = logoutTraining(db, resolve);
  });
  return { stored, done };
}

for (const [name, { sends, run, unsent, unused }] of Object.entries(clients)) {
  test(name + ": leaves and is used while the account is open", async (t) => {
    const on = await device(t);
    await run(on);
    assert.equal(on.log.filter((entry) => entry === sends).length, 1);
    assert.equal(on.log[0], "viewer", "the member is confirmed first");
  });

  test(name + ": does not leave after a stored sign-out", async (t) => {
    const viewer = moment();
    const on = await device(t, { viewer });
    const request = run(on);
    // The request holds the session lock and the server still names A.
    await viewer.reached;
    const leaving = signOut(on.db);
    await leaving.stored;
    assert.equal((await readGate(on.db)).logoutPending, true);
    viewer.go();
    await assert.rejects(request, unsent);
    await leaving.done;
    assert.equal(on.log.includes(sends), false);
    assert.equal(on.log.at(-1), "/auth/logout", "the sign-out then completes");
    assert.equal((await readGate(on.db)).logoutPending, false);
  });

  test(name + ": a reply after a stored sign-out is not used", async (t) => {
    const reply = moment();
    const on = await device(t, { [sends]: reply });
    const request = run(on);
    await reply.reached;
    // The sign-out is stored while the reply is pending: no wait for it.
    const leaving = signOut(on.db);
    await leaving.stored;
    reply.go();
    await assert.rejects(request, unused);
    await leaving.done;
    assert.equal(on.log.filter((entry) => entry === sends).length, 1);
  });

  test(name + ": does not leave under a newer gate", async (t) => {
    const viewer = moment();
    const on = await device(t, { viewer });
    const request = run(on);
    await viewer.reached;
    await signedIn(on.db);
    viewer.go();
    await assert.rejects(request, unsent);
    assert.equal(on.log.includes(sends), false);
  });
}

test("an upload does not leave after a stored sign-out", async (t) => {
  const on = await device(t);
  const { capability } = await on.social.beginUpload({
    input: { operationId: "operation", bytes: 3, mediaType: "MP4" },
  });
  const file = new Blob(["abc"], { type: "video/mp4" });
  await on.social.putUpload({ capability, file });
  assert.equal(on.log.filter((entry) => entry === "upload").length, 1);
  const leaving = signOut(on.db);
  await leaving.stored;
  await assert.rejects(on.social.putUpload({ capability, file }), refused());
  await leaving.done;
  assert.equal(on.log.filter((entry) => entry === "upload").length, 1);
});

// The Timer also asks the gate before it sends. Another tab can store its
// sign-out after that answer and before the request.
for (const name of ["Timer write", "Timer changes", "Timer snapshot"])
  test(
    name + ": does not leave when the sign-out follows its last check",
    async (t) => {
      const on = await device(t);
      const boundary = verifiedTrainingBoundary(on.db, on.access);
      let checks = 0;
      let leaving;
      const timer = graphqlTrainingTransport(
        {
          ...boundary,
          async check() {
            await boundary.check();
            if (++checks !== 2) return;
            leaving = signOut(on.db);
            await leaving.stored;
          },
        },
        true,
      );
      const { run, sends } = clients[name];
      await assert.rejects(run({ timer }), locked);
      await leaving.done;
      assert.equal(checks, 2);
      assert.deepEqual(on.log, ["viewer", "/auth/logout"], sends);
    },
  );

for (const [when, request] of [
  ["before it leaves", "viewer"],
  ["before its reply", "syncTraining"],
])
  test(`a sign-out ${when} keeps the queue, and the same operation is sent again`, async (t) => {
    const held = moment();
    const hold = { [request]: held };
    const on = await device(t, hold);
    await on.store.update((records) =>
      Object.assign(records, emptyRecords(), { queue: [operation] }),
    );
    const syncing = syncTraining(on.store, on.timer, never);
    await held.reached;
    const leaving = signOut(on.db);
    await leaving.stored;
    held.go();
    await assert.rejects(syncing, locked);
    await leaving.done;
    const sends = () =>
      on.log.filter((entry) => entry === "syncTraining").length;
    assert.equal(sends(), request === "viewer" ? 0 : 1);
    const before = sends();

    // The same member signs in again on this device.
    const gate = await signedIn(on.db);
    const { timer, store } = timerOf(on.db, gate);
    assert.deepEqual((await store.read()).queue, [operation]);
    const records = await syncTraining(store, timer, never);
    assert.equal(sends(), before + 1);
    assert.deepEqual(records.queue, []);
    assert.ok(records.receipts[operation.operationId]);
  });

test("a snapshot asks for no further page after a stored sign-out", async (t) => {
  const on = await device(t);
  const { trainingSnapshot } = answers.trainingSnapshot;
  answers.trainingSnapshot = {
    trainingSnapshot: {
      ...trainingSnapshot,
      hasMore: true,
      nextCursor: "next",
    },
  };
  t.after(() => (answers.trainingSnapshot = { trainingSnapshot }));
  const pages = on.timer.snapshot(never);
  assert.equal((await pages.next()).value.hasMore, true);
  const leaving = signOut(on.db);
  await leaving.stored;
  await assert.rejects(pages.next(), locked);
  await leaving.done;
  assert.equal(
    on.log.filter((entry) => entry === "trainingSnapshot").length,
    1,
  );
});

test("a sign-out counts as acknowledged only after the server's answer", async (t) => {
  const failing = {
    pass: async () => {
      throw new TypeError("Failed to fetch");
    },
  };
  const hold = { "/auth/logout": failing, viewer: failing };
  const on = await device(t, hold);
  assert.equal(await logoutAcknowledged(on.db), false);
  await assert.rejects(signOut(on.db).done, TypeError);
  assert.equal(await logoutAcknowledged(on.db), false);

  // Trying again without the connection changes nothing.
  await assert.rejects(trainingSession(on.db, never), TypeError);
  assert.equal(await logoutAcknowledged(on.db), false);

  // The sign-out gets through, and the check after it does not.
  delete hold["/auth/logout"];
  assert.equal(await trainingSession(on.db, never), null);
  assert.equal(await logoutAcknowledged(on.db), true);
  assert.equal((await readGate(on.db)).member, null);
});

const enrollment = Object.values(offline);
const sentOffline = (log) => log.filter((name) => enrollment.includes(name));

/**
 * Stores a sign-out after the request in `held` was answered, and only once the
 * next one, `next`, waits to leave. Every earlier check has passed by then. A
 * request that does not wait has left, and ends this too.
 */
async function signOutBefore(on, held, next) {
  const gateLock = "cubecore-training-gate-write-v1";
  await held.reached;
  const busy = moment();
  void navigator.locks.request(gateLock, busy.pass);
  await busy.reached;
  // Waits for the gate, and so nothing is stored yet.
  const leaving = signOut(on.db);
  held.go();
  const waiting = async () =>
    (await navigator.locks.query()).pending.filter(
      ({ name }) => name === gateLock,
    ).length;
  while ((await waiting()) < 2 && !on.log.includes(next))
    await new Promise((resolve) => setImmediate(resolve));
  assert.equal((await readGate(on.db)).member, "A");
  busy.go();
  await leaving.stored;
  return leaving;
}

test("offline training is turned on while the account is open", async (t) => {
  const on = await device(t);
  await enrollTraining(on.db, on.access);
  assert.deepEqual(on.log, ["viewer", ...enrollment]);
  const gate = await readGate(on.db);
  assert.equal((await restoreEnrollment(on.db, gate)).subject, "A");

  // The next check online asks for the keys again and keeps the permission.
  const online = await trainingSession(on.db, never);
  assert.equal(online.mode, "ONLINE");
  assert.ok(online.grantUntil > Date.now());
  assert.deepEqual(on.log.slice(4), ["viewer", offline.keys]);

  // Without a connection it opens the Timer, and nothing is sent.
  const { locks } = navigator;
  t.mock.getter(globalThis, "navigator", () => ({ onLine: false, locks }));
  assert.equal((await trainingSession(on.db, never)).mode, "LOCAL_ONLY");
  assert.equal(on.log.length, 6);
});

for (const [index, next] of enrollment.entries()) {
  const before = ["viewer", ...enrollment][index];

  test(`${next}: does not leave when the sign-out follows the last check`, async (t) => {
    const held = moment();
    const on = await device(t, { [before]: held });
    const enrolling = enrollTraining(on.db, on.access);
    const refusal = assert.rejects(enrolling, locked);
    const leaving = await signOutBefore(on, held, next);
    await refusal;
    await leaving.done;
    assert.deepEqual(on.log, [
      "viewer",
      ...enrollment.slice(0, index),
      "/auth/logout",
    ]);
    assert.equal((await installationRecord(on.db, "A")).enrollment, undefined);
  });

  test(`${next}: does not leave under a newer gate`, async (t) => {
    const held = moment();
    const on = await device(t, { [before]: held });
    const enrolling = enrollTraining(on.db, on.access);
    await held.reached;
    await signedIn(on.db);
    held.go();
    await assert.rejects(enrolling, locked);
    assert.deepEqual(sentOffline(on.log), enrollment.slice(0, index));
    assert.equal((await installationRecord(on.db, "A")).enrollment, undefined);
  });

  test(`${next}: a reply after a stored sign-out is not used, and work stays`, async (t) => {
    const reply = moment();
    const hold = { [next]: reply };
    const on = await device(t, hold);
    await on.store.update((records) =>
      Object.assign(records, emptyRecords(), { queue: [operation] }),
    );
    const { id } = await installationRecord(on.db, "A");
    const enrolling = enrollTraining(on.db, on.access);
    await reply.reached;
    // Stored while the reply is pending: a sign-out does not wait for it.
    const leaving = signOut(on.db);
    await leaving.stored;
    reply.go();
    await assert.rejects(enrolling, locked);
    await leaving.done;
    assert.deepEqual(sentOffline(on.log), enrollment.slice(0, index + 1));
    const stored = await installationRecord(on.db, "A");
    assert.equal(stored.enrollment, undefined);

    // The same member signs in again, finds the queue and turns it on.
    delete hold[next];
    const gate = await signedIn(on.db);
    const { store, access } = timerOf(on.db, gate);
    assert.deepEqual((await store.read()).queue, [operation]);
    await enrollTraining(on.db, access);
    assert.equal((await restoreEnrollment(on.db, gate)).installation, id);
    assert.deepEqual((await store.read()).queue, [operation]);
  });
}

test("the keys of an enrolled device are not asked for after a sign-out", async (t) => {
  const hold = {};
  const on = await device(t, hold);
  await enrollTraining(on.db, on.access);
  const stored = await installationRecord(on.db, "A");
  on.log.length = 0;
  hold.viewer = moment();
  const checking = trainingSession(on.db, never);
  const leaving = await signOutBefore(on, hold.viewer, offline.keys);
  assert.equal(await checking, null);
  await leaving.done;
  assert.deepEqual(on.log, ["viewer", "/auth/logout"]);
  // The record stays. Its permission belongs to the gate that ended.
  const { enrollment: kept } = await installationRecord(on.db, "A");
  assert.deepEqual(kept, stored.enrollment);
  assert.equal(await restoreEnrollment(on.db, await signedIn(on.db)), null);
});
