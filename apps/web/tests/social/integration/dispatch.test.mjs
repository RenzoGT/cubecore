/* global setImmediate */
// What Learn and the social client send while this device signs out. The gate,
// its fence, the session lock and the sign-out are the real ones. The server,
// the viewer it names and the storage under the gate are synthetic.
//   node --test apps/web/tests/social/integration/dispatch.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readPaths,
  writeProgress,
} from "../../../features/learning/path-client.ts";
import { createSocialClient } from "../../../features/social/data/index.ts";
import { transitionAccess } from "../../../features/training/browser-access.ts";
import { readGate } from "../../../features/training/database.ts";
import {
  logoutTraining,
  whileGate,
} from "../../../features/training/training-session.ts";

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

const session = { viewerId: "A", generation: "generation", signal: never };

/**
 * Member A on this device, with an open gate. `log` lists what leaves, in
 * order. `hold` stops at a request, before its answer.
 */
async function device(t, hold = {}) {
  const locks = navigator.locks;
  t.mock.getter(globalThis, "navigator", () => ({ onLine: true, locks }));
  const db = memoryDatabase();
  const gate = await transitionAccess(db, "A", "installation", Date.now());
  const log = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    init.signal?.throwIfAborted();
    const name = init.method === "PUT" ? "upload" : named(url, init);
    log.push(name);
    await hold[name]?.pass();
    if (name === "upload") return new Response(null, { status: 204 });
    return Response.json({ data: answers[name] ?? {} });
  });
  const whileOpen = (signal) => whileGate(db, gate.generation, signal);
  return {
    db,
    log,
    learn: { member: "A", signal: never, writeSignal: never, whileOpen },
    social: createSocialClient({
      getSession: () => session,
      uploadOrigin: "https://upload.example.test",
      whileOpen,
    }),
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
    await transitionAccess(on.db, "A", "installation", Date.now());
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
