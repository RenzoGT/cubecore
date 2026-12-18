"use client";

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

type Feed = "following" | "forYou";
const feeds = ["following", "forYou"] as const;

export function FeedTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: Record<Feed, { label: string; content: ReactNode }>;
}) {
  const id = useId();
  const [active, setActive] = useState<Feed>("following");
  const refs = useRef<Partial<Record<Feed, HTMLButtonElement | null>>>({});

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    let next: Feed;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        next = active === "following" ? "forYou" : "following";
        break;
      case "Home":
        next = "following";
        break;
      case "End":
        next = "forYou";
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    refs.current[next]?.focus();
  }

  return (
    <>
      <div className="cc-feed-tabs" role="tablist" aria-label={label}>
        {feeds.map((feed) => (
          <button
            key={feed}
            ref={(node) => {
              refs.current[feed] = node;
            }}
            id={`${id}-${feed}`}
            type="button"
            role="tab"
            aria-selected={active === feed}
            aria-controls={`${id}-panel-${feed}`}
            tabIndex={active === feed ? 0 : -1}
            onClick={() => setActive(feed)}
            onKeyDown={handleKey}
          >
            {tabs[feed].label}
          </button>
        ))}
      </div>
      {feeds.map((feed) => (
        <div
          key={feed}
          className="cc-feed-panel"
          id={`${id}-panel-${feed}`}
          role="tabpanel"
          aria-labelledby={`${id}-${feed}`}
          hidden={active !== feed}
          tabIndex={0}
        >
          {active === feed && tabs[feed].content}
        </div>
      ))}
    </>
  );
}
