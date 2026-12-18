import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

const mobile = ["home", "explore", "timer", "learn", "profile"] as const;
const utility = ["inbox", "notifications"] as const;
const desktop = [
  "home",
  "explore",
  "timer",
  "performance",
  "learn",
  "competitions",
  "rankings",
  "notifications",
  "inbox",
  "profile",
  "create",
] as const satisfies readonly IconName[];
type Destination = (typeof desktop)[number];

export function AppShell({
  brand,
  navigationLabel,
  destinations,
  active,
  children,
  skipLabel,
}: {
  brand: ReactNode;
  navigationLabel: string;
  destinations: Record<Destination, { label: string; href: string }>;
  active: Destination;
  children: ReactNode;
  skipLabel: string;
}) {
  function renderLinks(items: readonly Destination[], iconOnly = false) {
    return items.map((item) => (
      <a
        key={item}
        href={destinations[item].href}
        aria-current={item === active ? "page" : undefined}
        aria-label={iconOnly ? destinations[item].label : undefined}
      >
        <Icon name={item} />
        {!iconOnly && <span>{destinations[item].label}</span>}
      </a>
    ));
  }

  return (
    <div className="cc-shell">
      <a className="cc-skip" href="#app-content">
        {skipLabel}
      </a>
      <header className="cc-mobile-header">
        {brand}
        <nav aria-label={navigationLabel}>{renderLinks(utility, true)}</nav>
      </header>
      <aside className="cc-sidebar">
        {brand}
        <nav aria-label={navigationLabel}>{renderLinks(desktop)}</nav>
      </aside>
      <main className="cc-shell-content" id="app-content" tabIndex={-1}>
        {children}
      </main>
      <nav className="cc-bottom-nav" aria-label={navigationLabel}>
        {renderLinks(mobile)}
      </nav>
    </div>
  );
}
