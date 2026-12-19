import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { holdMs, transition } from "./timing.ts";
import type { Edge, TimerState } from "./timing.ts";

type Action = Parameters<typeof transition>[1];
type Effect = NonNullable<ReturnType<typeof transition>[1]>;

export function useTimerInput(
  enabled: boolean,
  inspection: boolean,
  onEffect: (effect: Effect) => void,
  wallClock: () => number,
) {
  const current = useRef<TimerState>({ phase: "ready" });
  const activeInput = useRef<string | null>(null);
  const [state, setState] = useState<TimerState>(current.current);
  const [frame, setFrame] = useState(0);

  function dispatch(action: Action) {
    const [next, effect] = transition(current.current, action, inspection);
    current.current = next;
    setState(next);
    if (effect) onEffect(effect);
  }

  function down(input: string, timestamp: number) {
    const now = performance.now();
    if (
      !enabled ||
      activeInput.current !== null ||
      current.current.phase === "blocked"
    )
      return;
    activeInput.current = input;
    const edge: Edge = { input, timestamp, now, wall: wallClock() };
    dispatch({ type: "down", edge });
  }

  function up(input: string, timestamp: number) {
    const now = performance.now();
    if (activeInput.current !== input) return;
    activeInput.current = null;
    dispatch({
      type: "up",
      edge: { input, timestamp, now, wall: wallClock() },
    });
  }

  function cancel() {
    activeInput.current = null;
    dispatch({ type: "cancel" });
  }

  function interrupt() {
    activeInput.current = null;
    dispatch({ type: "interrupt" });
  }

  // Reattach input handlers after committed render. The real state is updated synchronously at each edge.
  useEffect(() => {
    const events = new AbortController();
    const { signal } = events;
    window.addEventListener(
      "keydown",
      (event) => {
        if (
          event.code !== "Space" ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          !enabled
        )
          return;
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest(
            "input, select, textarea, a, button, summary, [role=button], [contenteditable]",
          ) &&
          !target.closest("[data-timer-pad]")
        )
          return;
        event.preventDefault();
        if (!event.repeat) down("space", event.timeStamp);
      },
      { signal },
    );
    window.addEventListener(
      "keyup",
      (event) => {
        if (event.code === "Space" && activeInput.current === "space") {
          event.preventDefault();
          up("space", event.timeStamp);
        }
      },
      { signal },
    );
    window.addEventListener("blur", interrupt, { signal });
    window.addEventListener("pagehide", interrupt, { signal });
    document.addEventListener("freeze", interrupt, { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) interrupt();
      },
      { signal },
    );
    return () => events.abort();
  });

  const animated =
    state.phase === "running" ||
    state.phase === "inspection" ||
    (state.phase === "ready" && !!state.hold);
  useEffect(() => {
    if (!animated) return;
    let request = 0;
    const update = (now: number) => {
      setFrame(now);
      request = requestAnimationFrame(update);
    };
    request = requestAnimationFrame(update);
    return () => cancelAnimationFrame(request);
  }, [animated]);

  return {
    state,
    reset: () => dispatch({ type: "reset" }),
    cancel,
    interrupt,
    active:
      state.phase === "running" ||
      state.phase === "inspection" ||
      (state.phase === "ready" && !!state.hold),
    held:
      (state.phase === "ready" || state.phase === "inspection") && state.hold
        ? Math.max(0, frame - state.hold.at) >= holdMs
        : false,
    elapsed: state.phase === "running" ? Math.max(0, frame - state.start) : 0,
    inspectionElapsed:
      state.phase === "inspection"
        ? Math.max(0, frame - state.inspection.start)
        : 0,
    pointer: {
      onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
        if (
          !enabled ||
          event.button !== 0 ||
          !event.isPrimary ||
          activeInput.current !== null
        )
          return;
        event.currentTarget.setPointerCapture(event.pointerId);
        down("pointer:" + event.pointerId, event.timeStamp);
      },
      onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
        up("pointer:" + event.pointerId, event.timeStamp);
      },
      onLostPointerCapture(event: ReactPointerEvent<HTMLButtonElement>) {
        if (activeInput.current === "pointer:" + event.pointerId) cancel();
      },
      onPointerCancel(event: ReactPointerEvent<HTMLButtonElement>) {
        if (activeInput.current === "pointer:" + event.pointerId) cancel();
      },
    },
  };
}
