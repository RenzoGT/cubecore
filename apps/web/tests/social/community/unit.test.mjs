// WEB4-C unit suite: interaction ordering, replay, failures and paging.
// Node strips the TypeScript types. Usage:
//   node --test apps/web/tests/social/community/unit.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers";
import { readFailure } from "../../../features/social/community/errors.ts";
import { profileFollowersFrom } from "../../../features/social/community/followers.ts";
import { createInteractions } from "../../../features/social/community/interactions.ts";
import {
  appendOnce,
  mergePage,
} from "../../../features/social/community/pages.ts";

const viewerId = "00000000-0000-4000-8000-00000000000a";
const authorId = "00000000-0000-4000-8000-00000000000b";

function post(patch = {}) {
  return {
    id: "post-1",
    author: { id: authorId, handle: "bia", displayName: "Bia" },
    reactionCount: 4,
    commentCount: 2,
    viewerReaction: null,
    viewerSaved: false,
    ...patch,
  };
}

/** A client whose calls stay pending until the test settles them. */
function deferredClient() {
  const calls = [];
  const method = (name) => (args, signal) =>
    new Promise((resolve, reject) => {
      const call = { name, args, signal, resolve, reject };
      calls.push(call);
      signal?.addEventListener("abort", () =>
        reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
      );
    });
  return {
    calls,
    client: {
      setPostReaction: method("setPostReaction"),
      setPostSaved: method("setPostSaved"),
      requestFollow: method("requestFollow"),
      unfollow: method("unfollow"),
      postReactions: method("postReactions"),
    },
  };
}

function setup(options = {}) {
  const { calls, client } = deferredClient();
  const changes = [];
  let ids = 0;
  let clock = 1_000_000;
  const timers = [];
  const store = createInteractions({
    viewerId,
    client,
    onInvalidate: (change) => changes.push(change),
    createId: () => `op-${++ids}`,
    now: () => clock,
    schedule: (callback, ms) => {
      const timer = { callback, at: clock + ms };
      timers.push(timer);
      return () => timers.splice(timers.indexOf(timer), 1);
    },
    ...options,
  });
  return {
    store,
    calls,
    changes,
    advance(ms) {
      clock += ms;
      for (const timer of [...timers])
        if (timer.at <= clock) {
          timers.splice(timers.indexOf(timer), 1);
          timer.callback();
        }
    },
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));
const server = (args, patch = {}) =>
  post({
    viewerReaction: args.reaction ?? null,
    reactionCount: args.reaction ? 5 : 4,
    ...patch,
  });

test("errors fail closed and keep uncertainty, rate limits and stale cursors", () => {
  assert.deepEqual(readFailure({ code: "TRANSPORT", outcome: "unknown" }), {
    kind: "uncertain",
  });
  assert.deepEqual(readFailure({ code: "TRANSPORT", outcome: "rejected" }), {
    kind: "failed",
  });
  assert.deepEqual(readFailure({ code: "UNAVAILABLE" }), {
    kind: "unavailable",
  });
  assert.deepEqual(readFailure({ code: "NOT_FOUND" }), { kind: "unavailable" });
  assert.deepEqual(
    readFailure({ code: "SESSION_CHANGED", outcome: "unknown" }),
    { kind: "session" },
  );
  assert.deepEqual(
    readFailure({ code: "RATE_LIMITED", retryAfterSeconds: 2.2 }),
    {
      kind: "rateLimited",
      retryAfterSeconds: 3,
    },
  );
  assert.deepEqual(
    readFailure({ code: "INVALID_INPUT", reason: "INVALID_CURSOR" }),
    { kind: "staleCursor" },
  );
  assert.deepEqual(readFailure({ code: "BAD_USER_INPUT" }, true), {
    kind: "staleCursor",
  });
  assert.deepEqual(readFailure({ code: "BAD_USER_INPUT" }), {
    kind: "invalid",
    reason: null,
  });
  assert.deepEqual(readFailure({ code: "SOMETHING_NEW" }), { kind: "failed" });
  assert.deepEqual(readFailure("boom"), { kind: "failed" });
  assert.deepEqual(readFailure({ code: "IDEMPOTENCY_CONFLICT" }), {
    kind: "conflict",
  });
});

