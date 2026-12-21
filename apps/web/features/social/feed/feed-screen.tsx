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
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { Brand } from "../../../components/brand";
import { feedCopy } from "./copy.ts";
import { browserConnectivity, ListView } from "./list-view.tsx";
import type { CardEnvironment } from "./list-view.tsx";
import { SharedRefreshable } from "./motion.tsx";
import type { FeedMotion } from "./motion.tsx";
import type { FeedList } from "./feed-list.ts";
import type { RenderActions, RenderFollow } from "./post-card.tsx";
import {
  applyChange,
  useChanges,
  useFeedResources,
  useResume,
} from "./resources.ts";
import { findScroller } from "./scroll.ts";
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
  const panels = useRef<Partial<Record<HomeFeed, HTMLDivElement | null>>>({});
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
      const root = findScroller(panels.current[feed] ?? null);
      if (root) scroll.current[feed] = root.scrollTop;
      setFeed(next);
      onFeedChange?.(next);
      if (focus) tabs.current[next]?.focus();
    },
    [feed, onFeedChange],
  );

  // Restore the selected list's own scroll position.
  useLayoutEffect(() => {
    const root = findScroller(panels.current[feed] ?? null);
    if (root) root.scrollTop = scroll.current[feed] ?? 0;
  }, [feed]);

  // A pull belongs to the list that was active when it started. When another
  // tab is selected first, a pointer still captured inside the old panel
  // loses that capture now, so its gesture is cancelled before the release
  // arrives and never commits in a hidden list. A released refresh is not
  // captured any more and finishes in its own list.
  const pointers = useRef(new Set<number>());
  useLayoutEffect(() => {
    for (const kind of feeds) {
      const node = kind === feed ? null : panels.current[kind];
      if (!node || pointers.current.size === 0) continue;
      for (const element of [node, ...node.querySelectorAll("*")])
        for (const pointerId of pointers.current)
          if (element.hasPointerCapture(pointerId))
            element.releasePointerCapture(pointerId);
    }
  }, [feed]);
  const trackPointer = (event: PointerEvent<HTMLElement>) => {
    if (event.type === "pointerdown") pointers.current.add(event.pointerId);
    else pointers.current.delete(event.pointerId);
  };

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
    return (
      <section className="sf-screen sf-home" aria-label={copy.feedLabel} />
    );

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
  // Each list owns one pull-to-refresh container, which is also its only
  // scroll container. Both stay mounted so tab switches keep their state.
  const Refreshable = motion?.Refreshable ?? SharedRefreshable;
  const page = (kind: HomeFeed) => (
    <RefreshablePage
      list={lists[kind]}
      active={kind === feed}
      Refreshable={Refreshable}
      label={copy.refresh}
      refreshingLabel={copy.refreshing}
    >
      {pageContent(kind)}
    </RefreshablePage>
  );
  const TabPages = motion?.TabPages;

  return (
    <section
      className="sf-screen sf-home"
      aria-labelledby={id + "-title"}
      onPointerDownCapture={trackPointer}
      onPointerUpCapture={trackPointer}
      onPointerCancelCapture={trackPointer}
    >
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
      </div>
      {TabPages ? (
        <TabPages
          activeIndex={feeds.indexOf(feed)}
          onActiveIndexChange={(index) => select(feeds[index] ?? feed)}
          pages={feeds.map((kind) => ({
            id: panelId(kind),
            labelledBy: tabId(kind),
            content: (
              <div
                className="sf-page-host"
                ref={(node) => {
                  panels.current[kind] = node;
                }}
              >
                {page(kind)}
              </div>
            ),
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
            ref={(node) => {
              panels.current[kind] = node;
            }}
          >
            {page(kind)}
          </div>
        ))
      )}
    </section>
  );
}

function RefreshablePage({
  list,
  active,
  Refreshable,
  label,
  refreshingLabel,
  children,
}: {
  list: FeedList;
  active: boolean;
  Refreshable: NonNullable<FeedMotion["Refreshable"]>;
  label: string;
  refreshingLabel: string;
  children: ReactNode;
}) {
  const state = useSyncExternalStore(
    list.subscribe,
    list.getState,
    list.getState,
  );
  // Only the selected list commits a pull. A gesture that outlived its tab
  // (see FeedScreen) resolves without a request or a success announcement.
  const owner = useRef(active);
  useLayoutEffect(() => {
    owner.current = active;
  }, [active]);
  const onRefresh = useCallback(
    () => (owner.current ? list.refresh() : Promise.resolve()),
    [list],
  );
  return (
    <Refreshable
      onRefresh={onRefresh}
      refreshing={state.refreshing}
      label={label}
      refreshingLabel={refreshingLabel}
    >
      <div className="sf-page">{children}</div>
    </Refreshable>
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
