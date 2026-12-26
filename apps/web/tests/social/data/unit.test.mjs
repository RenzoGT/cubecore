import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { buildSchema, parse, validate } from "graphql";
import {
  createSocialClient,
  socialOperations,
  SocialError,
} from "../../../features/social/data/index.ts";

const date = "2026-10-01T12:00:00Z";
const viewer = (id) => ({
  id,
  handle: "synthetic",
  displayName: "Synthetic",
  createdAt: date,
});
const json = (data, status = 200, headers) =>
  Response.json(data, { status, headers });
const issue = (code, props = {}) => ({
  errors: [
    { message: "redacted by the client", extensions: { code, ...props } },
  ],
});
const page = { nodes: [], pageInfo: { endCursor: null, hasNextPage: false } };
const receipt = { postId: "opaque receipt id", revision: 1, deleted: false };
const creation = () => ({
  candidate: {
    caption: "Synthetic",
    requestFeedback: false,
    audience: "MEMBERS",
    share: [],
  },
  idempotencyKey: "wire key",
  previewId: "wire preview",
});

function mockSession(t, social, options = {}) {
  const abort = new AbortController();
  let session = { viewerId: "A", generation: 1, signal: abort.signal };
  const state = {
    member: "A",
    expired: false,
    refreshes: 0,
    requests: 0,
    puts: 0,
  };
  const client = createSocialClient({
    getSession: () => session,
    uploadOrigin: "https://upload.example.test:8443",
    whileOpen: options.whileOpen,
  });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    init.signal?.throwIfAborted();
    if (url === "/auth/refresh") {
      state.refreshes++;
      state.expired = false;
      state.member = options.renewAs ?? state.member;
      return json({ data: { session: {} } });
    }
    if (init.method === "PUT") {
      state.puts++;
      return options.put(url, init);
    }
    const { operationName, variables } = JSON.parse(init.body);
    if (!operationName) {
      return state.expired
        ? json(issue("UNAUTHENTICATED"), 401)
        : json({ data: { me: viewer(state.member) } });
    }
    assert.equal(url, "/graphql");
    assert.equal(init.credentials, "same-origin");
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers["X-CubeCore-CSRF"], "1");
    state.requests++;
    return social(operationName, variables, init, state);
  });
  return {
    client,
    state,
    remount() {
      abort.abort();
      session = {
        ...session,
        generation: 2,
        signal: new AbortController().signal,
      };
    },
  };
}

function isError(code, outcome = "rejected") {
  return (error) =>
    error instanceof SocialError &&
    error.code === code &&
    error.outcome === outcome;
}

test("all 24 standalone operations validate and count expanded fields against the complete SDL", async () => {
  const dir = new URL("../../../../../services/api/schema/", import.meta.url);
  const names = (await readdir(dir))
    .filter((name) => name.endsWith(".graphql"))
    .sort();
  const schema = buildSchema(
    (
      await Promise.all(
        names.map((name) => readFile(new URL(name, dir), "utf8")),
      )
    ).join("\n"),
  );
  const operations = Object.entries(socialOperations);
  assert.equal(operations.length, 24);
  for (const [field, binding] of operations) {
    const { definitions } = parse(binding.query);
    const roots = definitions.filter(
      ({ kind }) => kind === "OperationDefinition",
    );
    assert.equal(roots.length, 1);
    const [operation] = roots;
    assert.equal(operation.name.value, binding.name);
    assert.deepEqual(
      operation.selectionSet.selections.map(
        (selection) => selection.name.value,
      ),
      [field],
    );
    const fragments = new Map(
      definitions
        .filter(({ kind }) => kind === "FragmentDefinition")
        .map((fragment) => [fragment.name.value, fragment.selectionSet]),
    );
    function count({ selections }) {
      return selections.reduce(
        (sum, item) =>
          sum +
          (item.kind === "FragmentSpread"
            ? count(fragments.get(item.name.value))
            : 1 + (item.selectionSet ? count(item.selectionSet) : 0)),
        0,
      );
    }
    assert.equal(count(operation.selectionSet), binding.selectionCount);
    assert.ok(binding.selectionCount <= 128);
    assert.deepEqual(validate(schema, parse(binding.query)), []);
  }
});