test("pages dedupe overlapping nodes in server order and know when they are complete", () => {
  const key = (item) => item.id;
  const first = mergePage(
    null,
    {
      nodes: [{ id: "a" }, { id: "b" }],
      pageInfo: { endCursor: "c1", hasNextPage: true },
    },
    key,
  );
  assert.equal(first.complete, false);
  const second = mergePage(
    first,
    {
      nodes: [{ id: "b" }, { id: "c" }],
      pageInfo: { endCursor: "c2", hasNextPage: false },
    },
    key,
  );
  assert.deepEqual(second.items.map(key), ["a", "b", "c"]);
  assert.equal(second.complete, true);
  assert.equal(appendOnce(second, { id: "c" }, key), second);
  assert.deepEqual(appendOnce(second, { id: "d" }, key).items.map(key), [
    "a",
    "b",
    "c",
    "d",
  ]);
});

test("rapid repeated taps keep one request in flight and converge on the last intent", async () => {
  const { store, calls, changes } = setup();
  store.observe(post());
  assert.equal(store.toggleLike(post()), "sent");
  assert.equal(store.toggleLike(post()), "queued");
  assert.equal(store.toggleLike(post()), "queued");
  assert.equal(calls.length, 1);
  assert.equal(store.view("post-1").reaction.value, "LIKE");
  assert.equal(store.view("post-1").reaction.pending, true);
  assert.equal(
    store.view("post-1").reactionCount,
    4,
    "counts stay server values",
  );
  calls[0].resolve(server(calls[0].args));
  await tick();
  assert.equal(
    calls.length,
    1,
    "the final intent equals the acknowledged state",
  );
  const view = store.view("post-1");
  assert.equal(view.reaction.confirmed, "LIKE");
  assert.equal(view.reactionCount, 5);
  assert.deepEqual(changes, [{ kind: "post", postId: "post-1" }]);
  // Like, then remove before the acknowledgement: one follow-up request.
  store.toggleLike(post());
  assert.equal(calls.length, 2);
  assert.equal(calls[1].args.reaction, null);
  store.toggleLike(post()); // like again
  store.toggleLike(post()); // and remove again: matches the request in flight
  calls[1].resolve(server(calls[1].args));
  await tick();
  assert.equal(calls.length, 2, "taps that cancel out send nothing");
  store.toggleLike(post());
  store.toggleLike(post());
  store.toggleLike(post());
  assert.equal(calls.length, 3);
  calls[2].resolve(server(calls[2].args));
  await tick();
  assert.equal(calls.length, 3, "odd taps: one request carries the final LIKE");
  assert.equal(store.view("post-1").reaction.confirmed, "LIKE");
  assert.notEqual(calls[2].args.operationId, calls[1].args.operationId);
});

test("choosing the active reaction removes it and a new kind replaces it", async () => {
  const { store, calls } = setup();
  store.observe(post({ viewerReaction: "FIRE", reactionCount: 5 }));
  store.choose(post(), "CLAP");
  assert.equal(calls[0].args.reaction, "CLAP");
  calls[0].resolve(server(calls[0].args));
  await tick();
  store.choose(post(), "CLAP");
  assert.equal(calls[1].args.reaction, null);
});

test("double-tap likes once and never removes or replaces a reaction", async () => {
  const { store, calls } = setup();
  assert.equal(store.doubleTap(post()), "sent");
  assert.equal(store.doubleTap(post()), "kept");
  calls[0].resolve(server(calls[0].args));
  await tick();
  assert.equal(store.doubleTap(post()), "kept");
  assert.equal(calls.length, 1);
  const other = setup();
  other.store.observe(post({ viewerReaction: "FIRE" }));
  assert.equal(other.store.doubleTap(post({ viewerReaction: "FIRE" })), "kept");
  assert.equal(other.calls.length, 0);
});

