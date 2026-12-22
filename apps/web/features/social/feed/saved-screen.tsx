"use client";

import { Icon } from "@repo/ui/icon";
import { useId, useState } from "react";
import { feedCopy } from "./copy.ts";
import { EmptyState } from "./feed-screen.tsx";
import { browserConnectivity, ListView } from "./list-view.tsx";
import type { CardEnvironment } from "./list-view.tsx";
import type { FeedMotion } from "./motion.tsx";
import type { RenderActions, RenderFollow } from "./post-card.tsx";
import {
  applyChange,
  useChanges,
  useFeedResources,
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

export type SavedScreenProps = {
  viewerId: string;
  locale: FeedLocale;
  client: FeedClient;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  onBack?: () => void;
  changes?: ChangeSource;
  renderActions?: RenderActions;
  renderFollow?: RenderFollow;
  onMediaDoubleTap?: (post: FeedPost) => void;
  motion?: FeedMotion;
  postLink?: (postId: string) => string;
  createId?: () => string;
  now?: () => number;
  pageSize?: number;
  connectivity?: Connectivity;
  recheckAfterHiddenMs?: number;
};

/**
 * The viewer's private SAVED collection in server order. Posts the viewer
 * unsaves or can no longer access leave the list on recheck.
 */
export function SavedScreen({
  viewerId,
  locale,
  client,
  onNavigate,
  onInvalidate,
  onBack,
  changes,
  renderActions,
  renderFollow,
  onMediaDoubleTap,
  motion,
  postLink,
  createId,
  now,
  pageSize,
  connectivity = browserConnectivity,
  recheckAfterHiddenMs = 0,
}: SavedScreenProps) {
  const copy = feedCopy[locale];
  const titleId = useId();
  const [ended, setEnded] = useState(false);
  const { lists, leases } = useFeedResources({
    client,
    kinds: ["SAVED"] as const,
    pageSize,
    now,
    onSession: () => {
      setEnded(true);
      onInvalidate?.({ kind: "session" });
    },
  });
  const list = lists.SAVED;

  useChanges(changes, (change) => {
    applyChange(change, [list], list, leases);
    if (change.kind === "session") setEnded(true);
  });
  useResume((hiddenMs) => {
    if (hiddenMs < recheckAfterHiddenMs) return;
    leases.invalidate();
    void list.refresh();
  }, now);

  const environment: CardEnvironment = {
    viewerId,
    locale,
    leases,
    client,
    onNavigate,
    onInvalidate: (change) => {
      if (change.kind === "post") list.removePost(change.postId);
      onInvalidate?.(change);
    },
    renderActions,
    renderFollow,
    onMediaDoubleTap,
    motion,
    postLink,
    createId,
    now,
  };

  return (
    <section className="sf-screen sf-saved" aria-labelledby={titleId}>
      <header className="sf-detail-header">
        {onBack ? (
          <button
            type="button"
            className="sf-icon-button"
            aria-label={copy.back}
            onClick={onBack}
          >
            <Icon name="back" />
          </button>
        ) : (
          <span className="sf-header-spacer" aria-hidden="true" />
        )}
        <div className="sf-title-stack">
          <h1 id={titleId}>{copy.savedTitle}</h1>
          <p>{copy.savedSubtitle}</p>
        </div>
        <span className="sf-header-spacer" aria-hidden="true" />
      </header>
      {!ended && (
        <>
          <p className="sf-lock-note" data-boxed="true">
            <Icon name="lock" />
            <span>{copy.savedNotice}</span>
          </p>
          <ListView
            list={list}
            active
            copy={copy}
            environment={environment}
            motion={motion}
            connectivity={connectivity}
            onNavigate={onNavigate}
            empty={
              <EmptyState
                title={copy.savedEmptyTitle}
                detail={copy.savedEmptyDetail}
              />
            }
          />
        </>
      )}
    </section>
  );
}
