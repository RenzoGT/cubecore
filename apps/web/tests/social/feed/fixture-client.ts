// Test-only in-memory implementation of the WEB4-A client subset. It mimics
// be4-posts-1 ordering, cursors, neutral UNAVAILABLE and grant semantics so
// production components can be exercised without a network adapter.
import type {
  FeedClient,
  FeedKind,
  FeedPost,
  PostMediaPurpose,
} from "../../../features/social/feed/types.ts";
import {
  discoveryPosts,
  followingPosts,
  savedPosts,
  viewerId,
} from "./fixture-data.ts";

export type FixtureError = {
  code: string;
  reason?: string;
  retryAfterSeconds?: number;
};

type Method = keyof FeedClient;
type Call = {
  method: Method;
  kind?: FeedKind;
  after?: string | null;
  postId?: string;
  purpose?: PostMediaPurpose;
  operationId?: string;
  expectedRevision?: number;
};
type Matcher = (call: Call) => boolean;
type Hold = {
  match: Matcher;
  ignoreAbort: boolean;
  /** Hold only the first matching call. */
  once: boolean;
  /** postFeed: compute the page when the call starts, not when released. */
  early: boolean;
  waiting: number;
  promise: Promise<void>;
  release: () => void;
  active: boolean;
};
type Fault = { match: Matcher; error: FixtureError; times: number };

function abortError() {
  return new DOMException("aborted", "AbortError");
}

