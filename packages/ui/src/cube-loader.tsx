"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MotionCube, useCubeDirector, type CubeRenderer } from "./cube";
import { Icon } from "./icon";
import { progressPair } from "./motion/cube-model.ts";
import type { CubeDirector } from "./motion/cube-director.ts";
import { springCurve } from "./motion/easing.ts";
import { cube as C, spring } from "./motion/tokens.ts";
import type { Tempo } from "./motion/tokens.ts";
import { useReducedMotion, useShowAfter } from "./motion-hooks";

export type Activity = "idle" | "working" | "done" | "failed";
export type Progress = { done: number; total: number };

const bouncy = springCurve(spring.bouncy);

type Hop = { cancelled: boolean; running?: Animation };

/**
 * Short hop of the whole cube: 1 → 1.08 in 110 ms, back with the bouncy
 * spring. `cancel` stops it at once and restores the resting scale.
 */
async function hop(element: Element | null | undefined, run: Hop) {
  if (!element?.animate) return;
  for (const [keyframes, timing] of [
    [[{ scale: 1 }, { scale: 1.08 }], { duration: 110, easing: "cubic-bezier(0.2, 0, 0, 1)" }],
    [[{ scale: 1.08 }, { scale: 1 }], { duration: bouncy.duration, easing: bouncy.easing }],
  ] as const) {
    if (run.cancelled) return;
    run.running = element.animate([...keyframes], timing);
    await run.running.finished.catch(() => {});
  }
  run.running = undefined;
}

function cancelHop(run: Hop) {
  run.cancelled = true;
  run.running?.cancel();
  run.running = undefined;
}

type Plan = { solution: string[]; played: number };

/**
 * Moves earned by confirmed progress. A scramble of up to 8 moves is undone
 * one step per share of confirmed items; when progress stalls, the cube stalls.
 */
function useProgressMoves(
  director: CubeDirector,
  progress: Progress | undefined,
  active: boolean,
  plan: { current: Plan | null },
) {
  useEffect(() => {
    if (!active || !progress || progress.total <= 0) return;
    let cancelled = false;
    const advance = () => {
      if (cancelled) return;
      if (!plan.current) {
        const length = Math.min(8, Math.max(1, progress.total));
        const pair = progressPair(length, progress.total);
        director.reset();
        director.jump(pair.scramble);
        plan.current = { solution: pair.solution, played: 0 };
      }
      const current = plan.current;
      const earned = Math.floor(
        (Math.min(progress.done, progress.total) / progress.total) *
          current.solution.length,
      );
      if (earned > current.played) {
        void director.run(current.solution.slice(current.played, earned));
        current.played = earned;
      }
    };
    // A loop already on screen lands solved before progress takes over.
    if (!plan.current && director.isLooping)
      void director.finish(C.exitBudget).then(advance);
    else advance();
    return () => {
      cancelled = true;
    };
  }, [director, progress, active, plan]);
}

/**
 * Inline status: the label is immediate, the mini cube joins after 400 ms of
 * work and lands solved within 250 ms when the work ends. Success hops and
 * shows the check; failure jams a layer and shows the error icon.
 */
