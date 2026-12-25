// Owns everything between a host element and the renderer: lazy loading, the
// canvas, size, pointer input, context loss and teardown.
import { posesAt } from "../camera.ts";
import type { PlayableCase } from "../case.ts";
import type { Player } from "../player.ts";
import type { CubeRenderer } from "./cube-renderer.ts";

export type StageStatus = "loading" | "ready" | "lost" | "unavailable";
export type RendererModule = {
  createCubeRenderer(canvas: HTMLCanvasElement): CubeRenderer;
};

/** Radians per CSS pixel. A drag across the phone is about half a turn. */
const DRAG = 0.009;
const MAX_RATIO = 2;
/** Frames measured while moving before the pixel ratio may drop to 1. */
const SAMPLE = 24;
const SLOW_FRAME = 34;

export type Stage = ReturnType<typeof mountStage>;

export function mountStage({
  host,
  playable,
  player,
  load,
  onStatus,
}: {
  host: HTMLElement;
  playable: PlayableCase;
  player: Player;
  load: () => Promise<RendererModule>;
  onStatus: (status: StageStatus) => void;
}) {
  const abort = new AbortController();
  const { signal } = abort;
  // A disposed context cannot be reused, so each mount gets its own canvas.
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  let renderer: CubeRenderer | null = null;
  let ratioLimit = MAX_RATIO;
  let intervals: number[] = [];
  let lastDraw: number | null = null;
  let drag: { id: number; x: number; y: number } | null = null;

  function resize() {
    const ratio = Math.min(globalThis.devicePixelRatio || 1, ratioLimit);
    return (
      renderer?.resize(
        Math.max(1, Math.round(canvas.clientWidth * ratio)),
        Math.max(1, Math.round(canvas.clientHeight * ratio)),
      ) ?? false
    );
  }

  function draw() {
    renderer?.draw(posesAt(playable, player.getPosition()), player.getView());
  }

  function measure() {
    if (ratioLimit === 1) return;
    const now = performance.now();
    if (player.getState().moving && lastDraw !== null)
      intervals.push(now - lastDraw);
    lastDraw = player.getState().moving ? now : null;
    if (intervals.length < SAMPLE) return;
    const median = intervals.sort((a, b) => a - b)[SAMPLE / 2]!;
    intervals = [];
    if (median > SLOW_FRAME) {
      ratioLimit = 1;
      resize();
    }
  }

  function frame() {
    measure();
    draw();
  }

  async function start() {
    onStatus("loading");
    try {
      const { createCubeRenderer } = await load();
      if (signal.aborted) return;
      host.append(canvas);
      renderer = createCubeRenderer(canvas);
    } catch {
      if (signal.aborted) return;
      canvas.remove();
      onStatus("unavailable");
      return;
    }
    const observer = new ResizeObserver(() => {
      if (resize()) draw();
    });
    observer.observe(canvas);
    signal.addEventListener("abort", () => observer.disconnect());
    signal.addEventListener("abort", player.onFrame(frame));
    resize();
    draw();
    onStatus("ready");
  }

  const options = { signal };
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      // Required for the browser to offer a restore.
      event.preventDefault();
      drag = null;
      player.pause();
      onStatus("lost");
    },
    options,
  );
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      try {
        renderer?.restore();
        draw();
        onStatus("ready");
      } catch {
        onStatus("unavailable");
      }
    },
    options,
  );
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (drag || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.id !== event.pointerId) return;
      player.orbit(
        (event.clientX - drag.x) * DRAG,
        (event.clientY - drag.y) * DRAG,
      );
      drag = { ...drag, x: event.clientX, y: event.clientY };
    },
    options,
  );
  // Also covers pointerup and pointercancel.
  canvas.addEventListener(
    "lostpointercapture",
    (event) => {
      if (drag?.id === event.pointerId) drag = null;
    },
    options,
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) player.pause();
    },
    options,
  );
  void start();

  return {
    canvas,
    /** Drawn stickers, for tests. Empty until the first frame. */
    inspect: () => renderer?.inspect() ?? [],
    redraw: draw,
    dispose() {
      if (signal.aborted) return;
      abort.abort();
      player.release();
      renderer?.dispose();
      renderer = null;
      canvas.remove();
    },
  };
}
