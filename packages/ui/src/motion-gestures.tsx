"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { MotionCube, useCubeDirector } from "./cube";
import { Icon } from "./icon";
import { SpringValue, springCurve } from "./motion/easing.ts";
import { runSpring } from "./motion/engine.ts";
import { cube as C, gesture, spring } from "./motion/tokens.ts";

const gentle = springCurve(spring.gentle);
const release = springCurve(spring.release);
import { useReducedMotion } from "./motion-hooks";

type Drag = {
  id: number;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  t: number;
  vx: number;
  vy: number;
  axis: "x" | "y" | null;
  /** Pull to refresh: the drag has become a pull and owns the pointer. */
  engaged?: boolean;
};

function startDrag(event: ReactPointerEvent): Drag {
  return {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
    t: event.timeStamp,
    vx: 0,
    vy: 0,
    axis: null,
  };
}
/** Track velocity in px per ms and lock the axis after 8 px. */
function moveDrag(drag: Drag, event: PointerEvent | ReactPointerEvent) {
  const dt = Math.max(1, event.timeStamp - drag.t);
  drag.vx = (event.clientX - drag.lastX) / dt;
  drag.vy = (event.clientY - drag.lastY) / dt;
  drag.lastX = event.clientX;
  drag.lastY = event.clientY;
  drag.t = event.timeStamp;
  if (!drag.axis) {
    const dx = Math.abs(event.clientX - drag.x);
    const dy = Math.abs(event.clientY - drag.y);
    if (Math.max(dx, dy) >= gesture.directionLock) drag.axis = dx > dy ? "x" : "y";
  }
  return { dx: event.clientX - drag.x, dy: event.clientY - drag.y };
}

/** Effective pull for a vertical displacement: never above rest, at most 140 px. */
function pullFor(dy: number) {
  return Math.min(140, Math.max(0, dy * gesture.pullResistance));
}

/**
 * Pull to refresh: the cube turns its top layer in proportion to the pull.
 * Past 72 px (0.5 resistance) the turn completes and release runs the loop
 * until the refresh settles. Under the limit it springs back. The visible
 * refresh button is the keyboard and assistive alternative.
 */
export function PullToRefresh({
  onRefresh,
  label,
  refreshingLabel,
  children,
}: {
  onRefresh: () => Promise<unknown>;
  label: string;
  refreshingLabel: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const director = useCubeDirector();
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const offset = useRef(new SpringValue(0, spring.release));
  const motion = useRef<AbortController | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pulling, setPulling] = useState(false);

  // One shared distance on the root drives the band, the cube and the list.
  // A spring may overshoot below zero on the way back: the visible pull stays
  // at rest instead of lifting the list above its top.
  const place = useCallback((value: number) => {
    const node = root.current;
    if (!node) return;
    const pull = Math.max(0, value);
    node.style.setProperty("--cc-pull", pull + "px");
    node.style.setProperty("--cc-pull-n", String(pull));
  }, []);
  const springTo = useCallback(
    (target: number, velocity = 0) => {
      motion.current?.abort();
      const controller = new AbortController();
      motion.current = controller;
      offset.current.to(target, spring.release, velocity);
      return runSpring(offset.current, place, controller.signal);
    },
    [place],
  );

  const refresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    director.release(director.posing !== null);
    director.play();
    void springTo(gesture.pullThreshold);
    try {
      await onRefresh();
    } finally {
      await director.finish(C.exitBudget);
      setRefreshing(false);
      await springTo(0);
    }
  }, [director, onRefresh, refreshing, springTo]);

  // Ends the owning pointer's pull without committing: pointer cancellation
  // and a real loss of capture before release. Other pointers are ignored.
  const cancel = (event: ReactPointerEvent) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    if (!current.engaged) return;
    setPulling(false);
    director.release(false);
    void springTo(0);
  };

  return (
    <div className="cc-ptr" ref={root} data-pulling={pulling || undefined}>
      <div className="cc-ptr-band" aria-hidden={!refreshing}>
        <div className="cc-ptr-cube">
          <MotionCube director={director} size={40} />
        </div>
        {refreshing && (
          <span className="cc-visually-hidden" role="status">
            {refreshingLabel}
          </span>
        )}
      </div>
      <button
        type="button"
        className="cc-ptr-action"
        onClick={() => void refresh()}
        disabled={refreshing}
      >
        <Icon name="restart" />
        {label}
      </button>
      <div
        className="cc-ptr-scroller"
        ref={scroller}
        data-top=""
        onPointerDown={(event) => {
          // One owner: a second finger never takes over or restarts a pull.
          if (drag.current && (drag.current.engaged || !event.isPrimary)) return;
          if (refreshing || event.button !== 0 || (scroller.current?.scrollTop ?? 0) > 0)
            return;
          motion.current?.abort();
          drag.current = startDrag(event);
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (!current || current.id !== event.pointerId) return;
          const { dy } = moveDrag(current, event);
          if (!current.engaged) {
            if (current.axis !== "y" || dy <= 0) {
              if (current.axis === "x") drag.current = null;
              return;
            }
            current.engaged = true;
            setPulling(true);
            document.getSelection()?.removeAllRanges();
            try {
              scroller.current?.setPointerCapture(event.pointerId);
            } catch {
              // The pointer is already gone; its cancel or up ends the pull.
            }
          }
          // Once engaged the pull follows the finger both ways, down to zero.
          const pull = pullFor(dy);
          offset.current.jump(pull);
          place(pull);
          if (!reduced) director.pose("U", pull / gesture.pullThreshold);
        }}
        onPointerUp={(event) => {
          const current = drag.current;
          if (!current || current.id !== event.pointerId) return;
          drag.current = null;
          if (!current.engaged) return;
          setPulling(false);
          // Commit on where the owning pointer is now, not on an earlier peak.
          const pull = pullFor(event.clientY - current.y);
          offset.current.jump(pull);
          place(pull);
          if (pull >= gesture.pullThreshold) void refresh();
          else {
            director.release(false);
            void springTo(0, current.vy * 1000 * gesture.pullResistance);
          }
        }}
        onScroll={(event) => {
          event.currentTarget.toggleAttribute("data-top", event.currentTarget.scrollTop <= 0);
        }}
        onDragStart={(event) => {
          // A mouse pull over selected text would start a native drag.
          if (drag.current) event.preventDefault();
        }}
        // The browser took the gesture (scroll or system), or capture was
        // lost before release: nothing commits. After a valid pointerup the
        // drag is already gone, so the ordinary capture release is ignored.
        onPointerCancel={cancel}
        onLostPointerCapture={(event) => {
          // Only the scroller's own capture counts. Touch starts with an
          // implicit capture on the touched child, which it loses (and
          // bubbles here) when the pull moves capture to the scroller.
          if (event.target === event.currentTarget) cancel(event);
        }}
      >
        {children}
      </div>
    </div>
  );
}

