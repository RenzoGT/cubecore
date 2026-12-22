// WEB4-C follower paging over the accepted DATA client, at the fetch
// boundary. DATA is not part of C's base, so this suite skips there and runs
// in an integration tree that contains apps/web/features/social/data
// (for example a clean merge with main). Synthetic data only.
//   node --test apps/web/tests/social/community/data-binding.test.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { profileFollowersFrom } from "../../../features/social/community/followers.ts";

const dataUrl = new URL(
  "../../../features/social/data/index.ts",
  import.meta.url,
);
const data = existsSync(fileURLToPath(dataUrl)) ? await import(dataUrl) : null;
const skip = data ? false : "DATA (features/social/data) is not in this tree";

const owner = { id: "o", handle: "owner", displayName: "Owner" };
const followers = Array.from({ length: 23 }, (_, i) => ({
  id: `f${String(i).padStart(2, "0")}`,
  handle: `f${i}`,
  displayName: `Follower ${i}`,
}));

/** A synthetic GraphQL peer for the Profile operation only. */
function peer(t, { restricted = () => false } = {}) {
  const abort = new AbortController();
  const session = { viewerId: "viewer", generation: 1, signal: abort.signal };
  const client = data.createSocialClient({
    getSession: () => session,
    uploadOrigin: "https://upload.example.test",
  });
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    init.signal?.throwIfAborted();
    const { operationName, variables } = JSON.parse(init.body);
    if (!operationName)
      return Response.json({
        data: {
          me: {
            id: "viewer",
            handle: "viewer",
            displayName: "Viewer",
            createdAt: "2026-10-01T12:00:00Z",
          },
        },
      });
    assert.equal(operationName, "Profile");
    seen.push(variables);
    const { followersFirst, followersAfter } = variables;
    const content = !restricted(seen.length);
    let start = 0;
    if (followersAfter != null) {
      const match = /^viewer:o:(\d+)$/u.exec(followersAfter);
      if (!match)
        return Response.json({
          errors: [
            {
              message: "redacted",
              extensions: { code: "INVALID_INPUT", reason: "INVALID_CURSOR" },
            },
          ],
        });
      start = Number(match[1]);
    }
    const size = followersFirst ?? 20;
    const nodes = followers.slice(start, start + size);
    const end = start + nodes.length;
    return Response.json({
      data: {
        profile: {
          ...owner,
          visibility: "PRIVATE",
          isViewer: false,
          viewerFollowState: content ? "ACCEPTED" : "NONE",
          followsViewer: false,
          canViewContent: content,
          canViewStatistics: false,
          followerCount: content ? followers.length : null,
          followingCount: content ? 0 : null,
          followers: content
            ? {
                nodes,
                pageInfo: {
                  endCursor: nodes.length ? `viewer:o:${end}` : null,
                  hasNextPage: end < followers.length,
                },
              }
            : null,
          settings: null,
        },
      },
    });
  });
  return { client, seen };
}

async function collect(client, first) {
  const pageOf = profileFollowersFrom(client);
  const ids = [];
  const sizes = [];
  let page =
    first === undefined
      ? (await client.profile({ handle: "owner" })).followers
      : await pageOf({ handle: "owner", first });
  for (;;) {
    ids.push(...page.nodes.map((n) => n.id));
    sizes.push(page.nodes.length);
    if (!page.pageInfo.hasNextPage) break;
    page = await pageOf({
      handle: "owner",
      first: first ?? 20,
      after: page.pageInfo.endCursor,
    });
  }
  return { ids, sizes };
}

test(
  "default page 20 then continuation pages return every accepted follower once, in order",
  { skip },
  async (t) => {
    const { client, seen } = peer(t);
    const { ids, sizes } = await collect(client);
    assert.deepEqual(sizes, [20, 3]);
    assert.deepEqual(
      ids,
      followers.map((f) => f.id),
    );
    assert.deepEqual(seen[0], { handle: "owner" }, "first read keeps defaults");
    assert.deepEqual(seen[1], {
      handle: "owner",
      followersFirst: 20,
      followersAfter: "viewer:o:20",
    });
    assert.ok(seen.every((v) => !("operationId" in v)));
  },
);

