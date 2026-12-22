// Shared interaction state for reactions, saves and follows. One instance
// per session generation (INT remounts on change). The feed's explicit
// controls, double-tap and follow buttons all go through it, so every
// surface shows the same server-confirmed state.
//
// Ordering strategy (tested): one request in flight per post and channel
// (reaction, save). Taps while a request is in flight only change the
// desired value; when the acknowledgement arrives the store sends at most
// one follow-up for the latest desired value. A lost acknowledgement keeps
// the exact intent (value and operation ID) and replays it before any newer
// intent. Nothing retries automatically.
import { isAbort, readFailure, retryDelayMs } from "./errors.ts";
import type { Failure } from "./errors.ts";
import type {
  Change,
  CommunityClient,
  FollowState,
  InteractionPost,
  MemberSummary,
  PostReactionKind,
  Profile,
} from "./types.ts";

export type InteractionClient = Pick<
  CommunityClient,
  | "setPostReaction"
  | "setPostSaved"
  | "requestFollow"
  | "unfollow"
  | "postReactions"
>;

export type InteractionsOptions = {
  viewerId: string;
  client: InteractionClient;
  onInvalidate?: (change: Change) => void;
  createId?: () => string;
  now?: () => number;
  /** Timer seam for rate-limit expiry. Returns a cancel function. */
  schedule?: (callback: () => void, ms: number) => () => void;
};

type Reaction = PostReactionKind | null;
type ChannelName = "reaction" | "saved";
type Family = "reaction" | "saved" | "follow";

type Channel<T> = {
  desired: T;
  inflight: { value: T; operationId: string } | null;
  uncertain: { value: T; operationId: string } | null;
  failure: Failure | null;
};

type Entry = {
  postId: string;
  authorId: string;
  viewerReaction: Reaction;
  viewerSaved: boolean;
  reactionCount: number;
  commentCount: number;
  commentSeq: number;
  observed: string;
  reaction: Channel<Reaction>;
  saved: Channel<boolean>;
  unavailable: boolean;
  view: PostInteractionView | null;
};

export type ChannelView<T> = {
  /** What the control shows as selected: the latest intent. */
  value: T;
  /** Last value the server confirmed. */
  confirmed: T;
  pending: boolean;
  uncertain: boolean;
  failure: Failure | null;
};

export type PostInteractionView = {
  postId: string;
  isAuthor: boolean;
  reaction: ChannelView<Reaction>;
  saved: ChannelView<boolean>;
  /** Server counts only. Never adjusted locally. */
  reactionCount: number;
  commentCount: number;
  unavailable: boolean;
  reactionLimitedUntil: number | null;
  savedLimitedUntil: number | null;
};

type FollowAction = "follow" | "unfollow";
type FollowEntry = {
  memberId: string;
  state: FollowState;
  base: FollowState;
  pending: FollowAction | null;
  uncertain: FollowAction | null;
  failure: Failure | null;
  view: FollowView | null;
};

export type FollowView = {
  state: FollowState;
  pending: FollowAction | null;
  uncertain: FollowAction | null;
  failure: Failure | null;
  limitedUntil: number | null;
};

export type ActionResult =
  | "sent"
  | "queued"
  | "kept"
  | "limited"
  | "unavailable";

export type Interactions = ReturnType<typeof createInteractions>;

function uuid() {
  return crypto.randomUUID();
}

function defaultSchedule(callback: () => void, ms: number) {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
}

function snapshotKey(post: InteractionPost) {
  return [
    post.viewerReaction ?? "-",
    post.viewerSaved ? 1 : 0,
    post.reactionCount,
    post.commentCount,
  ].join("|");
}

