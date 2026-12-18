import type { ReactNode } from "react";

export function Badge({
  kind,
  children,
}: {
  kind: "solve" | "timer" | "manual" | "wca";
  children: ReactNode;
}) {
  return (
    <span className="cc-badge" data-kind={kind}>
      {children}
    </span>
  );
}
