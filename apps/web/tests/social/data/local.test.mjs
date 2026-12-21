import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { request } from "node:http";
import process from "node:process";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
  createSocialClient,
  SocialError,
} from "../../../features/social/data/index.ts";
import { SyncTrainingDocument } from "../../../features/training/generated/training.ts";

const [, , origin, control] = process.argv;
const localhost = /^http:\/\/(?:localhost|127\.0\.0\.1):[1-9]\d{0,4}$/u;
if (!localhost.test(origin ?? "") || !localhost.test(control ?? ""))
  throw new Error(
    "Pass the API origin and control URL for the disposable BE4 loopback listeners",
  );

const raw = globalThis.fetch;
const active = new AsyncLocalStorage();

// BE2 counts sign-in mail by TCP peer. Give batches of synthetic actors
// distinct loopback sources on the mail-triggering request.
function exchangeFrom(url, options, headers, localAddress) {
  return new Promise((resolve, reject) => {
    const exchange = request(
      url,
      {
        family: 4,
        localAddress,
        method: options.method,
        headers: Object.fromEntries(headers),
        signal: options.signal,
      },
      (response) => {
        const responseHeaders = new Headers();
        for (const [name, value] of Object.entries(response.headersDistinct)) {
          for (const field of value) responseHeaders.append(name, field);
        }
        Array.fromAsync(response)
          .then((chunks) => {
            resolve(
              new Response(Buffer.concat(chunks), {
                status: response.statusCode,
                headers: responseHeaders,
              }),
            );
          })
          .catch(reject);
      },
    );
    exchange.on("error", reject);
    exchange.end(options.body);
  });
}

async function wire(path, options = {}) {
  const actor = active.getStore();
  const url = new URL(path, origin);
  if (url.origin !== origin) throw new Error("Unexpected test origin");
  const headers = new Headers(options.headers);
  if (options.method && options.method !== "GET") headers.set("Origin", origin);
  if (options.credentials === "same-origin" && actor) {
    headers.set(
      "Cookie",
      Array.from(actor.cookies, ([key, value]) => key + "=" + value).join("; "),
    );
  }
  const response =
    actor?.mailSource && url.pathname === "/auth/login/exchange"
      ? await exchangeFrom(url, options, headers, actor.mailSource)
      : await raw(url, { ...options, headers });
  if (options.credentials === "same-origin" && actor) {
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(";", 1)[0].split("=", 2);
      if (value) actor.cookies.set(name, value);
      else actor.cookies.delete(name);
    }
  }
  if (
    actor?.dropCreate &&
    typeof options.body === "string" &&
    JSON.parse(options.body).operationName === "CreatePost"
  ) {
    actor.dropCreate = false;
    if (response.status !== 200)
      throw new Error("Unexpected publish transport status");
    await response.arrayBuffer();
    throw new TypeError("Simulated missing acknowledgement");
  }
  return response;
}

async function json(path, payload) {
  const response = await wire(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CubeCore-CSRF": "1" },
    body: JSON.stringify(payload),
  });
  const envelope = await response.json();
  if (!response.ok || envelope.errors?.length || !envelope.data)
    throw new Error(
      "Fixture setup failed at " + path + " with HTTP " + response.status,
    );
  return envelope.data;
}

async function signup(label, suffix, { existing, mailSource } = {}) {
  const actor = existing ?? {
    cookies: new Map(),
    scope: new AbortController(),
    mailSource,
  };
  return active.run(actor, async () => {
    const handle = "web4_" + label + suffix;
    const email = handle + "@example.test";
    const proofResponse = await raw(new URL("/proof", control), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: handle, email }),
    });
    const { proof } = await proofResponse.json();
    await json("/auth/login/start", {});
    const exchange = await json("/auth/login/exchange", {
      method: "PASSWORD",
      proof,
    });
    const mail = await raw(
      new URL("/mail?to=" + encodeURIComponent(email), control),
    );
    const { Code } = await mail.json();
    await json("/auth/signup/verify", {
      challengeId: exchange.challenge.id,
      code: Code,
    });
    await json("/auth/signup/complete", {
      handle,
      displayName: "Synthetic member",
      ageConfirmed: true,
    });
    const { me } = await json("/graphql", { query: "{ me { id } }" });
    actor.id = me.id;
    actor.handle = handle;
    actor.client = createSocialClient({
      getSession: () => ({
        viewerId: me.id,
        generation: 1,
        signal: actor.scope.signal,
      }),
      uploadOrigin: origin,
    });
    actor.run = (fn) => active.run(actor, () => fn(actor.client));
    return actor;
  });
}