for (const status of [200, 401]) {
  test(
    "one same-account renewal for HTTP " +
      status +
      " replays identical sanitized arguments",
    async (t) => {
      const original = creation();
      original.candidate.draftPrivateData = "synthetic private";
      const accepted = [];
      const { client, state } = mockSession(
        t,
        (name, variables, init, runtime) => {
          accepted.push(init.body);
          assert.equal(name, "CreatePost");
          assert.equal(variables.candidate.draftPrivateData, undefined);
          assert.equal(variables.candidate.caption, "Synthetic");
          if (runtime.requests === 1) {
            runtime.expired = true;
            original.candidate.caption = "Newer local edit";
            return json(issue("UNAUTHENTICATED"), status);
          }
          return json({ data: { createPost: receipt } });
        },
      );
      assert.deepEqual(await client.createPost(original), receipt);
      assert.equal(state.refreshes, 1);
      assert.ok(accepted[0] === accepted[1]);
    },
  );
}

test("concurrent requests share the existing renewal lock and a new viewer cannot replay A's write", async (t) => {
  const { client, state } = mockSession(
    t,
    () => {
      throw new Error("Unexpected social call");
    },
    { renewAs: "B" },
  );
  state.expired = true;
  await Promise.all([
    assert.rejects(client.createPost(creation()), isError("SESSION_CHANGED")),
    assert.rejects(
      client.postFeed({ kind: "SAVED" }),
      isError("SESSION_CHANGED"),
    ),
  ]);
  assert.equal(state.refreshes, 1);
  assert.equal(state.requests, 0);
});

test("a second authentication denial closes the request and nested auth errors never replay", async (t) => {
  const { client, state } = mockSession(t, (name) => {
    if (name === "CreatePost") return json(issue("UNAUTHENTICATED"), 401);
    return json({
      data: null,
      errors: [
        {
          path: ["setPostSaved", "author"],
          extensions: { code: "UNAUTHENTICATED" },
        },
      ],
    });
  });
  await assert.rejects(
    client.createPost(creation()),
    isError("UNAUTHENTICATED"),
  );
  assert.equal(state.requests, 2);
  await assert.rejects(
    client.setPostSaved({ postId: "post", operationId: "key", saved: true }),
    isError("UNAUTHENTICATED", "unknown"),
  );
  assert.equal(state.requests, 3);
});

test("explicit null, partial responses, rate limits and unknown mutations stay distinct", async (t) => {
  let next;
  const { client, state } = mockSession(t, () => next());
  next = () => json({ data: { post: null } });
  assert.equal(await client.post({ id: "opaque.id" }), null);
  next = () =>
    json({
      data: { postFeed: page },
      ...issue("RATE_LIMITED", { retryAfterSeconds: 13 }),
    });
  await assert.rejects(
    client.postFeed({ kind: "SAVED" }),
    (error) => isError("RATE_LIMITED")(error) && error.retryAfterSeconds === 13,
  );
  next = () => json(null, 429, { "Retry-After": "7" });
  await assert.rejects(
    client.postFeed({ kind: "SAVED" }),
    (error) => isError("RATE_LIMITED")(error) && error.retryAfterSeconds === 7,
  );
  next = () => json(issue("INVALID_INPUT", { reason: "ATTEMPT_INELIGIBLE" }));
  await assert.rejects(
    client.createPost(creation()),
    (error) =>
      isError("INVALID_INPUT")(error) && error.reason === "ATTEMPT_INELIGIBLE",
  );
  next = () => json(issue("UNRECOGNIZED"));
  await assert.rejects(
    client.createPost(creation()),
    isError("INVALID_RESPONSE", "unknown"),
  );
  next = () => json({ data: { createPost: { postId: "p", revision: 1 } } });
  await assert.rejects(
    client.createPost(creation()),
    isError("INVALID_RESPONSE", "unknown"),
  );
  next = () => {
    throw new TypeError("untrusted transport detail");
  };
  await assert.rejects(
    client.createPost(creation()),
    (error) =>
      isError("TRANSPORT", "unknown")(error) && error.message === "TRANSPORT",
  );
  assert.equal(state.requests, 7);
});

test("Profile encodes named follower page variables and preserves omitted defaults", async (t) => {
  const { client } = mockSession(t, (name, variables) => {
    assert.equal(name, "Profile");
    assert.deepEqual(variables, expected);
    return json({ data: { profile: null } });
  });
  let expected = { handle: "synthetic" };
  assert.equal(await client.profile(expected), null);
  expected = {
    handle: "synthetic",
    followersFirst: 10,
    followersAfter: "opaque cursor",
  };
  assert.equal(await client.profile(expected), null);
  expected = {
    handle: "synthetic",
    followersFirst: null,
    followersAfter: null,
  };
  assert.equal(await client.profile(expected), null);
});

