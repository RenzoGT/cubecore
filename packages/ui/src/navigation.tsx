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
export type Destination = (typeof desktop)[number];

export function AppShell({
  brand,
  navigationLabel,
  destinations,
  active,
  children,
  skipLabel,
  toolbar,
  onNavigate,
}: {
  brand: ReactNode;
  navigationLabel: string;
  destinations: Partial<Record<Destination, { label: string; href: string }>>;
  active: Destination;
  children: ReactNode;
  skipLabel: string;
  toolbar?: ReactNode;
  onNavigate?: (href: string) => void;
}) {
  function renderLinks(items: readonly Destination[], iconOnly = false) {
    return items.map((item) => {
      const destination = destinations[item];
      if (!destination) return null;

      return (
        <a
          key={item}
          href={destination.href}
          onClick={(event) => {
            if (
              !onNavigate ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            onNavigate(destination.href);
          }}
          aria-current={item === active ? "page" : undefined}
          aria-label={iconOnly ? destination.label : undefined}
        >
          <Icon name={item} />
          {!iconOnly && <span>{destination.label}</span>}
        </a>
      );
    });
  }

  return (
    <div className="cc-shell" data-toolbar={toolbar ? "" : undefined}>
      <a className="cc-skip" href="#app-content">
        {skipLabel}
      </a>
      {!toolbar && (
        <header className="cc-mobile-header">
          {brand}
          <nav aria-label={navigationLabel}>{renderLinks(utility, true)}</nav>
        </header>
      )}
      <aside className="cc-sidebar">
        {brand}
        <nav aria-label={navigationLabel}>{renderLinks(desktop)}</nav>
      </aside>
      <main className="cc-shell-content" id="app-content" tabIndex={-1}>
        {toolbar}
        {children}
      </main>
      <nav className="cc-bottom-nav" aria-label={navigationLabel}>
        {renderLinks(mobile)}
      </nav>
    </div>
  );
}
