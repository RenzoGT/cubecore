"use client";

import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { feedCopy } from "./copy.ts";
import { isAbort, isUnavailable, readFailure } from "./errors.ts";
import type { FeedFailure } from "./errors.ts";
import { browserConnectivity, useOnline } from "./list-view.tsx";
import { playback, sound } from "./media.ts";
import { StaticPageLoading } from "./motion.tsx";
import type { FeedMotion } from "./motion.tsx";
import { PostCard } from "./post-card.tsx";
import type { RenderActions, RenderFollow } from "./post-card.tsx";
import {
  createMediaLeases,
  currentOrigin,
  useChanges,
  useResume,
} from "./resources.ts";
import type {
  Change,
  ChangeSource,
  Connectivity,
  Destination,
  FeedClient,
  FeedLocale,
  FeedPost,
} from "./types.ts";
import "./feed.css";

export type PostDetailProps = {
  postId: string;
  viewerId: string;
  locale: FeedLocale;
  client: FeedClient;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  /** History back. Without it, Back opens the Following feed. */
  onBack?: () => void;
  changes?: ChangeSource;
  /**
   * Revision from a publication or edit receipt. The detail waits briefly
   * for the server projection to reach it before showing an older one.
   */
  receiptRevision?: number;
  renderActions?: RenderActions;
  renderComments?: (postId: string) => ReactNode;
  renderFollow?: RenderFollow;
  onMediaDoubleTap?: (post: FeedPost) => void;
  motion?: FeedMotion;
  postLink?: (postId: string) => string;
  createId?: () => string;
  now?: () => number;
  connectivity?: Connectivity;
  /** Backoff for receipt catch-up, in milliseconds. */
  receiptBackoffMs?: readonly number[];
};

type View =
  | { kind: "checking" }
  | { kind: "ready"; post: FeedPost }
  | { kind: "unavailable" }
  | { kind: "error"; failure: FeedFailure }
  | { kind: "ended" };

const defaultBackoff = [250, 750, 1500] as const;

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/**
 * Authorized post detail by opaque ID, also used after a publication receipt.
 * Missing, revoked and deleted posts share one neutral unavailable view. The
 * post is rechecked after access changes, Back, tab resume and reconnect.
 */