export function ActivityStatus({
  state,
  label,
  size = 24,
  progress,
  tempo = "default",
  className,
  renderer,
  detail,
}: {
  state: Activity;
  label: ReactNode;
  size?: 20 | 24 | 32 | 40;
  progress?: Progress;
  tempo?: Tempo;
  className?: string;
  renderer?: CubeRenderer;
  detail?: ReactNode;
}) {
  const reduced = useReducedMotion();
  const director = useCubeDirector({ tempo });
  const shown = useShowAfter(state === "working", C.showAfter);
  const [landing, setLanding] = useState(false);
  const [outcome, setOutcome] = useState<"done" | "failed" | null>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const wasShown = useRef(false);
  const plan = useRef<Plan | null>(null);
  useProgressMoves(director, progress, shown, plan);

  useEffect(() => {
    if (shown && !progress && !plan.current) director.play();
    if (shown) wasShown.current = true;
  }, [shown, progress, director]);

  useEffect(() => {
    if (state === "working" || state === "idle") {
      setOutcome(null);
      setLanding(false);
      plan.current = null;
      if (state === "idle") {
        wasShown.current = false;
        void director.finish(0);
      }
      return;
    }
    const result = state;
    const pending = plan.current;
    plan.current = null;
    if (!wasShown.current || reduced) {
      wasShown.current = false;
      void director.finish(0);
      setOutcome(result);
      return;
    }
    // The cube was visible: land solved, then hop or jam, then the icon.
    let cancelled = false;
    const run: Hop = { cancelled: false };
    setLanding(true);
    void (async () => {
      // Completed work solves what is left; a failure keeps its honest state.
      if (result === "done" && pending && pending.played < pending.solution.length)
        void director.run(pending.solution.slice(pending.played));
      await director.finish(C.exitBudget);
      if (cancelled) return;
      if (result === "done") await hop(mark.current?.firstElementChild, run);
      else await director.jam("U");
      if (cancelled) return;
      wasShown.current = false;
      setLanding(false);
      setOutcome(result);
    })();
    return () => {
      cancelled = true;
      // A new state or a switch to reduced motion stops the hop mid-flight.
      cancelHop(run);
    };
  }, [state, director, reduced]);

  if (state === "idle") return null;
  const cubeVisible = (shown || landing) && !outcome;
  return (
    <p
      className={["cc-activity", className].filter(Boolean).join(" ")}
      role={state === "failed" ? "alert" : "status"}
      data-state={state}
      data-outcome={outcome ?? undefined}
      style={{ ["--cc-activity-size" as string]: size + "px" }}
    >
      <span className="cc-activity-mark" ref={mark} aria-hidden="true">
        {cubeVisible ? (
          <MotionCube director={director} size={size} renderer={renderer} />
        ) : outcome ? (
          <span className="cc-pop" key={outcome}>
            <Icon name={outcome === "done" ? "check" : "error"} />
          </span>
        ) : null}
      </span>
      <span>
        {label}
        {detail}
      </span>
    </p>
  );
}

/** A cube that loops while mounted; the inline loader for notices and buttons. */
export function LoopingCube({
  size = 20,
  tempo,
  renderer,
}: {
  size?: number;
  tempo?: Tempo;
  renderer?: CubeRenderer;
}) {
  const director = useCubeDirector({ tempo });
  useEffect(() => {
    director.play();
    return () => void director.finish(0);
  }, [director]);
  return <MotionCube director={director} size={size} renderer={renderer} />;
}

/**
 * Presence for loaders that must leave gracefully: shown after 400 ms of
 * work, kept while the cube lands (≤ 250 ms), then removed.
 */