test("relationship errors preserve SELF_FOLLOW and INVALID_INPUT reasons", async (t) => {
  const { client } = mockSession(t, (name) =>
    json(
      issue("BAD_USER_INPUT", {
        reason: name === "RequestFollow" ? "SELF_FOLLOW" : "INVALID_INPUT",
      }),
    ),
  );
  await assert.rejects(
    client.requestFollow({ memberId: "A" }),
    (error) =>
      isError("BAD_USER_INPUT")(error) && error.reason === "SELF_FOLLOW",
  );
  await assert.rejects(
    client.updateProfile({ input: {} }),
    (error) =>
      isError("BAD_USER_INPUT")(error) && error.reason === "INVALID_INPUT",
  );
});

for (const skewMinutes of [-2, 2, 16]) {
  test(
    "server enforces media expiry with device offset " + skewMinutes + " min",
    async (t) => {
      const serverNow = Date.parse(date);
      t.mock.method(Date, "now", () => serverNow + skewMinutes * 60_000);
      const playbackExpiry = new Date(serverNow + 60_000).toISOString();
      const uploadExpiry = new Date(serverNow + 15 * 60_000).toISOString();
      let putStatus = 204;
      let playbackExpiresAt = playbackExpiry;
      const { client, state } = mockSession(
        t,
        (name) => {
          if (name === "PostMediaGrant") {
            return json({
              data: {
                postMediaGrant: {
                  url: "/media/view?grant=synthetic",
                  expiresAt: playbackExpiresAt,
                },
              },
            });
          }
          return json({
            data: {
              beginUpload: {
                upload: {
                  mediaId: "opaque",
                  state: "UPLOADING",
                  bytesExpected: 3,
                  bytesReceived: 0,
                  uploadExpiresAt: uploadExpiry,
                  failure: null,
                },
                capability: {
                  url: "/media/upload?grant=synthetic",
                  expiresAt: uploadExpiry,
                  contentType: "video/webm",
                },
              },
            },
          });
        },
        { put: () => new Response(null, { status: putStatus }) },
      );
      const media = () =>
        client.postMediaGrant({ postId: "opaque", purpose: "PLAYBACK" });
      assert.equal((await media()).expiresAt, playbackExpiry);
      const { capability } = await client.beginUpload({
        input: { operationId: "opaque", bytes: 3, mediaType: "WEBM" },
      });
      assert.equal(capability.expiresAt, uploadExpiry);
      const input = {
        capability,
        file: new Blob(["123"], { type: "video/webm" }),
      };
      await client.putUpload(input);
      putStatus = 404;
      await assert.rejects(client.putUpload(input), isError("GRANT_EXPIRED"));
      assert.equal(state.puts, 2);
      playbackExpiresAt = "invalid date";
      await assert.rejects(media(), isError("INVALID_RESPONSE"));
    },
  );
}

test("safe integer milliseconds are preserved and malformed projections fail closed", () => {
  const result = {
    source: "TIMER",
    event: "333",
    rawMs: Number.MAX_SAFE_INTEGER,
    penalty: "OK",
    effectiveMs: Number.MAX_SAFE_INTEGER,
    scramble: null,
    method: null,
    equipment: null,
    ao5: { dnf: true, effectiveMs: null },
    ao12: null,
  };
  const preview = {
    previewId: "opaque",
    expiresAt: date,
    caption: "",
    audience: "MEMBERS",
    requestFeedback: false,
    shared: [],
    excluded: [],
    lesson: null,
    media: null,
    result,
    solve: false,
  };
  assert.deepEqual(socialOperations.previewPost.decode(preview).result, result);
  for (const rawMs of [Number.MAX_SAFE_INTEGER + 1, 0.5, -1, undefined])
    assert.throws(() =>
      socialOperations.previewPost.decode({
        ...preview,
        result: { ...result, rawMs },
      }),
    );
});

test("late responses and already-aborted calls cannot cross generations", async (t) => {
  const scope = mockSession(t, () => {
    scope.remount();
    return json({ data: { createPost: receipt } });
  });
  await assert.rejects(
    scope.client.createPost(creation()),
    isError("SESSION_CHANGED", "unknown"),
  );
  await assert.rejects(
    scope.client.createPost(creation()),
    isError("SESSION_CHANGED"),
  );
  const cancelled = new DOMException("Cancelled", "AbortError");
  await assert.rejects(
    scope.client.postFeed({ kind: "SAVED" }, AbortSignal.abort(cancelled)),
    (error) => error === cancelled,
  );
});

