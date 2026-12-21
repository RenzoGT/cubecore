"use client";

import { Icon } from "@repo/ui/icon";
import type { ComponentType, ReactNode } from "react";

/**
 * Motion integration seam. WEB4-A ships static, accessible fallbacks. INT maps
 * the approved WEB-MOTION components onto these slots after that work is
 * accepted. No animation system lives in this module.
 */
export type FeedMotion = {
  /** Centered page loading (founder decision 5: orbiting cube after 400 ms). */
  PageLoading?: ComponentType<{ label: string }>;
  /** Pagination: only a 32 px cube right below the last post (decision 7). */
  PaginationLoading?: ComponentType<{ label: string }>;
  /** Pull to refresh around one list. The refresh button stays available. */
  Refreshable?: ComponentType<{
    onRefresh: () => Promise<void>;
    refreshing: boolean;
    label: string;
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