type Page = { id: string; label: string; content: ReactNode };

/**
 * Whole pages side by side: Following / For you, or bottom navigation
 * destinations in bar order. Taps slide with `gentle`; a horizontal drag
 * follows 1:1 and commits past 35% or 500 px/s with the finger's velocity.
 * Each page keeps its own scroll. Instant destinations (the Timer) and
 * reduced motion skip the slide.
 */
export function SlidingPages({
  pages,
  active,
  onChange,
  label,
  draggable = true,
  instant = [],
  variant = "tabs",
}: {
  pages: Page[];
  active: string;
  onChange: (id: string) => void;
  label: string;
  draggable?: boolean;
  instant?: string[];
  variant?: "tabs" | "destinations";
}) {
  const id = useId();
  const reduced = useReducedMotion();
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const position = useRef(new SpringValue(0, spring.gentle));
  const motion = useRef<AbortController | null>(null);
  const drag = useRef<Drag | null>(null);
  const index = Math.max(
    0,
    pages.findIndex((page) => page.id === active),
  );
  const [fading, setFading] = useState(false);

  const place = useCallback(
    (value: number) => {
      track.current?.style.setProperty("--cc-page", String(value));
      indicator.current?.style.setProperty("--cc-page", String(value));
    },
    [],
  );

  const previous = useRef(index);
  useEffect(() => {
    const from = previous.current;
    previous.current = index;
    if (drag.current) return;
    motion.current?.abort();
    const skip = reduced || instant.includes(pages[index]?.id ?? "");
    if (skip || from === index) {
      position.current.jump(index);
      place(index);
      if (reduced && from !== index) setFading(true);
      return;
    }
    const controller = new AbortController();
    motion.current = controller;
    if (position.current.target !== index) position.current.to(index, spring.gentle);
    void runSpring(position.current, place, controller.signal);
  }, [index, pages, instant, reduced, place]);

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = pages.length - 1;
    const next =
      event.key === "ArrowRight"
        ? Math.min(last, index + 1)
        : event.key === "ArrowLeft"
          ? Math.max(0, index - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const page = pages[next]!;
    onChange(page.id);
    tabs.current[page.id]?.focus();
  }

  return (
    <div className="cc-pages" data-variant={variant}>
      <div className="cc-pages-tabs" role="tablist" aria-label={label}>
        {pages.map((page) => (
          <button
            key={page.id}
            ref={(node) => {
              tabs.current[page.id] = node;
            }}
            id={`${id}-${page.id}`}
            type="button"
            role="tab"
            aria-selected={page.id === active}
            aria-controls={`${id}-panel-${page.id}`}
            tabIndex={page.id === active ? 0 : -1}
            onClick={() => onChange(page.id)}
            onKeyDown={keyDown}
          >
            {page.label}
          </button>
        ))}
        <span
          className="cc-pages-indicator"
          ref={indicator}
          aria-hidden="true"
          style={{ ["--cc-pages" as string]: pages.length }}
        />
      </div>
      <div
        className="cc-pages-viewport"
        ref={viewport}
        data-fading={fading || undefined}
        onAnimationEnd={() => setFading(false)}
        onPointerDown={(event) => {
          if (!draggable || event.button !== 0) return;
          const target = event.target as Element;
          // Scrubbers, carousels and inputs own their own drags.
          if (target.closest("input, video, [data-owns-drag]")) return;
          motion.current?.abort();
          drag.current = startDrag(event);
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          const width = viewport.current?.clientWidth ?? 1;
          if (!current || current.id !== event.pointerId) return;
          const { dx } = moveDrag(current, event);
          if (current.axis === "y") {
            drag.current = null;
            return;
          }
          if (current.axis !== "x") return;
          viewport.current?.setPointerCapture(event.pointerId);
          let value = index - dx / width;
          // Rubber band past the first and last page.
          if (value < 0) value = -Math.sqrt(-value) * 0.15;
          if (value > pages.length - 1)
            value = pages.length - 1 + Math.sqrt(value - pages.length + 1) * 0.15;
          position.current.jump(value);
          place(value);
        }}
        onPointerUp={(event) => {
          const current = drag.current;
          drag.current = null;
          if (!current || current.axis !== "x" || current.id !== event.pointerId) return;
          const width = viewport.current?.clientWidth ?? 1;
          const moved = index - position.current.value;
          const fling = Math.abs(current.vx) * 1000 >= gesture.tabCommitVelocity * 1000;
          let next = index;
          if (Math.abs(moved) >= gesture.tabCommitRatio || fling)
            next = Math.max(
              0,
              Math.min(pages.length - 1, index + (moved > 0 || (fling && current.vx > 0) ? -1 : 1)),
            );
          const controller = new AbortController();
          motion.current?.abort();
          motion.current = controller;
          position.current.to(next, spring.release, (-current.vx * 1000) / width);
          void runSpring(position.current, place, controller.signal);
          if (next !== index) {
            previous.current = next;
            onChange(pages[next]!.id);
          }
        }}
        onDragStart={(event) => {
          if (drag.current) event.preventDefault();
        }}
        onPointerCancel={() => {
          drag.current = null;
          const controller = new AbortController();
          motion.current?.abort();
          motion.current = controller;
          position.current.to(index, spring.release);
          void runSpring(position.current, place, controller.signal);
        }}
      >
        <div className="cc-pages-track" ref={track}>
          {pages.map((page) => (
            <section
              key={page.id}
              id={`${id}-panel-${page.id}`}
              className="cc-pages-page"
              role="tabpanel"
              aria-labelledby={`${id}-${page.id}`}
              aria-hidden={page.id !== active}
              inert={page.id !== active}
              tabIndex={page.id === active ? 0 : -1}
            >
              {page.content}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Height of the native video controls bar, left to the media element. */
const controlsBand = 56;

/** Makes every element outside `node` inert; returns the undo. */
function isolate(node: HTMLElement) {
  const changed: HTMLElement[] = [];
  for (let child: HTMLElement | null = node; child && child !== document.body; child = child.parentElement) {
    const parent: HTMLElement | null = child.parentElement;
    if (!parent) break;
    for (const sibling of Array.from(parent.children) as Element[]) {
      if (sibling === child || !(sibling instanceof HTMLElement) || sibling.inert) continue;
      sibling.inert = true;
      changed.push(sibling);
    }
  }
  return () => {
    for (const element of changed) element.inert = false;
  };
}

/** Keeps Tab and Shift+Tab cycling inside `node`. */
function trapTab(event: globalThis.KeyboardEvent, node: HTMLElement | null) {
  if (!node) return;
  const focusable = Array.from(
    node.querySelectorAll<HTMLElement>(
      "button:not([disabled]), [href], video[controls], input, select, textarea, [tabindex]:not([tabindex='-1'])",
    ),
  );
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !node.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !node.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Full-screen video grows from its card (rect and radius with `gentle`), the
 * scrim darkens in 200 ms and controls enter 120 ms later. Drag down 120 px or
 * fling at 0.8 px/ms to close back into the card. Focus moves to Close and
 * returns to the card. Escape closes.
 */
export function ExpandableVideo({
  src,
  poster,
  label,
  closeLabel,
}: {
  src: string;
  poster?: string;
  label: string;
  closeLabel: string;
}) {
  const reduced = useReducedMotion();
  const card = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const drag = useRef<Drag | null>(null);
  const flight = useRef<Animation | null>(null);
  const returnFocus = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);

  // While open, everything outside the dialog is inert: Tab, clicks and
  // assistive technology stay inside, as aria-modal promises.
  useEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    return isolate(node);
  }, [open]);

  function rectTransform() {
    const from = card.current?.getBoundingClientRect();
    const to = sheet.current?.getBoundingClientRect();
    if (!from || !to || !to.width) return "none";
    return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  }

  useEffect(() => {
    if (!open || closing) return;
    close.current?.focus({ preventScroll: true });
    const node = sheet.current;
    if (!node?.animate) return;
    flight.current?.cancel();
    flight.current = reduced
      ? node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 })
      : node.animate(
          [
            { transform: rectTransform(), borderRadius: "20px" },
            { transform: "none", borderRadius: "0px" },
          ],
          { duration: gentle.duration, easing: gentle.easing },
        );
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
      if (event.key === "Tab") trapTab(event, dialog.current);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // dismiss reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, closing, reduced]);

  async function dismiss(from = "none") {
    const node = sheet.current;
    setClosing(true);
    if (node?.animate) {
      flight.current?.cancel();
      flight.current = reduced
        ? node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" })
        : node.animate(
            [
              { transform: from, borderRadius: "0px" },
              { transform: rectTransform(), borderRadius: "20px" },
            ],
            { duration: gentle.duration, easing: gentle.easing, fill: "forwards" },
          );
      await flight.current.finished.catch(() => {});
    }
    returnFocus.current = true;
    setOpen(false);
    setClosing(false);
  }

  function settleSheet(from: string) {
    const node = sheet.current;
    if (!node) return;
    node.style.transform = "";
    if (from !== "none" && node.animate && !reduced)
      node.animate([{ transform: from }, { transform: "none" }], {
        duration: release.duration,
        easing: release.easing,
      });
  }

  // The card is hidden while the sheet is open: focus it once it is visible.
  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    card.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="cc-video-card"
        ref={card}
        aria-label={label}
        onClick={() => setOpen(true)}
        style={{ visibility: open ? "hidden" : undefined }}
      >
        <video src={src} poster={poster} muted playsInline preload="metadata" />
        <Icon name="play" />
      </button>
      {open && (
        <div
          className="cc-video-full"
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          data-closing={closing || undefined}
        >
          <div className="cc-video-scrim" />
          <div
            className="cc-video-sheet"
            ref={sheet}
            onPointerDown={(event) => {
              if (event.button !== 0 || closing) return;
              // The native controls bar keeps its own scrubbing and taps.
              const box = (event.target as Element).getBoundingClientRect();
              if (
                event.target instanceof HTMLVideoElement &&
                event.clientY > box.bottom - controlsBand
              )
                return;
              drag.current = startDrag(event);
            }}
            onPointerMove={(event) => {
              const current = drag.current;
              if (!current) return;
              const { dy } = moveDrag(current, event);
              if (current.axis !== "y") return;
              sheet.current?.setPointerCapture(event.pointerId);
              const y = Math.max(0, dy);
              sheet.current!.style.transform = `translateY(${y}px) scale(${1 - Math.min(0.2, y / 1500)})`;
            }}
            onPointerUp={(event) => {
              const current = drag.current;
              drag.current = null;
              if (!current || current.axis !== "y") return;
              const dy = event.clientY - current.y;
              const node = sheet.current!;
              const from = node.style.transform || "none";
              node.style.transform = "";
              if (dy >= gesture.closeDistance || current.vy >= gesture.flingVelocity)
                void dismiss(from);
              else settleSheet(from);
            }}
            onPointerCancel={() => {
              // The browser took the gesture: return the sheet, close nothing.
              drag.current = null;
              settleSheet(sheet.current?.style.transform || "none");
            }}
            onLostPointerCapture={(event) => {
              // Only the sheet's own capture counts: the video's implicit
              // touch capture moves to the sheet when the drag starts.
              if (!drag.current || event.target !== event.currentTarget) return;
              drag.current = null;
              settleSheet(sheet.current?.style.transform || "none");
            }}
          >
            <video src={src} poster={poster} controls playsInline autoPlay muted />
          </div>
          <button
            type="button"
            className="cc-video-close"
            ref={close}
            aria-label={closeLabel}
            onClick={() => void dismiss()}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </>
  );
}
