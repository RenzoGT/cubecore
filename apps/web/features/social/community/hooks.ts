"use client";

import { useEffect, useReducer, useRef, useSyncExternalStore } from "react";
import type {
  FollowView,
  Interactions,
  PostInteractionView,
} from "./interactions.ts";
import type {
  Change,
  ChangeSource,
  FollowState,
  InteractionPost,
} from "./types.ts";

/** Server-confirmed interaction state for one post, shared by every surface. */
export function useInteraction(
  interactions: Interactions,
  post: InteractionPost,
): PostInteractionView | null {
  useEffect(() => {
    interactions.observe(post);
  }, [interactions, post]);
  return useSyncExternalStore(
    interactions.subscribe,
    () => interactions.view(post.id),
    () => null,
  );
}

export function useFollow(
  interactions: Interactions,
  memberId: string,
  state: FollowState,
): FollowView | null {
  useEffect(() => {
    interactions.observeFollow(memberId, state);
  }, [interactions, memberId, state]);
  return useSyncExternalStore(
    interactions.subscribe,
    () => interactions.followView(memberId),
    () => null,
  );
}

/** Subscribe to inbound invalidations with the latest handler. */
export function useChanges(
  changes: ChangeSource | undefined,
  handler: (change: Change) => void,
) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!changes) return;
    return changes.subscribe((change) => latest.current(change));
  }, [changes]);
}

/** Re-render each second until a deadline passes, for rate-limit waits. */
export function useCountdown(
  until: number | null,
  now: () => number = Date.now,
) {
  const [, tick] = useReducer((value: number) => value + 1, 0);
  const left = until === null ? 0 : until - now();
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(tick, Math.min(left, 1000));
    return () => clearTimeout(timer);
  });
  return left > 0 ? Math.ceil(left / 1000) : 0;
}
