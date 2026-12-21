"use client";

import type { ReactNode } from "react";
import { Icon } from "./icon";

export type BestCelebration = {
  /** Identifies the saved attempt, so the same record never celebrates twice. */
  id: string;
  chip: string;
  detail?: string;
  announcement: string;
};

/**
 * Personal best (founder decision: the quiet gold glow). Mount a celebration
 * only after the attempt is committed locally; clear it on the next timer
 * input. The glow ends by itself within 900 ms and never animates the time.
 */
export function PersonalBest({
  celebration,
  children,
  className,
}: {
  celebration: BestCelebration | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={["cc-best", className].filter(Boolean).join(" ")}
      data-celebrating={celebration ? "" : undefined}
    >
      {celebration && (
        <span className="cc-best-glow" key={celebration.id} aria-hidden="true" />
      )}
      {children}
      {celebration && (
        <div className="cc-best-detail" key={"chip" + celebration.id}>
          <span className="cc-best-chip cc-pop" aria-hidden="true">
            <Icon name="competitions" />
            {celebration.chip}
          </span>
          {celebration.detail && (
            <span className="cc-best-previous cc-enter" aria-hidden="true">
              {celebration.detail}
            </span>
          )}
          <span className="cc-visually-hidden" role="status">
            {celebration.announcement}
          </span>
        </div>
      )}
    </div>
  );
}
