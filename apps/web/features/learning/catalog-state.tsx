import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Icon } from "@repo/ui/icon";

export type RestoreFocus = (heading: HTMLElement, allowCard?: boolean) => void;

export function CatalogState({
  title,
  detail,
  action,
  restore,
  icon = "info",
}: {
  title: string;
  detail: string;
  action?: ReactNode;
  restore?: RestoreFocus;
  icon?: "info" | "offline" | "lock" | "error";
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (heading.current) restore?.(heading.current);
  }, [restore, title]);
  return (
    <section className="learn-state learn-catalog-state">
      <Icon name={icon} />
      <h2 tabIndex={-1} ref={heading}>
        {title}
      </h2>
      <p>{detail}</p>
      {action}
    </section>
  );
}

export function CatalogLoading({ children }: { children: ReactNode }) {
  return (
    <p className="learn-loading" role="status">
      {children}
    </p>
  );
}