function rejected(code, outcome = "rejected") {
  return (error) =>
    error instanceof SocialError &&
    error.code === code &&
    error.outcome === outcome;
}

test(
  "BE4 live SOCIAL-02–05 and PROFILE-02–06 with three synthetic accounts",
  { timeout: 135_000 },
  async (t) => {
    t.mock.method(globalThis, "fetch", wire);
    const suffix = randomUUID().slice(0, 6);
    const a = await signup("a", suffix);
    const b = await signup("b", suffix);
    const c = await signup("c", suffix);

    // Losing only the access cookie exercises real BE2 recovery under its existing lock.
    b.cookies.delete("__Host-cubecore_access");
    const [profile, other] = await Promise.all([
      b.run((web) => web.profile({ handle: b.handle })),
      b.run((web) => web.profile({ handle: c.handle })),
    ]);
    assert.ok(profile?.isViewer && !other?.isViewer);

    await a.run((web) =>
      web.updateProfile({ input: { visibility: "PRIVATE" } }),
    );
    assert.equal(
      (await b.run((web) => web.requestFollow({ memberId: a.id })))
        .viewerFollowState,
      "PENDING",
    );
    assert.equal(
      (await b.run((web) => web.profile({ handle: a.handle }))).followers,
      null,
    );
    await assert.rejects(
      c.run((web) => web.decideFollow({ accept: true, requesterId: b.id })),
      rejected("NOT_FOUND"),
    );
    assert.equal(
      (await a.run((web) => web.followRequests({}))).nodes.length,
      1,
    );
    assert.equal(
      await a.run((web) =>
        web.decideFollow({ accept: true, requesterId: b.id }),
      ),
      "ACCEPTED",
    );
    assert.equal(
      (await a.run((web) => web.requestFollow({ memberId: c.id })))
        .viewerFollowState,
      "ACCEPTED",
    );
    assert.equal(
      (await a.run((web) => web.unfollow({ memberId: c.id })))
        .viewerFollowState,
      "NONE",
    );

    const training = JSON.parse(
      await readFile(
        new URL(
          "../../../../../docs/harness/training-v1/examples.json",
          import.meta.url,
        ),
      ),
    );
    const { syncTraining } = await a.run(() =>
      json("/graphql", {
        query: SyncTrainingDocument,
        variables: { operations: training.initial.operations, after: null },
      }),
    );
    assert.ok(
      syncTraining.results.every((result) => result.status === "APPLIED"),
    );

    const clip = await readFile(
      new URL(
        "../../../../../services/api/internal/testsupport/mediadata/blue.mp4",
        import.meta.url,
      ),
    );
    const file = new Blob([clip], { type: "video/mp4" });
    const abandoned = await a.run((web) =>
      web.beginUpload({
        input: {
          operationId: randomUUID(),
          bytes: file.size,
          mediaType: "MP4",
        },
      }),
    );
    assert.ok(abandoned.capability);
    assert.equal(
      (
        await a.run((web) =>
          web.abandonUpload({
            mediaId: abandoned.upload.mediaId,
            operationId: randomUUID(),
          }),
        )
      ).state,
      "EXPIRED",
    );
    await assert.rejects(
      a.run((web) => web.putUpload({ capability: abandoned.capability, file })),
      rejected("GRANT_EXPIRED"),
    );
    const args = {
      input: { operationId: randomUUID(), bytes: file.size, mediaType: "MP4" },
    };
    const upload = await a.run((web) => web.beginUpload(args));
    assert.ok(upload.capability !== null);
    assert.equal(
      (await a.run((web) => web.beginUpload(args))).upload.mediaId,
      upload.upload.mediaId,
    );
    const { mediaId } = upload.upload;
    await assert.rejects(
      b.run((web) => web.uploadStatus({ mediaId })),
      rejected("UNAVAILABLE"),
    );
    await assert.rejects(
      b.run((web) => web.putUpload({ capability: upload.capability, file })),
      rejected("INVALID_GRANT"),
    );
    const attempt = syncTraining.results.find(
      (result) => result.entityId === training.initial.operations[1].entityId,
    );
    assert.ok(attempt);
    const candidate = {
      caption: "Synthetic solve",
      requestFeedback: true,
      audience: "MEMBERS",
      mediaId,
      attempt: { attemptId: attempt.entityId, revision: attempt.revision },
      share: ["SCRAMBLE"],
      lesson: null,
    };
    await assert.rejects(
      a.run((web) => web.previewPost({ candidate })),
      rejected("MEDIA_NOT_READY"),
    );
    const progress = [];
    await a.run((web) =>
      web.putUpload({
        capability: upload.capability,
        file,
        onProgress: (loaded, total) => progress.push([loaded, total]),
      }),
    );
    assert.deepEqual(progress, [
      [0, file.size],
      [file.size, file.size],
    ]);
    await a.run((web) =>
      web.putUpload({ capability: upload.capability, file }),
    );
    const deadline = Date.now() + 15_000;
    let state;
    do {
      state = await a.run((web) => web.uploadStatus({ mediaId }));
      if (state.state !== "PROCESSING") break;
      await setTimeout(250);
    } while (Date.now() < deadline);
    assert.equal(state.state, "READY");
    assert.equal(state.bytesReceived, file.size);

    const preview = await a.run((web) => web.previewPost({ candidate }));
    assert.ok(preview.solve && preview.result?.source === "TIMER");
    assert.equal(preview.audience, "APPROVED_FOLLOWERS");
    assert.equal(preview.result.ao5, null);
    assert.equal(
      (await b.run((web) => web.postFeed({ kind: "FOLLOWING" }))).nodes.length,
      0,
    );

    const confirm = {
      candidate,
      previewId: preview.previewId,
      idempotencyKey: randomUUID(),
    };
    a.dropCreate = true;
    await assert.rejects(
      a.run((web) => web.createPost(confirm)),
      rejected("TRANSPORT", "unknown"),
    );
    const [receipt, replay] = await Promise.all([
      a.run((web) => web.createPost(confirm)),
      a.run((web) => web.createPost(confirm)),
    ]);
    assert.deepEqual(replay, receipt);
    const { postId } = receipt;
    await assert.rejects(
      a.run((web) =>
        web.createPost({
          ...confirm,
          candidate: { ...candidate, caption: "Different intent" },
        }),
      ),
      rejected("IDEMPOTENCY_CONFLICT"),
    );
    assert.deepEqual(
      (await b.run((web) => web.postFeed({ kind: "FOLLOWING" }))).nodes.map(
        (post) => post.id,
      ),
      [postId],
    );
    assert.equal(
      (await b.run((web) => web.postFeed({ kind: "DISCOVERY" }))).nodes.length,
      0,
    );
    assert.equal(
      (await b.run((web) => web.post({ id: postId }))).media.id,
      mediaId,
    );
    await assert.rejects(
      c.run((web) => web.post({ id: postId })),
      rejected("UNAVAILABLE"),
    );

    for (const reaction of ["LIKE", "CLAP", null]) {
      const result = await b.run((web) =>
        web.setPostReaction({ postId, reaction, operationId: randomUUID() }),
      );
      assert.equal(result.viewerReaction, reaction);
      assert.equal(result.reactionCount, reaction === null ? 0 : 1);
    }
    await b.run((web) =>
      web.setPostReaction({
        postId,
        reaction: "FIRE",
        operationId: randomUUID(),
      }),
    );
    assert.equal(
      (await a.run((web) => web.postReactions({ postId }))).nodes[0].kind,
      "FIRE",
    );
    await assert.rejects(
      b.run((web) => web.postReactions({ postId })),
      rejected("UNAVAILABLE"),
    );
    const root = await b.run((web) =>
      web.addPostComment({
        postId,
        text: "Synthetic comment",
        operationId: randomUUID(),
      }),
    );
    const reply = await a.run((web) =>
      web.addPostComment({
        postId,
        parentId: root.id,
        text: "Synthetic reply",
        operationId: randomUUID(),
      }),
    );
    assert.equal(
      (await b.run((web) => web.postComments({ postId, parentId: root.id })))
        .nodes[0].id,
      reply.id,
    );
    await assert.rejects(
      b.run((web) =>
        web.addPostComment({
          postId,
          parentId: reply.id,
          text: "Too deep",
          operationId: randomUUID(),
        }),
      ),
      rejected("INVALID_INPUT"),
    );
    assert.equal(
      (
        await b.run((web) =>
          web.setPostSaved({ postId, saved: true, operationId: randomUUID() }),
        )
      ).viewerSaved,
      true,
    );
    assert.equal(
      (await a.run((web) => web.postFeed({ kind: "SAVED" }))).nodes.length,
      0,
    );
    assert.equal(
      (await b.run((web) => web.postFeed({ kind: "SAVED" }))).nodes.length,
      1,
    );

    const poster = await b.run((web) =>
      web.postMediaGrant({ postId, purpose: "POSTER" }),
    );
    const playback = await b.run((web) =>
      web.postMediaGrant({ postId, purpose: "PLAYBACK" }),
    );
    const media = (grant, headers) =>
      wire(grant.url, { headers, credentials: "omit" });
    const posterResponse = await media(poster);
    assert.equal(posterResponse.status, 200);
    await posterResponse.arrayBuffer();
    const range = await media(playback, { Range: "bytes=0-7" });
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 8);

    assert.equal(
      await a.run((web) => web.removeFollower({ memberId: b.id })),
      true,
    );
    assert.equal(
      (await b.run((web) => web.profile({ handle: a.handle }))).canViewContent,
      false,
    );
    for (const kind of ["FOLLOWING", "SAVED"]) {
      assert.equal(
        (await b.run((web) => web.postFeed({ kind }))).nodes.length,
        0,
      );
    }
    await assert.rejects(
      b.run((web) => web.post({ id: postId })),
      rejected("UNAVAILABLE"),
    );
    await assert.rejects(
      b.run((web) => web.postComments({ postId })),
      rejected("UNAVAILABLE"),
    );
    await assert.rejects(
      b.run((web) => web.postMediaGrant({ postId, purpose: "PLAYBACK" })),
      rejected("UNAVAILABLE"),
    );
    const stillValid = await media(playback, { Range: "bytes=0-7" });
    assert.equal(stillValid.status, 206);
    await stillValid.arrayBuffer();

    const edit = {
      postId,
      expectedRevision: receipt.revision,
      candidate: {
        caption: "Edited synthetic solve",
        audience: "APPROVED_FOLLOWERS",
      },
    };
    const editPreview = await a.run((web) => web.previewPostEdit(edit));
    assert.deepEqual(editPreview.result, preview.result);
    const edited = await a.run((web) =>
      web.editPost({
        ...edit,
        previewId: editPreview.previewId,
        operationId: randomUUID(),
      }),
    );
    assert.equal(edited.revision, receipt.revision + 1);
    assert.equal(
      await a.run((web) =>
        web.setMemberBlocked({
          memberId: b.id,
          blocked: true,
          operationId: randomUUID(),
        }),
      ),
      true,
    );
    await assert.rejects(
      b.run((web) => web.profile({ handle: a.handle })),
      rejected("NOT_FOUND"),
    );
    assert.ok(
      (
        await a.run((web) =>
          web.deletePost({
            postId,
            expectedRevision: edited.revision,
            operationId: randomUUID(),
          }),
        )
      ).deleted,
    );
    await assert.rejects(
      a.run((web) => web.post({ id: postId })),
      rejected("UNAVAILABLE"),
    );

    const previousClient = a.client;
    await signup("d", suffix, { existing: a });
    await assert.rejects(
      a.run(() =>
        previousClient.deletePost({
          postId,
          expectedRevision: edited.revision,
          operationId: randomUUID(),
        }),
      ),
      rejected("SESSION_CHANGED"),
    );

    await setTimeout(
      Math.max(0, Date.parse(playback.expiresAt) - Date.now() + 500),
    );
    const expired = await media(playback, { Range: "bytes=0-7" });
    assert.equal(expired.status, 404);
  },
);