function useLoaderPresence(
  active: boolean,
  director: CubeDirector,
  { orbit = false, exit }: { orbit?: boolean; exit?: () => Promise<void> } = {},
) {
  const shown = useShowAfter(active, C.showAfter);
  const [leaving, setLeaving] = useState(false);
  const was = useRef(false);
  useEffect(() => {
    if (shown) {
      was.current = true;
      setLeaving(false);
      if (orbit) director.setOrbit(true);
      director.play();
      return;
    }
    if (!was.current) return;
    was.current = false;
    let cancelled = false;
    setLeaving(true);
    void (async () => {
      await Promise.all([
        director.finish(C.exitBudget),
        orbit ? director.settle(C.exitBudget) : undefined,
      ]);
      await exit?.();
      if (!cancelled) setLeaving(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [shown, director, orbit, exit]);
  return { visible: shown || leaving, leaving };
}

/**
 * The mark of an inline notice: nothing for the first 400 ms of loading, then
 * the looping mini cube; when loading ends the cube lands solved within
 * 250 ms and `icon` takes its place. The slot keeps its size throughout.
 */
export function LoadingMark({
  active,
  icon,
  size = 20,
  renderer,
}: {
  active: boolean;
  icon?: ReactNode;
  size?: 20 | 24;
  renderer?: CubeRenderer;
}) {
  const director = useCubeDirector();
  const { visible } = useLoaderPresence(active, director);
  return (
    <span
      className="cc-notice-cube"
      aria-hidden="true"
      data-loading={visible || undefined}
      style={{ inlineSize: size, blockSize: size }}
    >
      {visible ? (
        <MotionCube director={director} size={size} renderer={renderer} />
      ) : active ? null : (
        icon
      )}
    </span>
  );
}

/** Page loading: no skeleton; a 96 px orbiting cube centred after 400 ms. Chrome stays in place. */
export function PageLoader({
  active,
  label,
  renderer,
}: {
  active: boolean;
  label: string;
  renderer?: CubeRenderer;
}) {
  const director = useCubeDirector();
  const { visible, leaving } = useLoaderPresence(active, director, {
    orbit: true,
  });
  if (!visible) return null;
  return (
    <div
      className="cc-page-loader"
      role="status"
      data-leaving={leaving || undefined}
    >
      <MotionCube director={director} size={96} renderer={renderer} />
      <span>{label}</span>
    </div>
  );
}

/** Feed pagination: only a 32 px cube in a 72 px band below the last post. */
export function PaginationLoader({
  active,
  label,
  renderer,
}: {
  active: boolean;
  label: string;
  renderer?: CubeRenderer;
}) {
  const director = useCubeDirector();
  const { visible } = useLoaderPresence(active, director);
  return (
    <div className="cc-pagination-loader" role="status" aria-label={label}>
      {visible && <MotionCube director={director} size={32} renderer={renderer} />}
    </div>
  );
}

/**
 * Splash for a slow start: after 400 ms the name sits 40 px above a slowly
 * orbiting cube. When ready, content shows at once; the cube lands, turns
 * back to the brand view and flies into the header mark while the name lifts
 * away. Any key or pointer input ends the exit immediately.
 */
export function Splash({
  ready,
  name = "CubeCore",
  label,
  target,
  renderer,
  size = 110,
}: {
  ready: boolean;
  name?: string;
  /** Announced while loading. Omit when the page already has a status message. */
  label?: string;
  /** Element the cube flies into, usually the header brand mark. */
  target?: () => Element | null;
  renderer?: CubeRenderer;
  size?: number;
}) {
  const director = useCubeDirector();
  const reduced = useReducedMotion();
  const cube = useRef<HTMLDivElement>(null);
  const exit = useRef<() => Promise<void>>(async () => {});
  exit.current = async () => {
    const mark = target?.();
    const from = cube.current;
    if (!mark || !from?.animate || reduced) return;
    const a = from.getBoundingClientRect();
    const b = mark.getBoundingClientRect();
    if (!b.width || !a.width) return;
    const gentle = springCurve(spring.gentle);
    const hidden = (mark as HTMLElement).style.visibility;
    (mark as HTMLElement).style.visibility = "hidden";
    await from
      .animate(
        [
          { transform: "none" },
          {
            transform: `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${b.height / a.height})`,
          },
        ],
        { duration: gentle.duration, easing: gentle.easing, fill: "forwards" },
      )
      .finished.catch(() => {});
    (mark as HTMLElement).style.visibility = hidden;
  };
  const stableExit = useRef(() => exit.current());
  const { visible, leaving } = useLoaderPresence(!ready, director, {
    orbit: true,
    exit: stableExit.current,
  });
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!leaving) {
      setDismissed(false);
      return;
    }
    // Input during the exit is never held: the splash disappears at once.
    const stop = () => setDismissed(true);
    window.addEventListener("keydown", stop, true);
    window.addEventListener("pointerdown", stop, true);
    return () => {
      window.removeEventListener("keydown", stop, true);
      window.removeEventListener("pointerdown", stop, true);
    };
  }, [leaving]);
  if (!visible || dismissed || (leaving && reduced)) return null;
  return (
    <div
      className="cc-splash"
      role={label ? "status" : undefined}
      data-leaving={leaving || undefined}
    >
      <span className="cc-splash-name" aria-hidden="true">
        {name}
      </span>
      <div className="cc-splash-cube" ref={cube}>
        <MotionCube
          director={director}
          size={size}
          renderer={renderer}
          posterSrc="/three-faces.svg"
        />
      </div>
      {label && (
        <span className="cc-visually-hidden">{leaving ? "" : label}</span>
      )}
    </div>
  );
}