test("upload requires a current client grant, exact type, length and origin", async (t) => {
  let url = "/media/upload?grant=synthetic%2Bopaque";
  let expiresAt = new Date(Date.now() + 60_000).toISOString();
  let holdTransfer = false;
  const started = Promise.withResolvers();
  const { client, state } = mockSession(
    t,
    () =>
      json({
        data: {
          beginUpload: {
            upload: {
              mediaId: "opaque",
              state: "UPLOADING",
              bytesExpected: 3,
              bytesReceived: 0,
              uploadExpiresAt: expiresAt,
              failure: null,
            },
            capability: { url, expiresAt, contentType: "video/webm" },
          },
        },
      }),
    {
      put: (path, init) => {
        assert.ok(
          path ===
            "https://upload.example.test:8443/media/upload?grant=synthetic%2Bopaque",
        );
        assert.equal(init.credentials, "omit");
        assert.equal(init.redirect, "error");
        assert.equal(init.referrerPolicy, "no-referrer");
        assert.equal(init.headers["Content-Type"], "video/webm");
        assert.equal(init.body.size, 3);
        if (holdTransfer) {
          return new Promise((resolve, reject) => {
            init.signal.addEventListener(
              "abort",
              () => reject(init.signal.reason),
              { once: true },
            );
            started.resolve();
          });
        }
        return new Response(null, { status: 204 });
      },
    },
  );
  const begin = () =>
    client.beginUpload({
      input: { operationId: "opaque", bytes: 3, mediaType: "WEBM" },
    });
  const file = new Blob(["123"], { type: "video/webm" });
  const { capability } = await begin();
  await assert.rejects(
    client.putUpload({ capability: { ...capability }, file }),
    isError("INVALID_GRANT"),
  );
  await assert.rejects(
    client.putUpload({ capability, file: file.slice(0, 2) }),
    isError("INVALID_INPUT"),
  );
  await assert.rejects(
    client.putUpload({
      capability,
      file: new Blob(["123"], { type: "video/mp4" }),
    }),
    isError("UNSUPPORTED_MEDIA_TYPE"),
  );
  const abort = new AbortController();
  await assert.rejects(
    client.putUpload(
      { capability, file, onProgress: () => abort.abort() },
      abort.signal,
    ),
    { name: "AbortError" },
  );
  for (const bad of [
    "//evil.example.test/media/upload?grant=x",
    "https://upload.example.test:8444/media/upload?grant=x",
    "https://upload.example.test:8443@evil.example.test/media/upload?grant=x",
    "https://upload.example.test:8443/media/upload?grant=x#fragment",
    "/auth/refresh?grant=x",
  ]) {
    url = bad;
    const denied = await begin();
    await assert.rejects(
      client.putUpload({ capability: denied.capability, file }),
      isError("INVALID_GRANT"),
    );
  }
  expiresAt = "invalid date";
  await assert.rejects(begin(), isError("INVALID_RESPONSE", "unknown"));
  assert.equal(state.puts, 0);
  const progress = [];
  await client.putUpload({
    capability,
    file,
    onProgress: (...bytes) => progress.push(bytes),
  });
  assert.deepEqual(progress, [
    [0, 3],
    [3, 3],
  ]);
  holdTransfer = true;
  const stop = new AbortController();
  const interrupted = client.putUpload(
    { capability, file, onProgress: (...bytes) => progress.push(bytes) },
    stop.signal,
  );
  await started.promise;
  stop.abort();
  await assert.rejects(interrupted, { name: "AbortError" });
  assert.deepEqual(progress.at(-1), [0, 3]);
});

test("neither a request nor a renewal leaves once the device's account has changed", async (t) => {
  let open = true;
  const whileOpen = () => async (send) => {
    if (!open) throw new Error("ACCESS_LOCKED");
    return send();
  };
  let refuse = true;
  const { client, state } = mockSession(
    t,
    (name, variables, init, state) => {
      if (!refuse) return json({ data: { postFeed: page } });
      refuse = false;
      state.expired = true;
      open = false;
      return json(issue("UNAUTHENTICATED"), 401);
    },
    { whileOpen },
  );
  const read = () => client.postFeed({ kind: "SAVED" });
  // The control: an expired access is renewed once.
  state.expired = true;
  refuse = false;
  await read();
  assert.equal(state.refreshes, 1);

  open = false;
  state.expired = true;
  await assert.rejects(read(), isError("SESSION_CHANGED"));
  // The access is still valid. The operation stays here all the same.
  state.expired = false;
  const requests = state.requests;
  await assert.rejects(read(), isError("SESSION_CHANGED"));
  assert.equal(state.requests, requests);
  // The access expires, and the account changes, during the operation.
  open = true;
  refuse = true;
  await assert.rejects(read(), isError("SESSION_CHANGED"));
  assert.equal(state.requests, requests + 1);
  assert.equal(state.refreshes, 1);
});