test("a lost acknowledgement keeps the operation ID and replays it before a newer intent", async () => {
  const { store, calls } = setup();
  store.toggleLike(post());
  calls[0].reject({ code: "TRANSPORT", outcome: "unknown" });
  await tick();
  let view = store.view("post-1");
  assert.equal(view.reaction.uncertain, true);
  assert.equal(view.reaction.failure.kind, "uncertain");
  assert.equal(view.reaction.value, "LIKE");
  assert.equal(calls.length, 1, "nothing retries automatically");
  store.retry("post-1", "reaction");
  assert.equal(calls.length, 2);
  assert.deepEqual(
    calls[1].args,
    calls[0].args,
    "same arguments and operation ID",
  );
  calls[1].reject({ code: "TRANSPORT", outcome: "unknown" });
  await tick();
  // A new tap first replays the uncertain intent, then sends the new one.
  store.toggleLike(post());
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2].args, calls[0].args);
  calls[2].resolve(server(calls[2].args));
  await tick();
  assert.equal(calls.length, 4);
  assert.equal(calls[3].args.reaction, null);
  assert.notEqual(calls[3].args.operationId, calls[0].args.operationId);
  calls[3].resolve(server(calls[3].args));
  await tick();
  view = store.view("post-1");
  assert.equal(view.reaction.uncertain, false);
  assert.equal(view.reaction.confirmed, null);
});

test("definitive failures revert to the server value; replay rejection clears uncertainty", async () => {
  const { store, calls } = setup();
  store.toggleSaved(post());
  calls[0].reject({ code: "INTERNAL", outcome: "rejected" });
  await tick();
  assert.equal(store.view("post-1").saved.value, false);
  assert.equal(store.view("post-1").saved.failure.kind, "failed");
  store.toggleSaved(post());
  calls[1].reject({ code: "TRANSPORT", outcome: "unknown" });
  await tick();
  store.retry("post-1", "saved");
  calls[2].reject({ code: "INVALID_INPUT", outcome: "rejected" });
  await tick();
  const view = store.view("post-1");
  assert.equal(view.saved.uncertain, false);
  assert.equal(view.saved.value, false);
});

test("rate limits revert the intent, block the family until the wait passes", async () => {
  const { store, calls, advance } = setup();
  store.toggleLike(post());
  calls[0].reject({ code: "RATE_LIMITED", retryAfterSeconds: 3 });
  await tick();
  let view = store.view("post-1");
  assert.equal(view.reaction.value, null);
  assert.equal(view.reaction.failure.kind, "rateLimited");
  assert.ok(view.reactionLimitedUntil);
  assert.equal(store.toggleLike(post()), "limited");
  assert.equal(
    store.toggleSaved(post()),
    "sent",
    "saves are a separate family",
  );
  advance(3000);
  view = store.view("post-1");
  assert.equal(view.reactionLimitedUntil, null);
  assert.equal(store.toggleLike(post()), "sent");
  assert.equal(calls.filter((c) => c.name === "setPostReaction").length, 2);
});

test("out-of-order acknowledgements across channels keep each field's latest truth", async () => {
  const { store, calls } = setup();
  store.observe(post());
  store.toggleLike(post()); // reaction, older
  store.toggleSaved(post()); // save, newer
  const [reaction, save] = calls;
  save.resolve(post({ viewerSaved: true, commentCount: 9, reactionCount: 4 }));
  await tick();
  reaction.resolve(
    post({ viewerReaction: "LIKE", reactionCount: 5, commentCount: 7 }),
  );
  await tick();
  const view = store.view("post-1");
  assert.equal(view.saved.confirmed, true);
  assert.equal(view.reaction.confirmed, "LIKE");
  assert.equal(view.reactionCount, 5, "reaction count comes with the reaction");
  assert.equal(
    view.commentCount,
    9,
    "the older response does not roll back comments",
  );
});