test(
  "PROFILE-02–05 pages accepted followers and binds cursors to viewer and connection",
  { timeout: 60_000 },
  async (t) => {
    t.mock.method(globalThis, "fetch", wire);
    const suffix = randomUUID().slice(0, 6);
    const owner = await signup("owner", suffix, { mailSource: "127.0.0.2" });
    await owner.run((web) =>
      web.updateProfile({ input: { visibility: "PRIVATE" } }),
    );
    const accepted = [];
    const pending = [];
    for (let index = 0; index < 26; index++) {
      const mailSource = "127.0.0." + (3 + Math.floor(index / 5));
      const actor = await signup("peer" + index, suffix, { mailSource });
      const requested = await actor.run((web) =>
        web.requestFollow({ memberId: owner.id }),
      );
      assert.equal(requested.viewerFollowState, "PENDING");
      if (index < 23) {
        const decided = await owner.run((web) =>
          web.decideFollow({
            requesterId: actor.id,
            accept: true,
          }),
        );
        assert.equal(decided, "ACCEPTED");
        accepted.push(actor);
      } else {
        pending.push(actor);
      }
    }

    const fetchProfile = (args = {}, viewer = owner) =>
      viewer.run((web) => web.profile({ handle: owner.handle, ...args }));
    const defaultPage = await fetchProfile();
    assert.equal(defaultPage.followerCount, accepted.length);
    assert.equal(defaultPage.followers.nodes.length, 20);
    assert.equal(defaultPage.followers.pageInfo.hasNextPage, true);
    const defaultCursor = defaultPage.followers.pageInfo.endCursor;
    assert.ok(defaultCursor);

    const seen = [];
    const sizes = [];
    let after = null;
    for (;;) {
      assert.ok(sizes.length < 3, "Follower pagination failed to finish");
      const { followers } = await fetchProfile({
        followersFirst: 10,
        followersAfter: after,
      });
      assert.ok(followers);
      sizes.push(followers.nodes.length);
      seen.push(...followers.nodes.map(({ id }) => id));
      if (!followers.pageInfo.hasNextPage) break;
      after = followers.pageInfo.endCursor;
      assert.ok(after);
    }
    assert.deepEqual(sizes, [10, 10, 3]);
    assert.deepEqual(new Set(seen), new Set(accepted.map(({ id }) => id)));
    assert.equal(seen.length, new Set(seen).size);
    assert.ok(pending.every(({ id }) => !seen.includes(id)));

    const continuation = await fetchProfile({ followersAfter: defaultCursor });
    assert.equal(continuation.followers.pageInfo.hasNextPage, false);
    assert.deepEqual(
      defaultPage.followers.nodes
        .concat(continuation.followers.nodes)
        .map(({ id }) => id),
      seen,
    );

    const requests = await owner.run((web) => web.followRequests({}));
    assert.deepEqual(
      new Set(requests.nodes.map(({ requester }) => requester.id)),
      new Set(pending.map(({ id }) => id)),
    );
    const requestsCursor = requests.pageInfo.endCursor;
    assert.ok(requestsCursor);
    const invalidCursor = (error) =>
      rejected("BAD_USER_INPUT")(error) && error.reason === "INVALID_CURSOR";
    await assert.rejects(
      fetchProfile({ followersAfter: defaultCursor }, accepted[0]),
      invalidCursor,
    );
    await assert.rejects(
      fetchProfile({ followersAfter: requestsCursor }),
      invalidCursor,
    );

    const hidden = await fetchProfile({ followersFirst: 10 }, pending[0]);
    assert.equal(hidden.canViewContent, false);
    assert.equal(hidden.followerCount, null);
    assert.equal(hidden.followers, null);
  },
);
