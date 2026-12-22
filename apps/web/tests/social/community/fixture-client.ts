// In-memory stand-in for the authorized server, test-only. It enforces the
// be2-identity-1 and be4-posts-1 rules WEB4-C depends on (follow approval,
// private profiles, blocks, author-only reactions, one reply level,
// idempotent operation IDs, cursors bound to viewer and list) and lets tests
// hold, fail or drop acknowledgements. Errors mimic WEB4-DATA's SocialError:
// { code, outcome, reason?, retryAfterSeconds? }.
import type {
  CommunityClient,
  FollowState,
  InteractionPost,
  MemberConnection,
  PostComment,
  PostReactionKind,
  Profile,
  StatisticsVisibility,
  ProfileVisibility,
} from "../../../features/social/community/index.ts";
import {
  ada,
  adaFollowers,
  adaRequesters,
  bia,
  comments as seedComments,
  fixedNow,
  members as seedMembers,
  posts as seedPosts,
  reactions as seedReactions,
} from "./fixture-data.ts";
import type {
  FixtureComment,
  FixtureMember,
  FixturePost,
} from "./fixture-data.ts";

export class FixtureError extends Error {
  readonly code: string;
  readonly outcome: "rejected" | "unknown";
  readonly reason?: string;
  readonly retryAfterSeconds?: number;
  constructor(
    code: string,
    options: {
      outcome?: "rejected" | "unknown";
      reason?: string;
      retryAfterSeconds?: number;
    } = {},
  ) {
    super(code);
    this.name = "SocialError";
    this.code = code;
    this.outcome = options.outcome ?? "rejected";
    this.reason = options.reason;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export type Method = keyof CommunityClient;

export type Behavior =
  /**
   * Wait for release. With `snapshot`, the answer is computed at call time,
   * so a release after a revocation delivers the stale projection.
   */
  /**
   * With `ignoreAbort`, the client behaves like a transport that ignores
   * cancellation: an aborted call still resolves or rejects on release.
   */
  | { kind: "hold"; snapshot?: boolean; ignoreAbort?: boolean }
  | {
      kind: "fail";
      code: string;
      reason?: string;
      retryAfterSeconds?: number;
      outcome?: "rejected" | "unknown";
    }
  /** Commit on the server, then lose the acknowledgement. */
  | { kind: "lose" }
  | { kind: "delay"; ms: number }
  /** Answer, then later: the response arrives after a newer one. */
  | { kind: "late"; ms: number };

/** Logged calls carry identifiers and lengths, never comment text. */
export type Call = {
  viewer: string;
  method: Method;
  args: Record<string, unknown>;
  outcome?: "ok" | "error" | "aborted" | "lost";
  /** Whether the caller passed an AbortSignal, and whether it fired. */
  signal?: boolean;
  signalAborted?: boolean;
};

type Follow = {
  followerId: string;
  targetId: string;
  state: "PENDING" | "ACCEPTED";
  at: number;
};

type Hold = {
  id: number;
  method: Method;
  /** `code` turns a failed release into a definitive server rejection. */
  release: (ok: boolean, code?: string) => void;
};

export type ServerState = ReturnType<typeof createServer>;

export function createServer() {
  const members = new Map<string, FixtureMember>(
    seedMembers.map((m) => [m.id, { ...m }]),
  );
  let follows: Follow[] = [];
  let order = 0;
  const follow = (
    followerId: string,
    targetId: string,
    state: Follow["state"],
  ) => {
    follows = follows.filter(
      (f) => !(f.followerId === followerId && f.targetId === targetId),
    );
    follows.push({ followerId, targetId, state, at: ++order });
  };
  for (const member of adaFollowers) follow(member.id, ada.id, "ACCEPTED");
  for (const member of adaRequesters) follow(member.id, ada.id, "PENDING");
  for (const member of adaFollowers.slice(0, 6))
    follow(member.id, bia.id, "ACCEPTED");
  follow(ada.id, bia.id, "ACCEPTED");

  const blocks = new Set<string>();
  const posts = new Map<string, FixturePost>(
    seedPosts.map((p) => [p.id, { ...p }]),
  );
  let reactions = seedReactions.map((r) => ({ ...r }));
  const saves = new Set<string>();
  let comments: FixtureComment[] = seedComments.map((c) => ({ ...c }));
  const operations = new Map<string, { digest: string; result: unknown }>();
  let commentSerial = 0;

  const member = (id: string) => members.get(id);
  const followOf = (followerId: string, targetId: string) =>
    follows.find((f) => f.followerId === followerId && f.targetId === targetId);
  const blocked = (a: string, b: string) =>
    blocks.has(a + ">" + b) || blocks.has(b + ">" + a);
  const accepted = (viewer: string, owner: string) =>
    followOf(viewer, owner)?.state === "ACCEPTED";
  const canViewContent = (viewer: string, owner: FixtureMember) =>
    !blocked(viewer, owner.id) &&
    (viewer === owner.id ||
      owner.visibility === "PUBLIC" ||
      accepted(viewer, owner.id));
  const canSeePost = (viewer: string, post: FixturePost) => {
    const author = member(post.authorId);
    if (!author || author.suspended || blocked(viewer, author.id)) return false;
    if (viewer === author.id) return true;
    if (
      author.visibility === "PRIVATE" ||
      post.audience === "APPROVED_FOLLOWERS"
    )
      return accepted(viewer, author.id);
    return true;
  };

  function cursor(viewer: string, list: string, offset: number) {
    return `c.${viewer}.${list}.${offset}`;
  }
  function readCursor(
    viewer: string,
    list: string,
    after: string | null | undefined,
  ) {
    if (!after) return 0;
    const [tag, who, which, offset] = after.split(".");
    if (tag !== "c" || which !== list)
      throw new FixtureError("INVALID_INPUT", { reason: "INVALID_CURSOR" });
    if (who !== viewer) throw new FixtureError("BAD_USER_INPUT");
    return Number(offset);
  }
  function page<T>(
    viewer: string,
    list: string,
    items: T[],
    first: number | null | undefined,
    after: string | null | undefined,
  ) {
    const size = Math.min(Math.max(first ?? 20, 1), 50);
    const start = readCursor(viewer, list, after);
    const nodes = items.slice(start, start + size);
    const end = start + nodes.length;
    return {
      nodes,
      pageInfo: {
        endCursor: nodes.length ? cursor(viewer, list, end) : null,
        hasNextPage: end < items.length,
      },
    };
  }

  const summary = (m: FixtureMember) => ({
    id: m.id,
    handle: m.handle,
    displayName: m.displayName,
  });

  function followersOf(
    viewer: string,
    owner: FixtureMember,
    first?: number | null,
    after?: string | null,
  ): MemberConnection | null {
    if (!canViewContent(viewer, owner)) return null;
    const list = follows
      .filter((f) => f.targetId === owner.id && f.state === "ACCEPTED")
      .sort((a, b) => b.at - a.at)
      .map((f) => member(f.followerId))
      .filter(
        (m): m is FixtureMember =>
          !!m && !m.suspended && !blocked(viewer, m.id),
      )
      .map(summary);
    return page(viewer, "followers:" + owner.id, list, first, after);
  }

  function profileView(
    viewer: string,
    owner: FixtureMember,
    first?: number | null,
    after?: string | null,
  ): Profile {
    const content = canViewContent(viewer, owner);
    const isViewer = viewer === owner.id;
    const state = followOf(viewer, owner.id)?.state ?? "NONE";
    const count = (filter: (f: Follow) => boolean) =>
      follows.filter((f) => f.state === "ACCEPTED" && filter(f)).length;
    return {
      ...summary(owner),
      visibility: owner.visibility,
      isViewer,
      viewerFollowState: state,
      followsViewer: accepted(owner.id, viewer),
      canViewContent: content,
      canViewStatistics:
        content && (isViewer || owner.statisticsVisibility === "AUDIENCE"),
      followerCount: content ? count((f) => f.targetId === owner.id) : null,
      followingCount: content ? count((f) => f.followerId === owner.id) : null,
      followers: followersOf(viewer, owner, first, after),
      settings: isViewer
        ? { statisticsVisibility: owner.statisticsVisibility }
        : null,
    };
  }

  function postView(
    viewer: string,
    post: FixturePost,
  ): InteractionPost & {
    caption: string;
    audience: FixturePost["audience"];
    publishedAt: string;
    authorFollowState: FollowState;
  } {
    const author = member(post.authorId)!;
    const own = reactions.filter((r) => r.postId === post.id);
    return {
      id: post.id,
      author: summary(author),
      authorFollowState: followOf(viewer, author.id)?.state ?? "NONE",
      caption: post.caption,
      audience: post.audience,
      publishedAt: post.publishedAt,
      reactionCount: own.length,
      commentCount: comments.filter(
        (c) => c.postId === post.id && canSee(viewer, c),
      ).length,
      viewerReaction: own.find((r) => r.memberId === viewer)?.kind ?? null,
      viewerSaved: saves.has(viewer + ">" + post.id),
    };
  }

  function canSee(viewer: string, comment: FixtureComment) {
    const author = member(comment.authorId);
    return !!author && !author.suspended && !blocked(viewer, author.id);
  }

  function commentView(comment: FixtureComment): PostComment {
    return {
      id: comment.id,
      author: summary(member(comment.authorId)!),
      text: comment.text,
      createdAt: comment.createdAt,
      parentId: comment.parentId,
      replyCount: comments.filter((c) => c.parentId === comment.id).length,
    };
  }

  function visiblePost(viewer: string, postId: string) {
    const post = posts.get(postId);
    if (!post || !canSeePost(viewer, post))
      throw new FixtureError("UNAVAILABLE");
    return post;
  }

  function once<T>(
    viewer: string,
    operationId: string,
    digest: string,
    apply: () => T,
    replay: () => T,
  ): T {
    if (!/^[0-9a-f-]{36}$/u.test(operationId))
      throw new FixtureError("INVALID_INPUT", { reason: "INVALID_ID" });
    const key = viewer + ":" + operationId;
    const previous = operations.get(key);
    if (previous) {
      if (previous.digest !== digest)
        throw new FixtureError("IDEMPOTENCY_CONFLICT");
      return replay();
    }
    const result = apply();
    operations.set(key, { digest, result });
    return result;
  }

  // Operations, as the authenticated viewer.
  const api = {
    profile(
      viewer: string,
      {
        handle,
        followersFirst,
        followersAfter,
      }: {
        handle: string;
        followersFirst?: number | null;
        followersAfter?: string | null;
      },
    ) {
      const owner = [...members.values()].find(
        (m) => m.handle.toLowerCase() === handle.toLowerCase(),
      );
      if (!owner || owner.suspended || blocked(viewer, owner.id))
        throw new FixtureError("NOT_FOUND");
      return profileView(viewer, owner, followersFirst, followersAfter);
    },
    profileFollowers(
      viewer: string,
      {
        handle,
        first,
        after,
      }: { handle: string; first?: number | null; after?: string | null },
    ) {
      const owner = [...members.values()].find(
        (m) => m.handle.toLowerCase() === handle.toLowerCase(),
      );
      if (!owner || owner.suspended || blocked(viewer, owner.id))
        throw new FixtureError("NOT_FOUND");
      return followersOf(viewer, owner, first, after);
    },
    followRequests(
      viewer: string,
      { first, after }: { first?: number | null; after?: string | null },
    ) {
      const list = follows
        .filter((f) => f.targetId === viewer && f.state === "PENDING")
        .sort((a, b) => b.at - a.at)
        .map((f) => ({
          requester: summary(member(f.followerId)!),
          requestedAt: new Date(
            fixedNow - (order - f.at + 1) * 3_600_000,
          ).toISOString(),
        }));
      return page(viewer, "requests", list, first, after);
    },
    updateProfile(
      viewer: string,
      {
        input,
      }: {
        input: {
          displayName?: string | null;
          visibility?: ProfileVisibility | null;
          statisticsVisibility?: StatisticsVisibility | null;
        };
      },
    ) {
      const self = member(viewer)!;
      if (input.displayName !== undefined && input.displayName !== null) {
        const name = input.displayName.trim();
        if (!name || Array.from(name).length > 50)
          throw new FixtureError("BAD_USER_INPUT", {
            reason: "DISPLAY_NAME_INVALID",
          });
        self.displayName = name;
      }
      if (input.visibility) self.visibility = input.visibility;
      if (input.statisticsVisibility)
        self.statisticsVisibility = input.statisticsVisibility;
      return profileView(viewer, self);
    },
    requestFollow(viewer: string, { memberId }: { memberId: string }) {
      const target = member(memberId);
      if (!target || target.suspended || blocked(viewer, memberId))
        throw new FixtureError("NOT_FOUND");
      if (memberId === viewer) throw new FixtureError("BAD_USER_INPUT");
      if (!followOf(viewer, memberId))
        follow(
          viewer,
          memberId,
          target.visibility === "PUBLIC" ? "ACCEPTED" : "PENDING",
        );
      return profileView(viewer, target);
    },
    decideFollow(
      viewer: string,
      { requesterId, accept }: { requesterId: string; accept: boolean },
    ) {
      const request = followOf(requesterId, viewer);
      if (!request || request.state !== "PENDING")
        throw new FixtureError("NOT_FOUND");
      if (accept) request.state = "ACCEPTED";
      else follows = follows.filter((f) => f !== request);
      return (accept ? "ACCEPTED" : "NONE") as FollowState;
    },
    unfollow(viewer: string, { memberId }: { memberId: string }) {
      const target = member(memberId);
      if (!target || target.suspended || blocked(viewer, memberId))
        throw new FixtureError("NOT_FOUND");
      follows = follows.filter(
        (f) => !(f.followerId === viewer && f.targetId === memberId),
      );
      return profileView(viewer, target);
    },
    removeFollower(viewer: string, { memberId }: { memberId: string }) {
      const before = follows.length;
      follows = follows.filter(
        (f) => !(f.followerId === memberId && f.targetId === viewer),
      );
      return before !== follows.length;
    },
    setMemberBlocked(
      viewer: string,
      {
        memberId,
        blocked: block,
        operationId,
      }: { memberId: string; blocked: boolean; operationId: string },
    ) {
      if (memberId === viewer)
        throw new FixtureError("INVALID_INPUT", { reason: "SELF_BLOCK" });
      return once(
        viewer,
        operationId,
        `${memberId}:${block}`,
        () => {
          if (block) {
            blocks.add(viewer + ">" + memberId);
            follows = follows.filter(
              (f) =>
                !(
                  (f.followerId === viewer && f.targetId === memberId) ||
                  (f.followerId === memberId && f.targetId === viewer)
                ),
            );
          } else blocks.delete(viewer + ">" + memberId);
          return true;
        },
        () => true,
      );
    },
    setPostReaction(
      viewer: string,
      {
        postId,
        reaction,
        operationId,
      }: {
        postId: string;
        reaction?: PostReactionKind | null;
        operationId: string;
      },
    ) {
      const post = visiblePost(viewer, postId);
      return once(
        viewer,
        operationId,
        `${postId}:${reaction ?? "-"}`,
        () => {
          reactions = reactions.filter(
            (r) => !(r.postId === postId && r.memberId === viewer),
          );
          if (reaction)
            reactions.push({ postId, memberId: viewer, kind: reaction });
          return postView(viewer, post);
        },
        () => postView(viewer, post),
      );
    },
    setPostSaved(
      viewer: string,
      {
        postId,
        saved,
        operationId,
      }: { postId: string; saved: boolean; operationId: string },
    ) {
      const post = visiblePost(viewer, postId);
      return once(
        viewer,
        operationId,
        `${postId}:${saved}`,
        () => {
          if (saved) saves.add(viewer + ">" + postId);
          else saves.delete(viewer + ">" + postId);
          return postView(viewer, post);
        },
        () => postView(viewer, post),
      );
    },
    postComments(
      viewer: string,
      {
        postId,
        parentId,
        first,
        after,
      }: {
        postId: string;
        parentId?: string | null;
        first?: number | null;
        after?: string | null;
      },
    ) {
      visiblePost(viewer, postId);
      const list = comments
        .filter(
          (c) =>
            c.postId === postId &&
            (c.parentId ?? null) === (parentId ?? null) &&
            canSee(viewer, c),
        )
        .sort(
          (a, b) =>
            a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        )
        .map(commentView);
      return page(
        viewer,
        `comments:${postId}:${parentId ?? "-"}`,
        list,
        first,
        after,
      );
    },
    addPostComment(
      viewer: string,
      {
        postId,
        parentId,
        text,
        operationId,
      }: {
        postId: string;
        parentId?: string | null;
        text: string;
        operationId: string;
      },
    ) {
      visiblePost(viewer, postId);
      const trimmed = text.trim();
      if (!trimmed || Array.from(trimmed).length > 1000)
        throw new FixtureError("INVALID_INPUT", { reason: "INVALID_TEXT" });
      if (parentId) {
        const parent = comments.find(
          (c) => c.id === parentId && c.postId === postId,
        );
        if (!parent) throw new FixtureError("UNAVAILABLE");
        if (parent.parentId)
          throw new FixtureError("INVALID_INPUT", { reason: "REPLY_DEPTH" });
      }
      let created: FixtureComment | null = null;
      return once(
        viewer,
        operationId,
        `${postId}:${parentId ?? "-"}:${trimmed}`,
        () => {
          commentSerial += 1;
          created = {
            id: `00000000-0000-4000-8000-${(0x9000 + commentSerial).toString(16).padStart(12, "0")}`,
            postId,
            authorId: viewer,
            text: trimmed,
            createdAt: new Date(fixedNow + commentSerial * 1000).toISOString(),
            parentId: parentId ?? null,
          };
          comments.push(created);
          return commentView(created);
        },
        () => {
          const original = operations.get(viewer + ":" + operationId)!
            .result as PostComment;
          return commentView(comments.find((c) => c.id === original.id)!);
        },
      );
    },
    postReactions(
      viewer: string,
      {
        postId,
        first,
        after,
      }: { postId: string; first?: number | null; after?: string | null },
    ) {
      const post = visiblePost(viewer, postId);
      if (post.authorId !== viewer) throw new FixtureError("UNAVAILABLE");
      const list = reactions
        .filter((r) => r.postId === postId)
        .sort((a, b) => a.memberId.localeCompare(b.memberId))
        .map((r) => ({ member: summary(member(r.memberId)!), kind: r.kind }));
      return page(viewer, "reactions:" + postId, list, first, after);
    },
  };

  return {
    api,
    postView: (viewer: string, postId: string) => {
      const post = posts.get(postId);
      return post && canSeePost(viewer, post) ? postView(viewer, post) : null;
    },
    /** Test assertions: counts and identifiers only. */
    inspect() {
      return {
        follows: follows.map((f) => ({ ...f })),
        blocks: [...blocks],
        saves: [...saves],
        reactions: reactions.map((r) => ({ ...r })),
        comments: comments.map((c) => ({
          id: c.id,
          postId: c.postId,
          authorId: c.authorId,
          parentId: c.parentId,
          length: c.text.length,
        })),
      };
    },
    seedComments(extra: FixtureComment[]) {
      comments = [...comments, ...extra];
    },
    setVisibility(memberId: string, visibility: ProfileVisibility) {
      member(memberId)!.visibility = visibility;
    },
  };
}

/** Hands out session-bound clients with fault injection and a call log. */
export function createFixture() {
  let server = createServer();
  const calls: Call[] = [];
  const queues = new Map<Method, Behavior[]>();
  const holds = new Map<number, Hold>();
  let holdSerial = 0;

  function clientFor(viewer: string): CommunityClient {
    const run =
      <A extends Record<string, unknown>, R>(
        method: Method,
        apply: (args: A) => R,
      ) =>
      (args: A, signal?: AbortSignal): Promise<R> => {
        const logged: Record<string, unknown> = { ...args };
        if (typeof logged.text === "string")
          logged.text = { length: (logged.text as string).length };
        const call: Call = { viewer, method, args: logged };
        calls.push(call);
        const behavior = queues.get(method)?.shift();
        return new Promise<R>((resolve, reject) => {
          call.signal = !!signal;
          signal?.addEventListener(
            "abort",
            () => {
              call.signalAborted = true;
            },
            { once: true },
          );
          const ignoreAbort =
            behavior?.kind === "hold" && behavior.ignoreAbort === true;
          const abort = () => {
            call.outcome ??= "aborted";
            reject(new DOMException("aborted", "AbortError"));
          };
          if (signal?.aborted && !ignoreAbort) return abort();
          if (!ignoreAbort)
            signal?.addEventListener("abort", abort, { once: true });
          const settle = () => {
            if (signal?.aborted && !ignoreAbort) return;
            try {
              const result = apply(args);
              if (behavior?.kind === "lose") {
                call.outcome = "lost";
                reject(new FixtureError("TRANSPORT", { outcome: "unknown" }));
                return;
              }
              call.outcome = "ok";
              resolve(structuredClone(result));
            } catch (error) {
              call.outcome = "error";
              reject(error);
            }
          };
          if (!behavior || behavior.kind === "lose")
            return void queueMicrotask(settle);
          if (behavior.kind === "fail") {
            call.outcome = "error";
            return reject(new FixtureError(behavior.code, behavior));
          }
          if (behavior.kind === "delay")
            return void setTimeout(settle, behavior.ms);
          if (behavior.kind === "late") {
            // Commit now, deliver later.
            let result: R;
            try {
              result = apply(args);
            } catch (error) {
              return reject(error);
            }
            setTimeout(() => {
              if (signal?.aborted) return;
              call.outcome = "ok";
              resolve(structuredClone(result));
            }, behavior.ms);
            return;
          }
          let snapshot: { result: R } | { error: unknown } | null = null;
          if (behavior.snapshot) {
            try {
              snapshot = { result: apply(args) };
            } catch (error) {
              snapshot = { error };
            }
          }
          const id = ++holdSerial;
          holds.set(id, {
            id,
            method,
            release: (ok, code) => {
              holds.delete(id);
              if (ok && snapshot) {
                if (signal?.aborted && !ignoreAbort) return;
                if ("error" in snapshot) {
                  call.outcome = "error";
                  reject(snapshot.error);
                } else {
                  call.outcome = "ok";
                  resolve(structuredClone(snapshot.result));
                }
              } else if (ok) settle();
              else if (code) {
                call.outcome = "error";
                reject(new FixtureError(code));
              } else {
                call.outcome = "lost";
                reject(new FixtureError("TRANSPORT", { outcome: "unknown" }));
              }
            },
          });
        });
      };
    const api = server.api;
    return {
      profile: run(
        "profile",
        (a: {
          handle: string;
          followersFirst?: number | null;
          followersAfter?: string | null;
        }) => api.profile(viewer, a),
      ),
      followRequests: run(
        "followRequests",
        (a: { first?: number | null; after?: string | null }) =>
          api.followRequests(viewer, a),
      ),
      updateProfile: run(
        "updateProfile",
        (a: Parameters<typeof api.updateProfile>[1]) =>
          api.updateProfile(viewer, a),
      ),
      requestFollow: run("requestFollow", (a: { memberId: string }) =>
        api.requestFollow(viewer, a),
      ),
      decideFollow: run(
        "decideFollow",
        (a: { requesterId: string; accept: boolean }) =>
          api.decideFollow(viewer, a),
      ),
      unfollow: run("unfollow", (a: { memberId: string }) =>
        api.unfollow(viewer, a),
      ),
      removeFollower: run("removeFollower", (a: { memberId: string }) =>
        api.removeFollower(viewer, a),
      ),
      setMemberBlocked: run(
        "setMemberBlocked",
        (a: Parameters<typeof api.setMemberBlocked>[1]) =>
          api.setMemberBlocked(viewer, a),
      ),
      setPostReaction: run(
        "setPostReaction",
        (a: Parameters<typeof api.setPostReaction>[1]) =>
          api.setPostReaction(viewer, a),
      ),
      setPostSaved: run(
        "setPostSaved",
        (a: Parameters<typeof api.setPostSaved>[1]) =>
          api.setPostSaved(viewer, a),
      ),
      postComments: run(
        "postComments",
        (a: Parameters<typeof api.postComments>[1]) =>
          api.postComments(viewer, a),
      ),
      addPostComment: run(
        "addPostComment",
        (a: Parameters<typeof api.addPostComment>[1]) =>
          api.addPostComment(viewer, a),
      ),
      postReactions: run(
        "postReactions",
        (a: Parameters<typeof api.postReactions>[1]) =>
          api.postReactions(viewer, a),
      ),
    };
  }

  return {
    clientFor,
    get server() {
      return server;
    },
    reset() {
      server = createServer();
      calls.length = 0;
      queues.clear();
      for (const hold of holds.values()) hold.release(false);
      holds.clear();
    },
    queue(method: Method, ...behaviors: Behavior[]) {
      queues.set(method, [...(queues.get(method) ?? []), ...behaviors]);
    },
    holds: () => [...holds.values()].map(({ id, method }) => ({ id, method })),
    release(id: number, ok = true, code?: string) {
      holds.get(id)?.release(ok, code);
    },
    calls: () => calls.map((call) => ({ ...call, args: { ...call.args } })),
  };
}

export type Fixture = ReturnType<typeof createFixture>;