test("A's projection is adopted only while nothing is pending", async () => {
  const { store, calls } = setup();
  store.observe(post());
  store.toggleSaved(post());
  store.observe(post({ reactionCount: 40 }));
  assert.equal(store.view("post-1").reactionCount, 4);
  calls[0].resolve(post({ viewerSaved: true }));
  await tick();
  store.observe(
    post({ viewerSaved: true, reactionCount: 41, commentCount: 3 }),
  );
  const view = store.view("post-1");
  assert.equal(view.reactionCount, 41);
  assert.equal(view.commentCount, 3);
});

test("unavailable posts stop all actions and invalidate the post", async () => {
  const { store, calls, changes } = setup();
  store.toggleSaved(post());
  calls[0].reject({ code: "UNAVAILABLE" });
  await tick();
  assert.equal(store.view("post-1").unavailable, true);
  assert.deepEqual(changes, [{ kind: "post", postId: "post-1" }]);
  assert.equal(store.toggleLike(post()), "unavailable");
  assert.equal(calls.length, 1);
});

test("session changes and clear() drop state and ignore late acknowledgements", async () => {
  const { store, calls, changes } = setup();
  store.toggleLike(post());
  store.handleChange({ kind: "session" });
  assert.equal(store.view("post-1"), null);
  assert.equal(calls[0].signal.aborted, true);
  calls[0].resolve(server(calls[0].args));
  await tick();
  assert.equal(store.view("post-1"), null);
  store.toggleLike(post());
  calls[1].reject({ code: "SESSION_CHANGED", outcome: "unknown" });
  await tick();
  assert.equal(store.view("post-1"), null);
  assert.deepEqual(changes.at(-1), { kind: "session" });
});

test("follows: one request per member, authoritative state, access invalidation", async () => {
  const { store, calls, changes } = setup();
  const bia = { id: authorId, handle: "bia", displayName: "Bia" };
  store.observeFollow(bia.id, "NONE");
  const first = store.follow(bia, "follow");
  const second = await store.follow(bia, "follow");
  assert.equal(second, null);
  assert.equal(calls.length, 1);
  assert.deepEqual(
    calls[0].args,
    { memberId: bia.id },
    "no invented operationId",
  );
  assert.equal(store.followView(bia.id).pending, "follow");
  calls[0].resolve({ viewerFollowState: "PENDING" });
  await first;
  assert.equal(store.followView(bia.id).state, "PENDING");
  assert.deepEqual(changes, [{ kind: "access", memberId: bia.id }]);
  // Feed still renders the old projection: the confirmed state wins until A refreshes.
  store.observeFollow(bia.id, "NONE");
  assert.equal(store.followView(bia.id).state, "PENDING");
  store.observeFollow(bia.id, "ACCEPTED");
  assert.equal(store.followView(bia.id).state, "ACCEPTED");
  const lost = store.follow(bia, "unfollow");
  calls[1].reject({ code: "TRANSPORT", outcome: "unknown" });
  await lost;
  assert.equal(store.followView(bia.id).uncertain, "unfollow");
  assert.equal(store.followView(bia.id).state, "ACCEPTED");
});

test("follower pages use DATA's profile(handle, followersFirst, followersAfter) and fail closed", async () => {
  const sent = [];
  const page = {
    nodes: [{ id: "m1", handle: "m1", displayName: "M1" }],
    pageInfo: { endCursor: "c2", hasNextPage: true },
  };
  const answers = [{ followers: page }, { followers: null }, null];
  const followers = profileFollowersFrom({
    profile: async (args, signal) => {
      sent.push({ args, signal });
      return answers.shift();
    },
  });
  const signal = new AbortController().signal;
  assert.deepEqual(
    await followers({ handle: "ada", first: 10, after: "c1" }, signal),
    page,
  );
  assert.deepEqual(sent[0].args, {
    handle: "ada",
    followersFirst: 10,
    followersAfter: "c1",
  });
  assert.equal(sent[0].signal, signal);
  assert.equal(Object.hasOwn(sent[0].args, "operationId"), false);
  // Restricted followers and a missing profile both end the list.
  assert.equal(await followers({ handle: "ada", first: 10 }), null);
  assert.equal(await followers({ handle: "ada", first: 10 }), null);
});