test(
  "explicit pages of 10 return 10/10/3 with the same members",
  { skip },
  async (t) => {
    const { client } = peer(t);
    const { ids, sizes } = await collect(client, 10);
    assert.deepEqual(sizes, [10, 10, 3]);
    assert.equal(new Set(ids).size, 23);
  },
);

test(
  "restricted followers or access lost between pages ends the list as null",
  { skip },
  async (t) => {
    const { client } = peer(t, { restricted: (n) => n >= 2 });
    const pageOf = profileFollowersFrom(client);
    const first = await pageOf({ handle: "owner", first: 20 });
    assert.equal(first.nodes.length, 20);
    assert.equal(
      await pageOf({
        handle: "owner",
        first: 20,
        after: first.pageInfo.endCursor,
      }),
      null,
    );
  },
);

test(
  "a stale cursor surfaces INVALID_CURSOR for C's restart path",
  { skip },
  async (t) => {
    const { client } = peer(t);
    await assert.rejects(
      profileFollowersFrom(client)({
        handle: "owner",
        first: 20,
        after: "other:o:20",
      }),
      (error) =>
        error instanceof data.SocialError &&
        error.code === "INVALID_INPUT" &&
        error.reason === "INVALID_CURSOR",
    );
  },
);

/**
 * A held SetMemberBlocked acknowledgement from a transport that ignores
 * cancellation: the response arrives whatever the signal says.
 */
function heldMutation(t) {
  const abort = new AbortController();
  let session = { viewerId: "viewer", generation: 1, signal: abort.signal };
  const client = data.createSocialClient({
    getSession: () => session,
    uploadOrigin: "https://upload.example.test",
  });
  const writes = [];
  let deliver;
  const arrived = new Promise((resolve) => {
    t.mock.method(globalThis, "fetch", async (url, init) => {
      const { operationName, variables } = JSON.parse(init.body);
      if (!operationName)
        return Response.json({
          data: {
            me: {
              id: "viewer",
              handle: "viewer",
              displayName: "Viewer",
              createdAt: "2026-10-01T12:00:00Z",
            },
          },
        });
      assert.equal(operationName, "SetMemberBlocked");
      writes.push(variables);
      resolve();
      // Committed on the peer; the answer waits and ignores init.signal.
      return new Promise((answer) => {
        deliver = () =>
          answer(Response.json({ data: { setMemberBlocked: true } }));
      });
    });
  });
  return {
    client,
    writes,
    arrived,
    release: () => deliver(),
    rotate() {
      abort.abort();
      session = {
        ...session,
        generation: 2,
        signal: new AbortController().signal,
      };
    },
  };
}
const unblockArgs = {
  memberId: "member",
  blocked: false,
  operationId: "00000000-0000-4000-8000-0000000000b1",
};

test(
  "C's scoped abort signal on setMemberBlocked: a late acknowledgement is not delivered",
  { skip },
  async (t) => {
    const peer = heldMutation(t);
    const scope = new AbortController();
    const pending = peer.client.setMemberBlocked(unblockArgs, scope.signal);
    await peer.arrived;
    scope.abort();
    peer.release();
    await assert.rejects(pending, (error) => error?.name === "AbortError");
    assert.equal(peer.writes.length, 1);
    assert.deepEqual(peer.writes[0], unblockArgs);
  },
);

test(
  "a session rotation retires an unblock whose acknowledgement arrives later",
  { skip },
  async (t) => {
    const peer = heldMutation(t);
    const pending = peer.client.setMemberBlocked(
      unblockArgs,
      new AbortController().signal,
    );
    await peer.arrived;
    peer.rotate();
    peer.release();
    await assert.rejects(
      pending,
      (error) =>
        error instanceof data.SocialError &&
        (error.code === "SESSION_CHANGED" || error.name === "AbortError"),
    );
    assert.equal(peer.writes.length, 1);
  },
);
