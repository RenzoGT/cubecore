"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { CubeDirector } from "./motion/cube-director.ts";
import { mountDomCube } from "./motion/cube-dom.ts";
import { flatCubeMarkup, mountFlatCube } from "./motion/cube-flat.ts";
import { onFrame } from "./motion/engine.ts";
import type { Framing } from "./motion/pose.ts";
import { reportSlowFrames, webglAvailable } from "./motion/preference.ts";
import type { Tempo } from "./motion/tokens.ts";
import { useEconomy, useOnScreen, useReducedMotion } from "./motion-hooks";

export type CubeRenderer = "css" | "webgl" | "flat";

type WebglModule = typeof import("./motion/cube-webgl.ts");

/**
 * Where WebGL may be used. By default no route can load Three.js: a surface
 * that shows a large cube opts in by providing a loader, for example
 * `() => import("@repo/ui/motion/cube-webgl")`. The Timer route never does, so
 * its bundles contain no reference to the WebGL module.
 */
export const CubePolicy = createContext<{ loadWebgl?: () => Promise<WebglModule> }>({});

/** A director owned by the calling component; stable for its lifetime. */
export function useCubeDirector(options?: { orbit?: boolean; tempo?: Tempo }) {
  const ref = useRef<CubeDirector>(null);
  ref.current ??= new CubeDirector(options);
  return ref.current;
}

type Mounted = {
  kind: CubeRenderer;
  draw(): void;
  dispose(): void;
};

/**
 * The rounded 3×3. Decorative: always aria-hidden; the container that shows
 * it carries the status text. Renders only while something moves, pauses
 * offscreen or in a hidden tab, and shows a still poster under reduced motion.
 */
export function MotionCube({
  director,
  size,
  renderer,
  framing = "tight",
  className,
  style,
  onRenderer,
  posterSrc,
}: {
  director: CubeDirector;
  size: number;
  /** Preferred renderer. Defaults to WebGL from 64 px where the policy allows, CSS 3D otherwise. */
  renderer?: CubeRenderer;
  framing?: Framing;
  className?: string;
  style?: CSSProperties;
  onRenderer?: (kind: CubeRenderer | "poster") => void;
  posterSrc?: string;
}) {
  const policy = useContext(CubePolicy);
  const reduced = useReducedMotion();
  const economy = useEconomy();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const onScreen = useOnScreen(host);
  const [failed, setFailed] = useState<CubeRenderer[]>([]);
  const preferred: CubeRenderer =
    economy
      ? "flat"
      : renderer === "webgl" && !policy.loadWebgl
        ? "css"
        : (renderer ?? (policy.loadWebgl && size >= 64 ? "webgl" : "css"));
  const kind: CubeRenderer | "poster" = reduced
    ? "poster"
    : !failed.includes(preferred)
      ? preferred
      : preferred === "webgl" && !failed.includes("css")
        ? "css"
        : !failed.includes("flat")
          ? "flat"
          : "poster";
  const mounted = useRef<Mounted | null>(null);
  const report = useRef(onRenderer);
  report.current = onRenderer;

  useEffect(() => {
    if (!host) return;
    report.current?.(kind);
    if (kind === "poster") {
      // The still poster is a solved cube; the timeline resets so nothing resumes mid-move.
      director.reset();
      if (posterSrc) return;
      host.innerHTML = flatCubeMarkup();
      return () => host.replaceChildren();
    }
    let cancelled = false;
    const fail = () => {
      if (!cancelled) setFailed((list) => [...list, kind]);
    };
    const attach = (next: Mounted) => {
      if (cancelled) return next.dispose();
      mounted.current = next;
      next.draw();
    };
    try {
      if (kind === "css") {
        const cube = mountDomCube(host, { framing });
        attach({ kind, draw: () => cube.draw(director.frame()), dispose: cube.dispose });
      } else if (kind === "flat") {
        const cube = mountFlatCube(host);
        attach({ kind, draw: () => cube.draw(director.state), dispose: cube.dispose });
      } else {
        const loadWebgl = policy.loadWebgl;
        if (!loadWebgl || !webglAvailable()) throw new Error("CUBE_RENDERER");
        const canvas = document.createElement("canvas");
        canvas.className = "cc-cube-canvas";
        host.replaceChildren(canvas);
        // Three.js loads only here, after first paint, and only where the policy allows it.
        const load = () =>
          loadWebgl().then(({ mountWebglCube }) => {
            if (cancelled) return;
            const cube = mountWebglCube(canvas, { framing });
            canvas.addEventListener("cubecontextlost", fail, { once: true });
            attach({
              kind,
              draw: () => cube.draw(director.frame()),
              dispose: () => {
                cube.dispose();
                canvas.remove();
              },
            });
          }, fail);
        const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => number })
          .requestIdleCallback;
        if (idle) idle(() => void load().catch(fail));
        else setTimeout(() => void load().catch(fail), 0);
      }
    } catch {
      fail();
    }
    return () => {
      cancelled = true;
      mounted.current?.dispose();
      mounted.current = null;
      host.replaceChildren();
    };
  }, [host, kind, director, framing, policy, posterSrc]);

  useEffect(() => {
    if (!host) return;
    if (kind === "poster" || !onScreen) {
      const drain = () => {
        director.drain();
        if (kind !== "poster") mounted.current?.draw();
      };
      drain();
      return director.onWake(drain);
    }
    let stop: (() => void) | null = null;
    const frames: number[] = [];
    const start = () => {
      if (stop) return;
      if (!director.busy) {
        // A gesture pose or an instant change still needs one frame.
        mounted.current?.draw();
        host.dataset.motion = director.solved ? "solved" : "still";
        return;
      }
      host.dataset.motion = "moving";
      stop = onFrame((dt) => {
        director.step(dt);
        mounted.current?.draw();
        if (frames.length < 30 && kind !== "flat") {
          frames.push(dt);
          if (frames.length === 30) {
            const median = [...frames].sort((a, b) => a - b)[15]!;
            if (median > 20) reportSlowFrames();
          }
        }
        if (!director.busy) {
          stop = null;
          host.dataset.motion = director.solved ? "solved" : "still";
          return false;
        }
      });
    };
    const off = director.onWake(start);
    start();
    return () => {
      off();
      stop?.();
      stop = null;
    };
  }, [host, kind, director, onScreen]);

  return (
    <div
      ref={setHost}
      className={["cc-cube", className].filter(Boolean).join(" ")}
      data-renderer={kind}
      style={{
        inlineSize: size,
        blockSize: size,
        background: kind === "poster" && posterSrc
          ? `url("${posterSrc}") center / contain no-repeat`
          : undefined,
        ...style,
      }}
      aria-hidden="true"
    />
  );
}