export function createInteractions({
  viewerId,
  client,
  onInvalidate,
  createId = uuid,
  now = Date.now,
  schedule = defaultSchedule,
}: InteractionsOptions) {
  const posts = new Map<string, Entry>();
  const follows = new Map<string, FollowEntry>();
  const limits = new Map<Family, number>();
  const timers = new Map<Family, () => void>();
  const listeners = new Set<() => void>();
  let controller = new AbortController();
  let generation = 0;
  let seq = 0;
  let disposed = false;

  function notify() {
    for (const listener of [...listeners]) listener();
  }

  function touch(entry: Entry) {
    entry.view = null;
  }

  function limitedUntil(family: Family) {
    const until = limits.get(family);
    if (until === undefined) return null;
    if (now() >= until) {
      limits.delete(family);
      return null;
    }
    return until;
  }

  function limit(family: Family, failure: Failure) {
    const until = now() + retryDelayMs(failure);
    limits.set(family, until);
    timers.get(family)?.();
    timers.set(
      family,
      schedule(
        () => {
          timers.delete(family);
          if (limits.get(family) === until) limits.delete(family);
          for (const entry of posts.values()) touch(entry);
          for (const entry of follows.values()) entry.view = null;
          notify();
        },
        Math.max(0, until - now()),
      ),
    );
    for (const entry of posts.values()) touch(entry);
    for (const entry of follows.values()) entry.view = null;
  }

  function channel<T>(value: T): Channel<T> {
    return { desired: value, inflight: null, uncertain: null, failure: null };
  }

  function confirmed(entry: Entry, name: ChannelName) {
    return name === "reaction" ? entry.viewerReaction : entry.viewerSaved;
  }

  /** Adopt a server projection supplied by A when nothing is pending. */
  function observe(post: InteractionPost) {
    if (disposed) return;
    const key = snapshotKey(post);
    const entry = posts.get(post.id);
    if (!entry) {
      posts.set(post.id, {
        postId: post.id,
        authorId: post.author.id,
        viewerReaction: post.viewerReaction,
        viewerSaved: post.viewerSaved,
        reactionCount: post.reactionCount,
        commentCount: post.commentCount,
        commentSeq: ++seq,
        observed: key,
        reaction: channel<Reaction>(post.viewerReaction),
        saved: channel(post.viewerSaved),
        unavailable: false,
        view: null,
      });
      notify();
      return;
    }
    if (entry.observed === key) return;
    const busy = (c: Channel<unknown>) =>
      c.inflight !== null || c.uncertain !== null;
    if (busy(entry.reaction) || busy(entry.saved)) return;
    entry.observed = key;
    entry.viewerReaction = post.viewerReaction;
    entry.viewerSaved = post.viewerSaved;
    entry.reactionCount = post.reactionCount;
    entry.commentCount = post.commentCount;
    entry.commentSeq = ++seq;
    entry.reaction.desired = post.viewerReaction;
    entry.saved.desired = post.viewerSaved;
    entry.unavailable = false;
    touch(entry);
    notify();
  }

  function view(postId: string): PostInteractionView | null {
    const entry = posts.get(postId);
    if (!entry) return null;
    if (entry.view) return entry.view;
    const channelView = <T>(c: Channel<T>, value: T): ChannelView<T> => ({
      value: c.desired,
      confirmed: value,
      pending: c.inflight !== null,
      uncertain: c.uncertain !== null,
      failure: c.failure,
    });
    entry.view = {
      postId,
      isAuthor: entry.authorId === viewerId,
      reaction: channelView(entry.reaction, entry.viewerReaction),
      saved: channelView(entry.saved, entry.viewerSaved),
      reactionCount: entry.reactionCount,
      commentCount: entry.commentCount,
      unavailable: entry.unavailable,
      reactionLimitedUntil: limitedUntil("reaction"),
      savedLimitedUntil: limitedUntil("saved"),
    };
    return entry.view;
  }

  function apply(
    entry: Entry,
    name: ChannelName,
    post: InteractionPost,
    at: number,
  ) {
    if (name === "reaction") {
      entry.viewerReaction = post.viewerReaction;
      entry.reactionCount = post.reactionCount;
    } else {
      entry.viewerSaved = post.viewerSaved;
    }
    if (at > entry.commentSeq) {
      entry.commentCount = post.commentCount;
      entry.commentSeq = at;
    }
  }

  function pump(entry: Entry, name: ChannelName) {
    if (disposed || entry.unavailable) return;
    const c = (name === "reaction" ? entry.reaction : entry.saved) as Channel<
      Reaction | boolean
    >;
    if (c.inflight || limitedUntil(name) !== null) return;
    let intent: { value: Reaction | boolean; operationId: string };
    if (c.uncertain) intent = c.uncertain;
    else if (c.desired !== confirmed(entry, name))
      intent = { value: c.desired, operationId: createId() };
    else return;
    const at = ++seq;
    const run = generation;
    c.inflight = intent;
    c.failure = null;
    touch(entry);
    notify();
    const { signal } = controller;
    const request =
      name === "reaction"
        ? client.setPostReaction(
            {
              postId: entry.postId,
              reaction: intent.value as Reaction,
              operationId: intent.operationId,
            },
            signal,
          )
        : client.setPostSaved(
            {
              postId: entry.postId,
              saved: intent.value as boolean,
              operationId: intent.operationId,
            },
            signal,
          );
    request.then(
      (post) => {
        if (run !== generation || posts.get(entry.postId) !== entry) return;
        c.inflight = null;
        if (c.uncertain?.operationId === intent.operationId) c.uncertain = null;
        apply(entry, name, post, at);
        // Converge on the server: if nothing newer was asked, show its answer.
        if (c.desired === intent.value) c.desired = confirmed(entry, name);
        touch(entry);
        onInvalidate?.({ kind: "post", postId: entry.postId });
        notify();
        pump(entry, name);
      },
      (error: unknown) => {
        if (run !== generation || posts.get(entry.postId) !== entry) return;
        c.inflight = null;
        touch(entry);
        if (isAbort(error)) {
          notify();
          return;
        }
        const failure = readFailure(error);
        const replay = c.uncertain?.operationId === intent.operationId;
        switch (failure.kind) {
          case "session":
            clear();
            onInvalidate?.({ kind: "session" });
            return;
          case "uncertain":
            c.uncertain = intent;
            c.failure = failure;
            break;
          case "unavailable":
            entry.unavailable = true;
            for (const other of [entry.reaction, entry.saved] as Channel<
              Reaction | boolean
            >[]) {
              other.uncertain = null;
            }
            entry.reaction.desired = entry.viewerReaction;
            entry.saved.desired = entry.viewerSaved;
            c.failure = failure;
            onInvalidate?.({ kind: "post", postId: entry.postId });
            break;
          case "rateLimited":
            limit(name, failure);
            // A rate-limited replay may still have committed earlier.
            if (!replay) c.desired = confirmed(entry, name);
            c.failure = failure;
            break;
          default:
            // A definitive rejection of the same operation ID means the
            // original never committed.
            c.uncertain = null;
            c.desired = confirmed(entry, name);
            c.failure = failure;
        }
        notify();
      },
    );
  }

  function act(
    postId: string,
    name: ChannelName,
    value: Reaction | boolean,
  ): ActionResult {
    const entry = posts.get(postId);
    if (!entry || disposed || entry.unavailable) return "unavailable";
    if (limitedUntil(name) !== null) return "limited";
    const c = (name === "reaction" ? entry.reaction : entry.saved) as Channel<
      Reaction | boolean
    >;
    c.desired = value;
    c.failure = null;
    touch(entry);
    const queued = c.inflight !== null;
    pump(entry, name);
    notify();
    return queued ? "queued" : "sent";
  }

  function current(postId: string, name: ChannelName) {
    const entry = posts.get(postId);
    if (!entry) return undefined;
    return name === "reaction" ? entry.reaction.desired : entry.saved.desired;
  }

  /** Heart tap: like, or remove whatever reaction is current. */
  function toggleLike(post: InteractionPost): ActionResult {
    observe(post);
    return act(
      post.id,
      "reaction",
      current(post.id, "reaction") ? null : "LIKE",
    );
  }

  /** Picker choice. Choosing the active reaction removes it. */
  function choose(post: InteractionPost, kind: PostReactionKind): ActionResult {
    observe(post);
    return act(
      post.id,
      "reaction",
      current(post.id, "reaction") === kind ? null : kind,
    );
  }

  /** Media double-tap: like once. Never removes or replaces a reaction. */
  function doubleTap(post: InteractionPost): ActionResult {
    observe(post);
    const entry = posts.get(post.id);
    if (!entry || entry.unavailable) return "unavailable";
    if (current(post.id, "reaction")) return "kept";
    return act(post.id, "reaction", "LIKE");
  }

  function toggleSaved(post: InteractionPost): ActionResult {
    observe(post);
    return act(post.id, "saved", !current(post.id, "saved"));
  }

  /** Replay a lost acknowledgement, or clear a failure, on explicit request. */
  function retry(postId: string, name: ChannelName) {
    const entry = posts.get(postId);
    if (!entry) return;
    (name === "reaction" ? entry.reaction : entry.saved).failure = null;
    touch(entry);
    pump(entry, name);
    notify();
  }

  // Follows

  function observeFollow(memberId: string, state: FollowState) {
    if (disposed) return;
    const entry = follows.get(memberId);
    if (!entry) {
      follows.set(memberId, {
        memberId,
        state,
        base: state,
        pending: null,
        uncertain: null,
        failure: null,
        view: null,
      });
      notify();
      return;
    }
    if (entry.base === state || entry.pending) return;
    entry.base = state;
    entry.state = state;
    entry.view = null;
    notify();
  }

  function followView(memberId: string): FollowView | null {
    const entry = follows.get(memberId);
    if (!entry) return null;
    entry.view ??= {
      state: entry.state,
      pending: entry.pending,
      uncertain: entry.uncertain,
      failure: entry.failure,
      limitedUntil: limitedUntil("follow"),
    };
    return entry.view;
  }

  /**
   * requestFollow and unfollow are naturally idempotent (no operation ID in
   * the schema): repeating returns the same state and never a second request.
   */
  async function follow(
    member: MemberSummary,
    action: FollowAction,
  ): Promise<Profile | null> {
    // Without a rendered projection, assume no follow until the server answers.
    if (!follows.has(member.id)) observeFollow(member.id, "NONE");
    const entry = follows.get(member.id);
    if (!entry || entry.pending || disposed) return null;
    if (limitedUntil("follow") !== null) return null;
    const run = generation;
    entry.pending = action;
    entry.failure = null;
    entry.view = null;
    notify();
    try {
      const args = { memberId: member.id };
      const profile =
        action === "follow"
          ? await client.requestFollow(args, controller.signal)
          : await client.unfollow(args, controller.signal);
      if (run !== generation) return null;
      entry.pending = null;
      entry.uncertain = null;
      entry.state = profile.viewerFollowState;
      entry.view = null;
      onInvalidate?.({ kind: "access", memberId: member.id });
      notify();
      return profile;
    } catch (error) {
      if (run !== generation) return null;
      entry.pending = null;
      entry.view = null;
      if (!isAbort(error)) {
        const failure = readFailure(error);
        if (failure.kind === "session") {
          clear();
          onInvalidate?.({ kind: "session" });
          return null;
        }
        if (failure.kind === "rateLimited") limit("follow", failure);
        entry.failure = failure;
        entry.uncertain = failure.kind === "uncertain" ? action : null;
        if (failure.kind === "unavailable")
          onInvalidate?.({ kind: "access", memberId: member.id });
      }
      notify();
      return null;
    }
  }

  /** Forget everything: viewer change, session end or access loss. */
  function clear() {
    generation += 1;
    controller.abort();
    controller = new AbortController();
    posts.clear();
    follows.clear();
    limits.clear();
    for (const cancel of timers.values()) cancel();
    timers.clear();
    notify();
  }

  /** Inbound invalidation from other modules or tabs. */
  function handleChange(change: Change) {
    if (change.kind === "session") clear();
    // Post and access changes: A re-fetches and passes the new projection,
    // which observe() adopts once nothing is pending.
  }

  return {
    viewerId,
    client,
    observe,
    view,
    toggleLike,
    choose,
    doubleTap,
    toggleSaved,
    retry,
    observeFollow,
    followView,
    follow,
    clear,
    handleChange,
    dispose() {
      clear();
      disposed = true;
      listeners.clear();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
