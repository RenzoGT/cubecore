import {
  isAbort,
  isStaleCursor,
  isUnavailable,
  readFailure,
} from "./errors.ts";
import type { FeedFailure } from "./errors.ts";
import type { FeedClient, FeedKind, FeedPost } from "./types.ts";

export type FailureScope = "initial" | "more" | "refresh" | "restart";

export type Announcement = {
  id: number;
  kind: "more" | "refresh" | "restart";
  count: number;
};

export type ListState = {
  kind: FeedKind;
  posts: FeedPost[];
  endCursor: string | null;
  hasNextPage: boolean;
  /** Lifecycle of the first page. */
  status: "idle" | "loading" | "ready" | "error";
  loadingMore: boolean;
  refreshing: boolean;
  /** Set by an invalidation while the list was not visible. */
  stale: boolean;
  failure: FeedFailure | null;
  failureScope: FailureScope | null;
  announcement: Announcement | null;
};

export const defaultPageSize = 20;

/**
 * Merge a server page into the list in server order. The first occurrence of
 * an ID keeps its position; a repeated ID from an overlapping page only
 * replaces the projection when its revision is at least as new. SAVED drops
 * posts the viewer no longer saves.
 */
export function mergePage(
  existing: readonly FeedPost[],
  nodes: readonly FeedPost[],
  kind: FeedKind,
) {
  const out = existing.slice();
  const index = new Map(out.map((post, i) => [post.id, i]));
  for (const node of nodes) {
    if (kind === "SAVED" && !node.viewerSaved) continue;
    const at = index.get(node.id);
    if (at === undefined) {
      index.set(node.id, out.length);
      out.push(node);
    } else if (node.revision >= out[at]!.revision) out[at] = node;
  }
  return out;
}

function initialState(kind: FeedKind): ListState {
  return {
    kind,
    posts: [],
    endCursor: null,
    hasNextPage: false,
    status: "idle",
    loadingMore: false,
    refreshing: false,
    stale: false,
    failure: null,
    failureScope: null,
    announcement: null,
  };
}

/**
 * One paginated server list (FOLLOWING, DISCOVERY or SAVED). Every request is
 * tagged with a generation. Refresh, restart, invalidation and disposal bump
 * the generation and abort obsolete work, so late responses are discarded.
 */
export class FeedList {
  readonly kind: FeedKind;
  #client: FeedClient;
  #pageSize: number;
  #onSession: () => void;
  #state: ListState;
  #listeners = new Set<() => void>();
  #generation = 0;
  #inflight = new Set<AbortController>();
  #restarts = 0;
  #announce = 0;
  #disposed = false;
  #firstPage: Promise<void> | null = null;