export function PostDetail({
  postId,
  viewerId,
  locale,
  client,
  onNavigate,
  onInvalidate,
  onBack,
  changes,
  receiptRevision,
  renderActions,
  renderComments,
  renderFollow,
  onMediaDoubleTap,
  motion,
  postLink,
  createId,
  now,
  connectivity = browserConnectivity,
  receiptBackoffMs = defaultBackoff,
}: PostDetailProps) {
  const copy = feedCopy[locale];
  const titleId = useId();
  const [view, setView] = useState<View>({ kind: "checking" });
  const request = useRef<AbortController | null>(null);
  const online = useOnline(connectivity);
  const leases = useMemo(
    () => createMediaLeases(client, currentOrigin(), now),
    [client, now],
  );
  useEffect(() => () => leases.invalidate(), [leases]);

  const load = useCallback(
    async (hide: boolean) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      if (hide) {
        leases.invalidate();
        setView({ kind: "checking" });
      }
      try {
        let post = await client.post({ id: postId }, controller.signal);
        for (const delay of receiptRevision ? receiptBackoffMs : []) {
          if (!post || post.revision >= (receiptRevision ?? 0)) break;
          await wait(delay, controller.signal);
          post = await client.post({ id: postId }, controller.signal);
        }
        if (controller.signal.aborted) return;
        if (!post || post.id !== postId) {
          leases.invalidate();
          setView({ kind: "unavailable" });
          return;
        }
        setView({ kind: "ready", post });
      } catch (error) {
        if (isAbort(error) || controller.signal.aborted) return;
        const failure = readFailure(error);
        if (failure.code === "UNAUTHENTICATED") {
          leases.invalidate();
          setView({ kind: "ended" });
          onInvalidate?.({ kind: "session" });
          return;
        }
        if (isUnavailable(failure)) {
          leases.invalidate();
          setView({ kind: "unavailable" });
          return;
        }
        setView((current) =>
          current.kind === "ready" ? current : { kind: "error", failure },
        );
      }
    },
    [client, postId, receiptRevision, receiptBackoffMs, leases, onInvalidate],
  );

  useEffect(() => {
    void load(true);
    return () => request.current?.abort();
  }, [load]);

  useChanges(changes, (change) => {
    if (change.kind === "session") {
      request.current?.abort();
      playback.stopAll();
      sound.reset();
      leases.invalidate();
      setView({ kind: "ended" });
    } else if (change.kind === "access") {
      playback.stopAll();
      void load(true);
    } else if (change.postId === postId) {
      leases.invalidate(postId);
      void load(false);
    }
  });

  useResume(() => void load(true), now);

  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current && view.kind === "error") void load(true);
    wasOnline.current = online;
  }, [online, view.kind, load]);

  const Loading = motion?.PageLoading ?? StaticPageLoading;
  const back =
    onBack ?? (() => onNavigate({ kind: "feed", feedKind: "FOLLOWING" }));

  let body: ReactNode;
  switch (view.kind) {
    case "ended":
      body = null;
      break;
    case "checking":
      body = <Loading label={copy.checking} />;
      break;
    case "unavailable":
      body = (
        <div className="sf-state" data-state="unavailable">
          <span className="sf-state-icon" aria-hidden="true">
            <Icon name="lock" />
          </span>
          <h2>{copy.unavailableTitle}</h2>
          <p>{copy.unavailableDetail}</p>
          <Button
            variant="secondary"
            onClick={() => onNavigate({ kind: "feed", feedKind: "FOLLOWING" })}
          >
            {copy.backToFeed}
          </Button>
        </div>
      );
      break;
    case "error": {
      const offline = !online || view.failure.code === "NETWORK";
      body = (
        <div className="sf-state" data-state={offline ? "offline" : "error"}>
          <span className="sf-state-icon" aria-hidden="true">
            <Icon name={offline ? "offline" : "error"} />
          </span>
          <h2>{offline ? copy.offlineTitle : copy.detailError}</h2>
          <p role="alert">{offline ? copy.offlineDetail : copy.errorDetail}</p>
          <Button onClick={() => void load(true)}>
            <Icon name="restart" />
            {copy.retry}
          </Button>
        </div>
      );
      break;
    }
    case "ready":
      body = (
        <>
          <PostCard
            post={view.post}
            viewerId={viewerId}
            locale={locale}
            leases={leases}
            client={client}
            onNavigate={onNavigate}
            onInvalidate={onInvalidate}
            renderActions={renderActions}
            renderFollow={renderFollow}
            onMediaDoubleTap={onMediaDoubleTap}
            motion={motion}
            postLink={postLink}
            createId={createId}
            now={now}
            variant="detail"
            onDeleted={() => {
              leases.invalidate();
              setView({ kind: "unavailable" });
              onNavigate({ kind: "feed", feedKind: "FOLLOWING" });
            }}
          />
          {renderComments && (
            <section className="sf-comments">
              {renderComments(view.post.id)}
            </section>
          )}
        </>
      );
      break;
  }

  return (
    <section className="sf-screen sf-detail" aria-labelledby={titleId}>
      <header className="sf-detail-header">
        <button
          type="button"
          className="sf-icon-button"
          aria-label={copy.back}
          onClick={back}
        >
          <Icon name="back" />
        </button>
        <h1 id={titleId}>{copy.postTitle}</h1>
        <span className="sf-header-spacer" aria-hidden="true" />
      </header>
      <div className="sf-detail-body" aria-busy={view.kind === "checking"}>
        {body}
      </div>
    </section>
  );
}
