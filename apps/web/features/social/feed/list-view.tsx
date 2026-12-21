"use client";

import { Button } from "@repo/ui/button";
import { Notice } from "@repo/ui/feedback";
import { Icon } from "@repo/ui/icon";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { FeedCopy } from "./copy.ts";
import type { FeedFailure } from "./errors.ts";
import { scrollRoot } from "./scroll.ts";
import type { FeedList, ListState } from "./feed-list.ts";
import { StaticPageLoading, StaticPaginationLoading } from "./motion.tsx";
import type { FeedMotion } from "./motion.tsx";
import { PostCard } from "./post-card.tsx";
import type { PostCardProps } from "./post-card.tsx";
import type { Connectivity, Destination, FeedPost } from "./types.ts";

export type CardEnvironment = Omit<
  PostCardProps,
  "post" | "variant" | "visible" | "onDeleted"
>;

export const browserConnectivity: Connectivity = {
  online: () => typeof navigator === "undefined" || navigator.onLine,
  subscribe(listener) {
    window.addEventListener("online", listener);
    window.addEventListener("offline", listener);
    return () => {
      window.removeEventListener("online", listener);
      window.removeEventListener("offline", listener);
    };
  },
};

export function useOnline(connectivity: Connectivity) {
  return useSyncExternalStore(
    connectivity.subscribe,
    connectivity.online,
    () => true,
  );
}

function useListState(list: FeedList): ListState {
  return useSyncExternalStore(list.subscribe, list.getState, list.getState);
}

/** Countdown for RATE_LIMITED so retry is not offered before it can work. */
function useRetryGate(failure: FeedFailure | null) {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    const seconds = failure?.retryAfterSeconds ?? 0;
    setWaiting(seconds);
    if (!seconds) return;
    const timer = setInterval(
      () => setWaiting((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [failure]);
  return waiting;
}

export function ListView({
  list,
  active,
  copy,
  environment,
  motion,
  connectivity,
  empty,
  onNavigate,
}: {
  list: FeedList;
  active: boolean;
  copy: FeedCopy;
  environment: CardEnvironment;
  motion?: FeedMotion;
  connectivity: Connectivity;
  empty: ReactNode;
  onNavigate: (destination: Destination) => void;
}) {
  const state = useListState(list);
  const online = useOnline(connectivity);
  const sentinel = useRef<HTMLDivElement>(null);
  const waiting = useRetryGate(state.failure);
  const PageLoading = motion?.PageLoading ?? StaticPageLoading;
  const PaginationLoading =
    motion?.PaginationLoading ?? StaticPaginationLoading;

  useEffect(() => {
    if (active) void list.ensureFresh();
  }, [active, list]);

  // Pagination: fetch the next page when the end of the list approaches.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !active) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void list.loadMore();
      },
      { root: scrollRoot(element), rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, list, state.posts.length, state.hasNextPage, state.loadingMore]);

  // Reads recover by themselves when the connection returns.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current && active && state.failure)
      void list.retry();
    wasOnline.current = online;
  }, [online, active, state.failure, list]);

  const offline = !online || state.failure?.code === "NETWORK";
  const announcement = state.announcement
    ? state.announcement.kind === "restart"
      ? copy.restarted
      : state.announcement.kind === "refresh"
        ? copy.refreshed
        : copy.loadedMore(state.announcement.count)
    : "";

  if (state.status === "idle" && !active) return null;
  if (state.status === "idle" || state.status === "loading")
    return <PageLoading label={copy.loading} />;

  if (state.status === "error")
    return (
      <div className="sf-state" data-state={offline ? "offline" : "error"}>
        <span className="sf-state-icon" aria-hidden="true">
          <Icon name={offline ? "offline" : "error"} />
        </span>
        <h2>{offline ? copy.offlineTitle : copy.errorTitle}</h2>
        <p role="alert">
          {waiting
            ? copy.rateLimited(waiting)
            : offline
              ? copy.offlineDetail
              : copy.errorDetail}
        </p>
        <Button disabled={waiting > 0} onClick={() => void list.retry()}>
          <Icon name="restart" />
          {copy.retry}
        </Button>
        <Button
          variant="secondary"
          onClick={() => onNavigate({ kind: "timer" })}
        >
          <Icon name="timer" />
          {copy.openTimer}
        </Button>
      </div>
    );

  const visiblePosts = state.posts;
  return (
    <div className="sf-list" aria-busy={state.refreshing || state.loadingMore}>
      <p className="sf-visually-hidden" role="status" aria-live="polite">
        {state.refreshing ? null : announcement}
      </p>
      {state.failureScope === "refresh" && (
        <div className="sf-inline-notice">
          <Notice
            tone={offline ? "offline" : "error"}
            title={offline ? copy.offlineTitle : copy.refreshError}
            live
          />
          <Button
            variant="secondary"
            disabled={waiting > 0}
            onClick={() => void list.retry()}
          >
            {waiting ? copy.rateLimited(waiting) : copy.retry}
          </Button>
        </div>
      )}
      {visiblePosts.length === 0 ? (
        empty
      ) : (
        <ol className="sf-posts">
          {visiblePosts.map((post: FeedPost) => (
            <li key={post.id}>
              <PostCard
                {...environment}
                post={post}
                visible={active}
                onDeleted={(deleted) => list.removePost(deleted.id)}
              />
            </li>
          ))}
        </ol>
      )}
      <div ref={sentinel} className="sf-sentinel" aria-hidden="true" />
      {state.loadingMore && <PaginationLoading label={copy.loadingMore} />}
      {(state.failureScope === "more" || state.failureScope === "restart") && (
        <div className="sf-inline-notice">
          <Notice
            tone={offline ? "offline" : "error"}
            title={offline ? copy.offlineTitle : copy.moreError}
            live
          />
          <Button
            variant="secondary"
            disabled={waiting > 0}
            onClick={() => void list.retry()}
          >
            {waiting ? copy.rateLimited(waiting) : copy.retry}
          </Button>
        </div>
      )}
      {!state.hasNextPage &&
        !state.loadingMore &&
        !state.failureScope &&
        visiblePosts.length > 0 && <p className="sf-end">{copy.end}</p>}
    </div>
  );
}
