"use client";

import { useEffect, useMemo, useRef } from "react";
import { FeedList } from "./feed-list.ts";
import { MediaLeases, playback, sound } from "./media.ts";
import type { Change, ChangeSource, FeedClient, FeedKind } from "./types.ts";

export function currentOrigin() {
  return typeof location === "undefined" ? "http://localhost" : location.origin;
}

export function createMediaLeases(
  client: Pick<FeedClient, "postMediaGrant">,
  origin = currentOrigin(),
  now?: () => number,
) {
  return new MediaLeases({
    request: (postId, purpose, signal) =>
      client.postMediaGrant({ postId, purpose }, signal),
    origin,
    now,
  });
}

/** Lists and media leases bound to one client (one session generation). */
export function useFeedResources<K extends FeedKind>(options: {
  client: FeedClient;
  kinds: readonly K[];
  pageSize?: number;
  now?: () => number;
  onSession: () => void;
}) {
  const { client, pageSize, now } = options;
  const onSession = useRef(options.onSession);
  onSession.current = options.onSession;
  const key = options.kinds.join(",");
  const resources = useMemo(() => {
    const lists = {} as Record<K, FeedList>;
    for (const kind of key.split(",") as K[])
      lists[kind] = new FeedList({
        client,
        kind,
        pageSize,
        onSession: () => onSession.current(),
      });
    return { lists, leases: createMediaLeases(client, currentOrigin(), now) };
  }, [client, key, pageSize, now]);
  useEffect(
    () => () => {
      // Leaving the screen stops playback and drops every capability.
      resources.leases.invalidate();
      for (const list of Object.values<FeedList>(resources.lists))
        list.suspend();
    },
    [resources],
  );
  return resources;
}

/** Shared handling of inbound invalidations for lists and media. */
export function applyChange(
  change: Change,
  lists: FeedList[],
  active: FeedList | null,
  leases: MediaLeases,
) {
  if (change.kind === "post") {
    leases.invalidate(change.postId);
    for (const list of lists) void list.reloadPost(change.postId);
    return;
  }
  // Access or session change: stop playback, drop capabilities and remove
  // every projection before anything is shown again.
  playback.stopAll();
  leases.invalidate();
  for (const list of lists) list.clear();
  if (change.kind === "session") {
    sound.reset();
    return;
  }
  void active?.ensureFresh();
}

export function useChanges(
  changes: ChangeSource | undefined,
  handler: (change: Change) => void,
) {
  const current = useRef(handler);
  current.current = handler;
  useEffect(
    () => changes?.subscribe((change) => current.current(change)),
    [changes],
  );
}

/**
 * Recheck after tab resume and Back (bfcache). `recheck(hiddenMs)` receives
 * how long the page was hidden; Infinity for a restored page.
 */
export function useResume(recheck: (hiddenMs: number) => void, now = Date.now) {
  const current = useRef(recheck);
  current.current = recheck;
  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = now();
      else if (hiddenAt !== null) {
        const hidden = now() - hiddenAt;
        hiddenAt = null;
        current.current(hidden);
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) current.current(Number.POSITIVE_INFINITY);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [now]);
}
