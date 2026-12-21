import { isAbort, readFailure } from "./errors.ts";
import { mediaUrlAllowed } from "./links.ts";
import type { PostMediaGrant, PostMediaPurpose } from "./types.ts";

export type Lease = { url: string; expiresAtMs: number };

/** Renew a cached grant this long before its stated expiry. */
const expiryMarginMs = 5_000;

function abortError() {
  return new DOMException("The media lease was released.", "AbortError");
}

type Pending = {
  promise: Promise<Lease>;
  controller: AbortController;
  waiters: number;
};

/**
 * In-memory POSTER and PLAYBACK grants for one screen and session
 * generation. Grants are requested on demand, separately per purpose, shared
 * between concurrent callers and dropped on invalidation or disposal. Nothing
 * is persisted, logged or exposed outside the players that requested it.
 */
export class MediaLeases {
  #request: (
    postId: string,
    purpose: PostMediaPurpose,
    signal: AbortSignal,
  ) => Promise<PostMediaGrant>;
  #now: () => number;
  #origin: string;
  #cache = new Map<string, Lease>();
  #pending = new Map<string, Pending>();
  #listeners = new Set<(postId: string | null) => void>();
  #generation = 0;
  #disposed = false;

  constructor(options: {
    request: (
      postId: string,
      purpose: PostMediaPurpose,
      signal: AbortSignal,
    ) => Promise<PostMediaGrant>;
    origin: string;
    now?: () => number;
  }) {
    this.#request = options.request;
    this.#origin = options.origin;
    this.#now = options.now ?? Date.now;
  }

  get disposed() {
    return this.#disposed;
  }

  /** Listen for revocation: null means every post. */
  onInvalidate(listener: (postId: string | null) => void) {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  isExpired(lease: Lease) {
    return lease.expiresAtMs <= this.#now();
  }

  /** Milliseconds until the lease's deadline (negative once expired). */
  remainingMs(lease: Lease) {
    return lease.expiresAtMs - this.#now();
  }

  async acquire(
    postId: string,
    purpose: PostMediaPurpose,
    options: { signal?: AbortSignal; fresh?: boolean } = {},
  ): Promise<Lease> {
    const { signal, fresh = false } = options;
    if (this.#disposed || signal?.aborted) throw abortError();
    const key = postId + "\u0000" + purpose;
    const cached = this.#cache.get(key);
    if (cached && !fresh && cached.expiresAtMs - this.#now() > expiryMarginMs)
      return cached;
    if (fresh) this.#cache.delete(key);
    let pending = this.#pending.get(key);
    if (!pending) {
      const controller = new AbortController();
      const generation = this.#generation;
      const promise = this.#request(postId, purpose, controller.signal).then(
        (grant) => {
          if (generation !== this.#generation || this.#disposed)
            throw abortError();
          if (
            typeof grant?.url !== "string" ||
            !mediaUrlAllowed(grant.url, this.#origin)
          )
            throw { code: "UNKNOWN" };
          const expiresAtMs = Date.parse(grant.expiresAt);
          const lease = {
            url: grant.url,
            expiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : 0,
          };
          this.#cache.set(key, lease);
          return lease;
        },
      );
      pending = { promise, controller, waiters: 0 };
      this.#pending.set(key, pending);
      const settle = () => {
        if (this.#pending.get(key) === pending) this.#pending.delete(key);
      };
      promise.then(settle, settle);
    }
    const shared = pending;
    shared.waiters += 1;
    return new Promise<Lease>((resolve, reject) => {
      let done = false;
      const onAbort = () => {
        if (done) return;
        done = true;
        shared.waiters -= 1;
        if (shared.waiters <= 0) shared.controller.abort();
        reject(abortError());
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      shared.promise.then(
        (lease) => {
          if (done) return;
          done = true;
          signal?.removeEventListener("abort", onAbort);
          resolve(lease);
        },
        (error: unknown) => {
          if (done) return;
          done = true;
          signal?.removeEventListener("abort", onAbort);
          reject(isAbort(error) ? error : readFailure(error));
        },
      );
    });
  }

  /** Drop capabilities for one post or all posts and stop their players. */
  invalidate(postId: string | null = null) {
    if (postId === null) {
      this.#generation += 1;
      this.#cache.clear();
      for (const pending of this.#pending.values()) pending.controller.abort();
      this.#pending.clear();
    } else {
      for (const purpose of ["POSTER", "PLAYBACK"] as const) {
        const key = postId + "\u0000" + purpose;
        this.#cache.delete(key);
        this.#pending.get(key)?.controller.abort();
        this.#pending.delete(key);
      }
    }
    for (const listener of Array.from(this.#listeners)) listener(postId);
  }

  dispose() {
    if (this.#disposed) return;
    this.invalidate(null);
    this.#disposed = true;
    this.#listeners.clear();
  }
}

// One active player at a time across every mounted feed surface.
const players = new Map<string, () => void>();
let activePlayer: string | null = null;

export const playback = {
  claim(id: string, stop: () => void) {
    if (activePlayer && activePlayer !== id) {
      const previous = players.get(activePlayer);
      players.delete(activePlayer);
      previous?.();
    }
    activePlayer = id;
    players.set(id, stop);
  },
  release(id: string) {
    if (activePlayer === id) activePlayer = null;
    players.delete(id);
  },
  stopAll() {
    const stops = Array.from(players.values());
    players.clear();
    activePlayer = null;
    for (const stop of stops) stop();
  },
  get active() {
    return activePlayer;
  },
};

// Session-wide sound preference, in memory only. Players always start muted.
let muted = true;
const soundListeners = new Set<() => void>();

export const sound = {
  get muted() {
    return muted;
  },
  set(value: boolean) {
    if (muted === value) return;
    muted = value;
    for (const listener of soundListeners) listener();
  },
  subscribe(listener: () => void) {
    soundListeners.add(listener);
    return () => {
      soundListeners.delete(listener);
    };
  },
  reset() {
    sound.set(true);
  },
};
