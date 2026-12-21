"use client";

import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Brand } from "../../../components/brand";
import { feedCopy } from "./copy.ts";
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

type HomeFeed = "FOLLOWING" | "DISCOVERY";
const feeds = ["FOLLOWING", "DISCOVERY"] as const;

export type FeedScreenProps = {
  viewerId: string;
  locale: FeedLocale;
  client: FeedClient;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  /** Inbound invalidations from other modules and tabs. */
  changes?: ChangeSource;
  initialFeed?: HomeFeed;
  onFeedChange?: (feed: HomeFeed) => void;
  renderActions?: RenderActions;
  renderFollow?: RenderFollow;
  onMediaDoubleTap?: (post: FeedPost) => void;
  motion?: FeedMotion;
  postLink?: (postId: string) => string;
  createId?: () => string;
  now?: () => number;
  pageSize?: number;
  connectivity?: Connectivity;
  /** Refresh the visible list after the tab was hidden this long. */
  recheckAfterHiddenMs?: number;
};

/**
 * Home feed with centered Following and For you tabs. Each list keeps its own
 * scroll position, pagination and recovery state and shows posts in server
 * order. Own posts are never inserted locally.
 */
export function FeedScreen({
  viewerId,
  locale,
  client,
  onNavigate,
  onInvalidate,
  changes,
  initialFeed = "FOLLOWING",
  onFeedChange,
  renderActions,
  renderFollow,
  onMediaDoubleTap,
  motion,
  postLink,
  createId,
  now,
  pageSize,
  connectivity = browserConnectivity,
  recheckAfterHiddenMs = 15_000,
}: FeedScreenProps) {
  const copy = feedCopy[locale];
  const id = useId();
  const [feed, setFeed] = useState<HomeFeed>(initialFeed);
  const [ended, setEnded] = useState(false);
  const tabs = useRef<Partial<Record<HomeFeed, HTMLButtonElement | null>>>({});
  const scroll = useRef<Partial<Record<HomeFeed, number>>>({});
  const { lists, leases } = useFeedResources({
    client,
    kinds: feeds,
    pageSize,
    now,
    onSession: () => {
      setEnded(true);
      onInvalidate?.({ kind: "session" });
    },
  });
  const active = lists[feed];
  const activeState = useSyncExternalStore(
    active.subscribe,
    active.getState,
    active.getState,
  );

  useChanges(changes, (change) => {
    applyChange(change, Object.values(lists), active, leases);
    if (change.kind === "session") setEnded(true);
    else if (change.kind === "access") lists[otherFeed(feed)].markStale();
  });

  useResume((hiddenMs) => {
    if (hiddenMs < recheckAfterHiddenMs) return;
    leases.invalidate();
    lists[otherFeed(feed)].markStale();
    void active.refresh();
  }, now);

  const select = useCallback(
    (next: HomeFeed, focus = false) => {
      if (next === feed) return;
      const root = document.scrollingElement;
      if (root) scroll.current[feed] = root.scrollTop;
      setFeed(next);
      onFeedChange?.(next);
      if (focus) tabs.current[next]?.focus();
    },
    [feed, onFeedChange],
  );

  // Restore the selected list's own scroll position.
  useLayoutEffect(() => {
    const root = document.scrollingElement;
    if (root) root.scrollTop = scroll.current[feed] ?? 0;
  }, [feed]);

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    let next: HomeFeed | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight")
      next = otherFeed(feed);
    else if (event.key === "Home") next = "FOLLOWING";
    else if (event.key === "End") next = "DISCOVERY";
    if (!next) return;
    event.preventDefault();
    if (next === feed) tabs.current[next]?.focus();
    else select(next, true);
  };

  const environment: CardEnvironment = {
    viewerId,
    locale,
    leases,
    client,
    onNavigate,
    onInvalidate: (change) => {
      if (change.kind === "post")
        for (const list of Object.values(lists)) list.removePost(change.postId);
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

  if (ended)
    return <section className="sf-screen" aria-label={copy.feedLabel} />;

  const label = (kind: HomeFeed) =>
    kind === "FOLLOWING" ? copy.following : copy.forYou;
  const tabId = (kind: HomeFeed) => id + "-tab-" + kind;
  const panelId = (kind: HomeFeed) => id + "-panel-" + kind;
  const pageContent = (kind: HomeFeed) => (
    <ListView
      list={lists[kind]}
      active={kind === feed}
      copy={copy}
      environment={environment}
      motion={motion}
      connectivity={connectivity}
      onNavigate={onNavigate}
      empty={
        kind === "FOLLOWING" ? (
          <EmptyState
            title={copy.emptyFollowingTitle}
            detail={copy.emptyFollowingDetail}
          >
            <Button
              variant="secondary"
              onClick={() => select("DISCOVERY", true)}
            >
              {copy.emptyFollowingAction}
            </Button>
          </EmptyState>
        ) : (
          <EmptyState
            title={copy.emptyDiscoveryTitle}
            detail={copy.emptyDiscoveryDetail}
          />
        )
      }
    />
  );
  const refreshing = activeState.refreshing;
  const refresh = () => active.refresh();
  const wrap = (content: ReactNode) => {
    const Refreshable = motion?.Refreshable;
    return Refreshable ? (
      <Refreshable
        onRefresh={refresh}
        refreshing={refreshing}
        label={copy.refresh}
      >
        {content}
      </Refreshable>
    ) : (
      content
    );
  };
  const TabPages = motion?.TabPages;

  return (
    <section className="sf-screen" aria-labelledby={id + "-title"}>
      <h1 id={id + "-title"} className="sf-visually-hidden">
        {copy.feedLabel}
      </h1>
      <header className="sf-home-header">
        <Brand />
        <div className="sf-home-actions">
          <button
            type="button"
            className="sf-icon-button"
            aria-label={copy.create}
            onClick={() => onNavigate({ kind: "composer" })}
          >
            <Icon name="create" />
          </button>
          <button
            type="button"
            className="sf-icon-button"
            aria-label={copy.inbox}
            aria-describedby={id + "-inbox"}
            aria-disabled="true"
            data-inactive="true"
          >
            <Icon name="inbox" />
          </button>
          <span id={id + "-inbox"} className="sf-visually-hidden">
            {copy.inboxSoon}
          </span>
        </div>
      </header>
      <div className="sf-tabs-row">
        <div className="sf-tabs" role="tablist" aria-label={copy.tabsLabel}>
          {feeds.map((kind) => (
            <button
              key={kind}
              ref={(node) => {
                tabs.current[kind] = node;
              }}
              id={tabId(kind)}
              type="button"
              role="tab"
              aria-selected={feed === kind}
              aria-controls={panelId(kind)}
              tabIndex={feed === kind ? 0 : -1}
              onClick={() => select(kind)}
              onKeyDown={onTabKey}
            >
              {label(kind)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="sf-icon-button sf-refresh"
          aria-label={copy.refresh}
          aria-busy={refreshing}
          disabled={refreshing || activeState.status === "loading"}
          onClick={() => void refresh()}
        >
          <Icon name="restart" />
        </button>
      </div>
      {TabPages ? (
        <TabPages
          activeIndex={feeds.indexOf(feed)}
          onActiveIndexChange={(index) => select(feeds[index] ?? feed)}
          pages={feeds.map((kind) => ({
            id: panelId(kind),
            labelledBy: tabId(kind),
            content:
              kind === feed ? wrap(pageContent(kind)) : pageContent(kind),
          }))}
        />
      ) : (
        feeds.map((kind) => (
          <div
            key={kind}
            id={panelId(kind)}
            className="sf-panel"
            role="tabpanel"
            aria-labelledby={tabId(kind)}
            hidden={kind !== feed}
          >
            {kind === feed ? wrap(pageContent(kind)) : pageContent(kind)}
          </div>
        ))
      )}
    </section>
  );
}

function otherFeed(feed: HomeFeed): HomeFeed {
  return feed === "FOLLOWING" ? "DISCOVERY" : "FOLLOWING";
}

export function EmptyState({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div className="sf-state" data-state="empty">
      <span className="sf-state-icon" aria-hidden="true">
        <Icon name="cube" />
      </span>
      <h2>{title}</h2>
      <p>{detail}</p>
      {children}
    </div>
  );
}
