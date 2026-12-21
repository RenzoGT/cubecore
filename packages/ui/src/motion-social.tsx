"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { MotionCube, useCubeDirector } from "./cube";
import { Icon } from "./icon";
import { progressPair } from "./motion/cube-model.ts";
import { springCurve } from "./motion/easing.ts";
import { cube as C, gesture, spring, stagger } from "./motion/tokens.ts";
import { useReducedMotion } from "./motion-hooks";

const bouncy = springCurve(spring.bouncy);

function pop(element: Element | null | undefined, peak = 1.25) {
  return element?.animate?.(
    [{ scale: 1 }, { scale: peak, offset: 0.35 }, { scale: 1 }],
    { duration: bouncy.duration * 0.6, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  );
}

/** pt-BR and English compact counts: 999 → 1.000, 12.400 → 12,4 mil. */
export function formatCount(value: number, locale: "pt-BR" | "en") {
  if (locale === "pt-BR" && value >= 10_000) {
    const thousands = value / 1000;
    if (thousands < 1000)
      return (
        new Intl.NumberFormat("pt-BR", { maximumFractionDigits: thousands < 100 ? 1 : 0 }).format(
          Math.floor(thousands * 10) / 10,
        ) + " mil"
      );
  }
  if (locale === "en" && value >= 10_000)
    return new Intl.NumberFormat("en", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  return new Intl.NumberFormat(locale).format(value);
}

/**
 * Social counters: only the changed digits roll, upward for increases. Width
 * follows the number. Announces the final value once, never per digit. Never
 * use for times, averages or results: those are data, not decoration.
 */
export function AnimatedCount({
  value,
  locale,
  label,
}: {
  value: number;
  locale: "pt-BR" | "en";
  label?: string;
}) {
  const reduced = useReducedMotion();
  const previous = useRef(value);
  const text = formatCount(value, locale);
  const before = formatCount(previous.current, locale);
  const direction = value >= previous.current ? "up" : "down";
  useEffect(() => {
    previous.current = value;
  }, [value]);
  // Align from the right so units roll against units.
  const offset = text.length - before.length;
  return (
    <span className="cc-count" aria-label={label ? `${text} ${label}` : text}>
      {[...text].map((char, index) => {
        const old = before[index - offset];
        const changed = !reduced && old !== char && value !== previous.current;
        return (
          <span
            key={`${index}-${text.length}`}
            className="cc-count-digit"
            aria-hidden="true"
          >
            <span
              key={changed ? char + value : char}
              data-roll={changed ? direction : undefined}
            >
              {char}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Double tap on media likes it: a large heart is born at the tap point, grows
 * with `bouncy`, holds 280 ms, rises 30 px and fades in 240 ms. A second
 * double tap never unlikes. The like button stays the keyboard path.
 */
export function DoubleTapLike({
  liked,
  onLike,
  children,
}: {
  liked: boolean;
  onLike: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const last = useRef<{ t: number; x: number; y: number } | null>(null);
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([]);
  return (
    <div
      className="cc-double-tap"
      onPointerUp={(event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const box = event.currentTarget.getBoundingClientRect();
        const point = { t: event.timeStamp, x: event.clientX - box.left, y: event.clientY - box.top };
        const previous = last.current;
        if (
          previous &&
          point.t - previous.t <= gesture.doubleTapWindow &&
          Math.hypot(point.x - previous.x, point.y - previous.y) < 30
        ) {
          last.current = null;
          if (!liked) onLike();
          if (!reduced) setHearts((list) => [...list, { id: point.t, x: point.x, y: point.y }]);
        } else last.current = point;
      }}
    >
      {children}
      {hearts.map((heart) => (
        <span
          key={heart.id}
          className="cc-heart-burst"
          aria-hidden="true"
          style={{ left: heart.x, top: heart.y }}
          onAnimationEnd={() => setHearts((list) => list.filter(({ id }) => id !== heart.id))}
        >
          <Icon name="heart" />
        </span>
      ))}
    </div>
  );
}

export type Reaction = { id: string; label: string; symbol: string };

/**
 * Like button with reactions. Tap likes (pop 1 → 1.25 → 1); hold 350 ms opens
 * the tray from the button with a 30 ms stagger; drag enlarges the item under
 * the finger (1.35, `snappy`) and shows its name; release on an item lands it,
 * outside cancels. Keyboard: Enter or Space likes, ArrowUp opens the tray,
 * arrows move, Enter picks, Escape closes and returns focus.
 */
export function ReactionButton({
  reaction,
  reactions,
  onReact,
  label,
  trayLabel,
  count,
}: {
  reaction: string | null;
  reactions: Reaction[];
  onReact: (reaction: string | null) => void;
  label: string;
  trayLabel: string;
  count?: ReactNode;
}) {
  const reduced = useReducedMotion();
  const button = useRef<HTMLButtonElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opened = useRef(false);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const chosen = reactions.find(({ id }) => id === reaction);

  const close = useCallback((focus = false) => {
    setOpen(false);
    setHover(null);
    if (focus) button.current?.focus();
  }, []);
  function choose(id: string | null) {
    onReact(id);
    close(true);
    if (id && !reduced) requestAnimationFrame(() => pop(icon.current));
  }
  function itemAt(x: number, y: number) {
    const index = items.current.findIndex((item) => {
      const box = item?.getBoundingClientRect();
      return box && x >= box.left && x <= box.right && y >= box.top - 24 && y <= box.bottom + 24;
    });
    return index < 0 ? null : index;
  }

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target as Element).closest(".cc-reactions")) close();
    };
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [open, close]);

  function trayKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = items.current.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next = (index + (event.key === "ArrowRight" ? 1 : -1) + reactions.length) % reactions.length;
      items.current[next]?.focus();
      setHover(next);
    }
  }

  return (
    <div className="cc-reactions" data-open={open || undefined}>
      <button
        type="button"
        ref={button}
        className="cc-reaction-button"
        aria-pressed={!!reaction}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={chosen ? `${label}: ${chosen.label}` : label}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          opened.current = false;
          event.currentTarget.setPointerCapture(event.pointerId);
          hold.current = setTimeout(() => {
            opened.current = true;
            setOpen(true);
          }, gesture.reactionHold);
        }}
        onPointerMove={(event) => {
          if (opened.current) setHover(itemAt(event.clientX, event.clientY));
        }}
        onPointerUp={(event) => {
          if (hold.current) clearTimeout(hold.current);
          if (!opened.current) return;
          const index = itemAt(event.clientX, event.clientY);
          if (index === null) close();
          else choose(reactions[index]!.id);
        }}
        onPointerCancel={() => {
          if (hold.current) clearTimeout(hold.current);
          close();
        }}
        onClick={(event) => {
          // A completed hold already decided; a tap toggles the like.
          if (opened.current) {
            event.preventDefault();
            return;
          }
          const next = reaction ? null : (reactions[0]?.id ?? null);
          onReact(next);
          if (next && !reduced) pop(icon.current);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => items.current[0]?.focus());
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            close(true);
          }
        }}
      >
        <span className="cc-reaction-icon" ref={icon} aria-hidden="true">
          {chosen && chosen.id !== reactions[0]?.id ? chosen.symbol : <Icon name="heart" />}
        </span>
        {count}
      </button>
      {open && (
        <div className="cc-reaction-tray" role="toolbar" aria-label={trayLabel} onKeyDown={trayKey}>
          {reactions.map((item, index) => (
            <button
              key={item.id}
              type="button"
              ref={(node) => {
                items.current[index] = node;
              }}
              className="cc-reaction-item"
              aria-label={item.label}
              data-hover={hover === index || undefined}
              style={{ animationDelay: reduced ? "0ms" : `${Math.min(index, stagger.max) * stagger.list}ms` }}
              onClick={() => choose(item.id)}
            >
              <span aria-hidden="true">{item.symbol}</span>
              {hover === index && <span className="cc-reaction-name">{item.label}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Toast with an optional action. Stays at least 5 s, longer while hovered or focused. */
export function Toast({
  message,
  action,
  onDone,
}: {
  message: string;
  action?: { label: string; href: string };
  onDone: () => void;
}) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(onDone, 5000);
    return () => clearTimeout(timer);
  }, [held, onDone]);
  return (
    <div
      className="cc-toast"
      role="status"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span>{message}</span>
      {action && <a href={action.href}>{action.label}</a>}
    </div>
  );
}

/**
 * Bookmark: the icon fills bottom to top in 180 ms and hops with `bouncy`.
 * Saving shows a private toast; removing never does.
 */
export function BookmarkButton({
  saved,
  onChange,
  label,
  savedMessage,
  action,
}: {
  saved: boolean;
  onChange: (saved: boolean) => void;
  label: string;
  savedMessage: string;
  action?: { label: string; href: string };
}) {
  const reduced = useReducedMotion();
  const icon = useRef<HTMLSpanElement>(null);
  const [toast, setToast] = useState(0);
  const hide = useCallback(() => setToast(0), []);
  return (
    <>
      <button
        type="button"
        className="cc-bookmark"
        aria-pressed={saved}
        aria-label={label}
        data-saved={saved || undefined}
        onClick={() => {
          onChange(!saved);
          if (!saved) {
            setToast(Date.now());
            if (!reduced)
              icon.current?.animate?.([{ translate: "0 0" }, { translate: "0 -4px" }, { translate: "0 0" }], {
                duration: bouncy.duration * 0.5,
                easing: bouncy.easing,
                delay: 120,
              });
          } else setToast(0);
        }}
      >
        <span className="cc-bookmark-icon" ref={icon} aria-hidden="true">
          <Icon name="bookmark" />
          <span className="cc-bookmark-fill">
            <Icon name="bookmark" />
          </span>
        </span>
      </button>
      {toast > 0 && <Toast key={toast} message={savedMessage} action={action} onDone={hide} />}
    </>
  );
}

/**
 * A post confirmed by the server enters at the top: space opens with
 * `gentle`, the post arrives tinted and fades to the surface over 1.2 s.
 * Mount it only after confirmation; it never stands in for publish success.
 */
export function NewPostEnter({ children }: { children: ReactNode }) {
  return (
    <div className="cc-new-post">
      <div className="cc-new-post-inner">{children}</div>
    </div>
  );
}

export type UploadPhase =
  | { status: "uploading"; percent: number }
  | { status: "processing" | "ready" }
  | { status: "failed"; percent: number };

/**
 * Upload and processing: an 8-move scramble is undone one move per 12.5% of
 * real bytes; processing runs the signature loop; ready lands solved, hops and
 * shows the check; failure jams a layer. The bar and percentage remain, and
 * are all that moves under reduced motion: ready shows the check and label
 * without the hop, and a hop in flight stops when the preference turns on.
 */
export function UploadCube({
  phase,
  label,
  size = 96,
}: {
  phase: UploadPhase;
  label: string;
  size?: number;
}) {
  const director = useCubeDirector();
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const settled = useRef<Animation | undefined>(undefined);
  const still = useRef(reduced);
  still.current = reduced;
  const played = useRef(0);
  const solution = useRef<string[]>([]);
  const status = phase.status;
  const percent = "percent" in phase ? phase.percent : status === "ready" ? 100 : undefined;

  useEffect(() => {
    const pair = progressPair(8, 12);
    director.reset();
    director.jump(pair.scramble);
    solution.current = pair.solution;
    played.current = 0;
  }, [director]);

  useEffect(() => {
    if (status !== "uploading") return;
    const earned = Math.floor((Math.max(0, Math.min(100, percent ?? 0)) / 100) * 8);
    if (earned > played.current) {
      void director.run(solution.current.slice(played.current, earned));
      played.current = earned;
    }
  }, [status, percent, director]);

  useEffect(() => {
    let cancelled = false;
    if (status === "processing") {
      void (async () => {
        if (played.current < 8) {
          await director.run(solution.current.slice(played.current), 0.5);
          played.current = 8;
        }
        if (!cancelled) director.play();
      })();
    } else if (status === "ready") {
      void (async () => {
        if (played.current < 8) {
          void director.run(solution.current.slice(played.current));
          played.current = 8;
        }
        await director.finish(C.exitBudget);
        // Reduced motion keeps the check and label but never the hop.
        if (!cancelled && !still.current)
          settled.current = box.current?.animate?.(
            [{ scale: 1 }, { scale: 1.08, offset: 0.14 }, { scale: 1 }],
            { duration: 110 + bouncy.duration, easing: "ease-out" },
          );
      })();
    } else if (status === "failed") {
      void director.jam("R");
    }
    return () => {
      cancelled = true;
      settled.current?.cancel();
    };
  }, [status, director]);

  // Turning reduced motion on stops a hop already running.
  useEffect(() => {
    if (reduced) settled.current?.cancel();
  }, [reduced]);

  return (
    <div className="cc-upload-cube" data-status={status} role={status === "failed" ? "alert" : "status"}>
      <div ref={box} className="cc-upload-cube-mark">
        <MotionCube director={director} size={size} />
        {status === "ready" && (
          <span className="cc-upload-check cc-pop" aria-hidden="true">
            <Icon name="check" />
          </span>
        )}
      </div>
      <span>{label}</span>
      {percent !== undefined && status !== "ready" && (
        <progress max={100} value={percent} aria-hidden="true" />
      )}
    </div>
  );
}

/**
 * Same-document shared-element transition (View Transitions API) for the
 * time card travelling into the composer, avatars and similar moments. Falls
 * back to an immediate update. Timer navigation must call `update` directly:
 * the Timer always opens in 0 ms.
 */
export function sharedTransition(update: () => void, { instant = false } = {}) {
  const start = (
    document as Document & {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> };
    }
  ).startViewTransition;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (instant || reduced || !start) {
    update();
    return Promise.resolve();
  }
  return start.call(document, update).finished.catch(() => {});
}
