import { useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { Icon } from "@repo/ui/icon";

export type RestoreFocus = (heading: HTMLElement, allowCard?: boolean) => void;

export function CatalogState({
  title,
  detail,
  action,
  restore,
  icon = "info",
  primary = false,
  announce = false,
}: {
  title: string;
  detail: string;
  action?: ReactNode;
  restore?: RestoreFocus;
  icon?: "info" | "offline" | "lock" | "error";
  primary?: boolean;
  announce?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const Heading = primary ? "h1" : "h2";
  useLayoutEffect(() => {
    if (heading.current) restore?.(heading.current);
  }, [restore, title]);
  return (
    <section className="learn-state learn-catalog-state">
      <Icon name={icon} />
      <Heading tabIndex={-1} ref={heading}>
        {title}
      </Heading>
      <p role={announce ? "alert" : undefined}>{detail}</p>
      {action}
    </section>
  );
}

/** A foreground check keeps layout without exposing content or controls. */
export function useRevalidationLocation(
  region: RefObject<HTMLElement | null>,
  pending: boolean,
  confirmed: boolean,
) {
  const place = useRef<{
    focus: HTMLElement | null;
    x: number;
    y: number;
  } | null>(null);
  useLayoutEffect(() => {
    const node = region.current;
    if (!node) return;
    const active = document.activeElement;
    if (pending) {
      place.current ??= {
        focus:
          active instanceof HTMLElement && node.contains(active)
            ? active
            : null,
        x: window.scrollX,
        y: window.scrollY,
      };
      node.inert = true;
      node.style.visibility = "hidden";
      return;
    }
    const saved = place.current;
    if (!saved) return;
    place.current = null;
    node.inert = false;
    node.style.removeProperty("visibility");
    if (!confirmed || (active !== document.body && active !== saved.focus))
      return;
    if (saved.focus?.isConnected) saved.focus.focus({ preventScroll: true });
    window.scrollTo(saved.x, saved.y);
  }, [region, pending, confirmed]);
}

export function CatalogLoading({ children }: { children: ReactNode }) {
  return (
    <p className="learn-loading" role="status">
      {children}
    </p>
  );
}