export function createFixture(options: {
  origin: string;
  now?: () => number;
  scope?: string;
}) {
  const now = options.now ?? Date.now;
  const feeds: Record<FeedKind, FeedPost[]> = {
    FOLLOWING: followingPosts(),
    DISCOVERY: discoveryPosts(),
    SAVED: savedPosts(),
  };
  const revoked = new Set<string>();
  const deleted = new Set<string>();
  const calls: Call[] = [];
  const holds: Hold[] = [];
  const faults: Fault[] = [];
  let epoch = 0;
  let overlap = 0;
  let tokens = 0;
  // Serials restart for every fixture client, so each client also gets an
  // opaque scope that travels in its grants. The loopback server's expiry
  // gate pins a held grant by post, purpose, scope and serial together.
  const scope =
    options.scope ?? Math.random().toString(36).slice(2, 10).padEnd(8, "0");
  const settings = {
    grantTtlMs: 60_000,
    /** One-shot TTLs used before grantTtlMs, e.g. an already expired grant. */
    nextTtlsMs: [] as number[],
    /** One-shot TTLs for one post and purpose, used before the others. */
    nextGrants: [] as {
      postId: string;
      purpose: PostMediaPurpose;
      ttlMs: number;
    }[],
    latencyMs: 0,
  };
  /** Issued grants by serial: opaque IDs and times only, never URLs. */
  const grants: {
    serial: number;
    postId: string;
    purpose: PostMediaPurpose;
    ttlMs: number;
    issuedAt: number;
    expiresAt: number;
  }[] = [];

  const visible = (post: FeedPost) =>
    !revoked.has(post.id) && !deleted.has(post.id);
  const find = (id: string) => {
    for (const list of Object.values(feeds)) {
      const found = list.find((item) => item.id === id);
      if (found) return found;
    }
    return null;
  };

  async function gate(call: Call, signal?: AbortSignal) {
    calls.push(call);
    if (signal?.aborted) throw abortError();
    if (settings.latencyMs)
      await new Promise((resolve) => setTimeout(resolve, settings.latencyMs));
    const hold = holds.find((item) => item.active && item.match(call));
    if (hold) {
      hold.waiting += 1;
      if (hold.once) hold.active = false;
      if (hold.ignoreAbort) await hold.promise;
      else
        await new Promise<void>((resolve, reject) => {
          hold.promise.then(resolve);
          signal?.addEventListener("abort", () => reject(abortError()), {
            once: true,
          });
        });
    }
    if (signal?.aborted && !hold?.ignoreAbort) throw abortError();
    const fault = faults.find((item) => item.times > 0 && item.match(call));
    if (fault) {
      fault.times -= 1;
      throw { ...fault.error };
    }
  }

  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

  function pageOf(kind: FeedKind, first: number | null, after: string | null) {
    const list = feeds[kind].filter(visible);
    let offset = 0;
    if (after !== null) {
      const [prefix, cursorKind, at, cursorEpoch] = after.split(":");
      if (
        prefix !== "c" ||
        cursorKind !== kind ||
        Number(cursorEpoch) !== epoch
      )
        throw { code: "INVALID_INPUT", reason: "INVALID_CURSOR" };
      offset = Number(at);
      if (overlap > 0) {
        offset = Math.max(0, offset - overlap);
        overlap = 0;
      }
    }
    const size = Math.min(50, Math.max(1, first ?? 20));
    const nodes = list.slice(offset, offset + size);
    const end = offset + nodes.length;
    return clone({
      nodes,
      pageInfo: {
        endCursor: nodes.length ? `c:${kind}:${end}:${epoch}` : null,
        hasNextPage: end < list.length,
      },
    });
  }

  const client: FeedClient = {
    async postFeed({ kind, first = 20, after = null }, signal) {
      const call: Call = { method: "postFeed", kind, after };
      const early = holds.some(
        (item) => item.active && item.early && item.match(call),
      )
        ? pageOf(kind, first, after)
        : null;
      await gate(call, signal);
      return early ?? pageOf(kind, first, after);
    },
    async post({ id }, signal) {
      await gate({ method: "post", postId: id }, signal);
      const found = find(id);
      if (!found || !visible(found)) return null;
      return clone(found);
    },
    async postMediaGrant({ postId, purpose }, signal) {
      await gate({ method: "postMediaGrant", postId, purpose }, signal);
      const found = find(postId);
      if (!found || !visible(found) || !found.media)
        throw { code: "UNAVAILABLE" };
      const targeted = settings.nextGrants.findIndex(
        (item) => item.postId === postId && item.purpose === purpose,
      );
      const ttl =
        targeted >= 0
          ? settings.nextGrants.splice(targeted, 1)[0]!.ttlMs
          : (settings.nextTtlsMs.shift() ?? settings.grantTtlMs);
      const issuedAt = now();
      const expiresAt = issuedAt + ttl;
      tokens += 1;
      grants.push({
        serial: tokens,
        postId,
        purpose,
        ttlMs: ttl,
        issuedAt,
        expiresAt,
      });
      // The loopback media server checks expiry on the real clock.
      const realExpiry = Date.now() + ttl;
      const token = [postId, purpose, realExpiry, tokens, scope].join(".");
      return {
        url: options.origin + "/media/" + encodeURIComponent(token),
        expiresAt: new Date(expiresAt).toISOString(),
      };
    },
    async deletePost({ postId, expectedRevision, operationId }, signal) {
      await gate(
        { method: "deletePost", postId, operationId, expectedRevision },
        signal,
      );
      const found = find(postId);
      if (!found || !visible(found) || found.author.id !== viewerId)
        throw { code: "UNAVAILABLE" };
      if (found.revision !== expectedRevision)
        throw { code: "INVALID_INPUT", reason: "STALE_REVISION" };
      deleted.add(postId);
      return { postId, revision: found.revision + 1, deleted: true };
    },
  };

  const matcher =
    (pattern: Partial<Call>): Matcher =>
    (call) =>
      Object.entries(pattern).every(
        ([key, value]) => (call as Record<string, unknown>)[key] === value,
      );

  return {
    client,
    settings,
    /** Sanitized call log: methods and opaque IDs only. */
    calls,
    grants,
    scope,
    hold(
      pattern: Partial<Call>,
      ignoreAbort = false,
      options: { once?: boolean; early?: boolean } = {},
    ) {
      let release!: () => void;
      const promise = new Promise<void>((resolve) => {
        release = resolve;
      });
      const hold: Hold = {
        match: matcher(pattern),
        ignoreAbort,
        once: !!options.once,
        early: !!options.early,
        waiting: 0,
        promise,
        active: true,
        release: () => {
          hold.active = false;
          release();
        },
      };
      holds.push(hold);
      return hold;
    },
    fail(pattern: Partial<Call>, error: FixtureError, times = 1) {
      faults.push({ match: matcher(pattern), error, times });
    },
    clearFaults() {
      faults.length = 0;
    },
    expireCursors() {
      epoch += 1;
    },
    overlapNextPage(count = 1) {
      overlap = count;
    },
    revoke(id: string) {
      revoked.add(id);
    },
    revokeAuthor(memberId: string) {
      for (const list of Object.values(feeds))
        for (const item of list)
          if (item.author.id === memberId) revoked.add(item.id);
    },
    restore(id: string) {
      revoked.delete(id);
    },
    update(id: string, patch: Partial<FeedPost>) {
      for (const list of Object.values(feeds))
        for (const [i, item] of list.entries())
          if (item.id === id) list[i] = { ...item, ...patch };
    },
    insert(kind: FeedKind, item: FeedPost) {
      feeds[kind].unshift(item);
    },
    setFeed(kind: FeedKind, items: FeedPost[]) {
      feeds[kind] = items;
    },
    isDeleted: (id: string) => deleted.has(id),
  };
}

export type Fixture = ReturnType<typeof createFixture>;