  constructor(options: {
    client: FeedClient;
    kind: FeedKind;
    pageSize?: number;
    onSession?: () => void;
  }) {
    this.kind = options.kind;
    this.#client = options.client;
    this.#pageSize = Math.min(
      50,
      Math.max(1, options.pageSize ?? defaultPageSize),
    );
    this.#onSession = options.onSession ?? (() => {});
    this.#state = initialState(options.kind);
  }

  getState = () => this.#state;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #set(patch: Partial<ListState>) {
    if (this.#disposed) return;
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }

  #announcement(kind: Announcement["kind"], count: number): Announcement {
    return { id: ++this.#announce, kind, count };
  }

  #abortAll() {
    for (const controller of this.#inflight) controller.abort();
    this.#inflight.clear();
  }

  async #page(after: string | null) {
    const controller = new AbortController();
    this.#inflight.add(controller);
    try {
      return await this.#client.postFeed(
        { kind: this.kind, first: this.#pageSize, after },
        controller.signal,
      );
    } finally {
      this.#inflight.delete(controller);
    }
  }

  #session() {
    this.clear();
    this.#onSession();
  }

  /** Load the first page when the list is first shown, or refresh if stale. */
  ensureFresh() {
    if (this.#state.status === "idle") return this.#load("initial");
    if (this.#state.stale) return this.#load("refresh");
    return Promise.resolve();
  }

  /**
   * Reload the first page. While a first page is already on its way (a pull
   * during the initial load, a second pull or the keyboard action during a
   * pull) the same request is shared, so one gesture fetches once.
   */
  refresh() {
    if (this.#firstPage) return this.#firstPage;
    if (this.#state.status === "idle" || this.#state.status === "error")
      return this.#load("initial");
    return this.#load("refresh");
  }

  retry() {
    switch (this.#state.failureScope) {
      case "more":
        return this.loadMore();
      case "restart":
        return this.#load("restart");
      case "refresh":
        return this.#load("refresh");
      default:
        return this.#load("initial");
    }
  }

  markStale() {
    if (this.#state.status !== "idle") this.#set({ stale: true });
  }

  #load(scope: "initial" | "refresh" | "restart"): Promise<void> {
    const pending = this.#loadFirstPage(scope);
    this.#firstPage = pending;
    const settle = () => {
      if (this.#firstPage === pending) this.#firstPage = null;
    };
    void pending.then(settle, settle);
    return pending;
  }

  async #loadFirstPage(scope: "initial" | "refresh" | "restart") {
    if (this.#disposed) return;
    this.#abortAll();
    const generation = ++this.#generation;
    if (scope !== "restart") this.#restarts = 0;
    if (scope === "initial")
      this.#set({
        ...initialState(this.kind),
        status: "loading",
      });
    else
      this.#set({
        refreshing: scope === "refresh",
        loadingMore: scope === "restart",
        failure: null,
        failureScope: null,
        stale: false,
        // A later failure must never replay an earlier success.
        announcement: null,
      });
    try {
      const page = await this.#page(null);
      if (generation !== this.#generation) return;
      const posts = mergePage([], page.nodes, this.kind);
      this.#set({
        posts,
        endCursor: page.pageInfo.endCursor,
        hasNextPage: page.pageInfo.hasNextPage && !!page.pageInfo.endCursor,
        status: "ready",
        loadingMore: false,
        refreshing: false,
        stale: false,
        failure: null,
        failureScope: null,
        announcement:
          scope === "initial" ? null : this.#announcement(scope, posts.length),
      });
    } catch (error) {
      if (isAbort(error) || generation !== this.#generation) return;
      const failure = readFailure(error);
      if (failure.code === "UNAUTHENTICATED") return this.#session();
      if (scope === "initial")
        this.#set({ status: "error", failure, failureScope: "initial" });
      else
        this.#set({
          refreshing: false,
          loadingMore: false,
          failure,
          failureScope: scope,
          ...(scope === "restart" ? { hasNextPage: false } : {}),
        });
    }
  }

  async loadMore() {
    const state = this.#state;
    if (
      this.#disposed ||
      state.status !== "ready" ||
      state.loadingMore ||
      state.refreshing
    )
      return;
    if (state.failureScope === "restart") return this.#load("restart");
    const cursor = state.endCursor;
    if (!state.hasNextPage || !cursor) return;
    const generation = this.#generation;
    this.#set({ loadingMore: true, failure: null, failureScope: null });
    try {
      const page = await this.#page(cursor);
      if (generation !== this.#generation || this.#state.endCursor !== cursor)
        return;
      const posts = mergePage(this.#state.posts, page.nodes, this.kind);
      const next = page.pageInfo.endCursor;
      this.#restarts = 0;
      this.#set({
        posts,
        endCursor: next,
        // An unchanged or missing cursor would loop: treat it as the end.
        hasNextPage: page.pageInfo.hasNextPage && !!next && next !== cursor,
        loadingMore: false,
        announcement: this.#announcement(
          "more",
          posts.length - this.#state.posts.length,
        ),
      });
    } catch (error) {
      if (isAbort(error) || generation !== this.#generation) return;
      const failure = readFailure(error);
      if (failure.code === "UNAUTHENTICATED") return this.#session();
      if (isStaleCursor(failure) && this.#restarts === 0) {
        this.#restarts += 1;
        return this.#load("restart");
      }
      this.#set({
        loadingMore: false,
        failure,
        // A rejected cursor can only recover from the top.
        failureScope: isStaleCursor(failure) ? "restart" : "more",
      });
    }
  }

  /** Recheck one post after a post change. Never inserts a post. */
  async reloadPost(postId: string) {
    if (!this.#state.posts.some((post) => post.id === postId)) return;
    const generation = this.#generation;
    const controller = new AbortController();
    this.#inflight.add(controller);
    let fresh: FeedPost | null;
    try {
      fresh = await this.#client.post({ id: postId }, controller.signal);
    } catch (error) {
      if (isAbort(error)) return;
      const failure = readFailure(error);
      if (failure.code === "UNAUTHENTICATED") return this.#session();
      if (!isUnavailable(failure)) return;
      fresh = null;
    } finally {
      this.#inflight.delete(controller);
    }
    if (generation !== this.#generation) return;
    const posts = this.#state.posts.flatMap((post) => {
      if (post.id !== postId) return [post];
      if (!fresh || (this.kind === "SAVED" && !fresh.viewerSaved)) return [];
      return [fresh.revision >= post.revision ? fresh : post];
    });
    this.#set({ posts });
  }

  removePost(postId: string) {
    const posts = this.#state.posts.filter((post) => post.id !== postId);
    if (posts.length !== this.#state.posts.length) this.#set({ posts });
  }

  removeAuthor(memberId: string) {
    const posts = this.#state.posts.filter(
      (post) => post.author.id !== memberId,
    );
    if (posts.length !== this.#state.posts.length) this.#set({ posts });
  }

  /** Drop every projection and abort work, e.g. after an access change. */
  clear() {
    this.#abortAll();
    this.#firstPage = null;
    this.#generation += 1;
    this.#restarts = 0;
    this.#set(initialState(this.kind));
  }

  /** Abort work when the list unmounts; a later mount resumes cleanly. */
  suspend() {
    if (!this.#inflight.size) return;
    this.#abortAll();
    this.#firstPage = null;
    this.#generation += 1;
    const state = this.#state;
    if (state.status === "loading") this.#set(initialState(this.kind));
    else this.#set({ loadingMore: false, refreshing: false });
  }

  dispose() {
    this.clear();
    this.#disposed = true;
    this.#listeners.clear();
  }
}
