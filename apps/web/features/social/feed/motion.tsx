"use client";

import { Icon } from "@repo/ui/icon";
import { PullToRefresh } from "@repo/ui/motion-gestures";
import type { ComponentType, ReactNode } from "react";
import "@repo/ui/motion-social.css";

/**
 * Motion integration seam. Pull to refresh defaults to the shared WEB-MOTION
 * PullToRefresh (WEB4-A-R1); the other slots ship static, accessible
 * fallbacks until INT maps the approved components. No animation system lives
 * in this module.
 */
export type FeedMotion = {
  /** Centered page loading (founder decision 5: orbiting cube after 400 ms). */
  PageLoading?: ComponentType<{ label: string }>;
  /** Pagination: only a 32 px cube right below the last post (decision 7). */
  PaginationLoading?: ComponentType<{ label: string }>;
  /**
   * Pull to refresh around one list. It owns the list's scroll container, the
   * gesture, the cube and the "refreshing" status, and must offer a keyboard
   * and screen reader action. `onRefresh` resolves when the list settles,
   * whether it succeeded or failed. Default: the shared PullToRefresh.
   */
  Refreshable?: ComponentType<{
    onRefresh: () => Promise<void>;
    refreshing: boolean;
    label: string;
    refreshingLabel: string;
    children: ReactNode;
  }>;
  /**
   * Following / For you pages (decision 8: the page slides as if dragged and
   * follows a horizontal drag). Receives both pages in tab order; the
   * inactive page must stay hidden from assistive technology.
   */
  TabPages?: ComponentType<{
    activeIndex: number;
    onActiveIndexChange: (index: number) => void;
    pages: { id: string; labelledBy: string; content: ReactNode }[];
  }>;
  /** Full-screen video that grows from the card. Default uses the Fullscreen API. */
  FullscreenVideo?: ComponentType<{
    open: boolean;
    onClose: () => void;
    label: string;
    children: ReactNode;
  }>;
  /** Media gestures such as double tap to like. Never toggles playback. */
  MediaGestures?: ComponentType<{
    onDoubleTap: () => void;
    children: ReactNode;
  }>;
};

export function StaticPageLoading({ label }: { label: string }) {
  return (
    <div className="sf-page-loading" role="status">
      <span className="sf-static-cube" aria-hidden="true">
        <Icon name="cube" />
      </span>
      <span>{label}</span>
    </div>
  );
}

export function StaticPaginationLoading({ label }: { label: string }) {
  return (
    <div className="sf-pagination-loading" role="status">
      <span className="sf-static-cube" data-size="small" aria-hidden="true">
        <Icon name="cube" />
      </span>
      <span className="sf-visually-hidden">{label}</span>
    </div>
  );
}

/** Default Refreshable: the shared WEB-MOTION PullToRefresh. */
export function SharedRefreshable({
  onRefresh,
  label,
  refreshingLabel,
  children,
}: {
  onRefresh: () => Promise<void>;
  refreshing: boolean;
  label: string;
  refreshingLabel: string;
  children: ReactNode;
}) {
  return (
    <PullToRefresh
      onRefresh={onRefresh}
      label={label}
      refreshingLabel={refreshingLabel}
    >
      {children}
    </PullToRefresh>
  );
}
