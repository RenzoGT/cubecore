import { CubeDirector } from "@repo/ui/motion/cube-director";
import { mountDomCube } from "@repo/ui/motion/cube-dom";
import { suneLoop } from "@repo/ui/motion/cube-model";
import { onFrame } from "@repo/ui/motion/engine";
import { reportSlowFrames } from "@repo/ui/motion/preference";
import { cube as timing } from "@repo/ui/motion/tokens";

// UI-03: one presentation. The shared rounded CSS 3D cube plays Sune, holds,
// then plays the exact inverse, so it ends solved. Meanwhile the camera makes a
// quarter turn about Y, the only rotation short of a full one that ends in the
// opening pose. Nothing loops and nothing restarts.
const { moves, holdAt } = suneLoop();
const YAW = Math.PI / 2;

export function mountLoginCube(
  host: HTMLElement,
  { onRest, onFailure }: { onRest: () => void; onFailure: () => void },
) {
  const director = new CubeDirector();
  const cube = mountDomCube(host, {
    framing: "normal",
    rigClass: "login-cube-rig",
  });
  const lengthOf = (part: typeof moves) =>
    part.reduce((sum, move) => sum + director.durationOf(move) + timing.gap, 0);
  const returnAt = lengthOf(moves.slice(0, holdAt)) + timing.hold;
  const duration = returnAt + lengthOf(moves.slice(holdAt));

  let elapsed = 0;
  let returning = false;
  let resting = false;
  let last = 0;
  let stop: (() => void) | null = null;
  const frames: number[] = [];

  function draw() {
    // Slow start and stop, so the camera never jerks.
    const progress = (1 - Math.cos((Math.PI * elapsed) / duration)) / 2;
    cube.draw({ ...director.frame(), yaw: YAW * progress });
  }

  function advance(dt: number) {
    let left = dt;
    if (!returning && elapsed + left >= returnAt) {
      const before = returnAt - elapsed;
      director.step(before);
      left -= before;
      returning = true;
      void director.run(moves.slice(holdAt));
    }
    director.step(left);
    elapsed += dt;
  }

  function pause() {
    stop?.();
    stop = null;
  }

  /** Go straight to the final pose, on completion or when power is short. */
  function rest() {
    if (resting) return;
    resting = true;
    pause();
    director.reset();
    elapsed = duration;
    draw();
    onRest();
  }

  void director.run(moves.slice(0, holdAt));
  draw();

  return {
    rest,
    pause,
    play() {
      if (resting || stop) return;
      last = performance.now();
      stop = onFrame(() => {
        try {
          // Real time, not the clamped frame step: a slow device drops frames
          // instead of stretching the presentation past its limit.
          const now = performance.now();
          const dt = Math.max(0, now - last);
          last = now;
          if (elapsed + dt >= duration) {
            rest();
            return false;
          }
          advance(dt);
          draw();
          if (frames.length < 30 && frames.push(dt) === 30) {
            if ([...frames].sort((a, b) => a - b)[15]! > 20) reportSlowFrames();
          }
        } catch {
          stop = null;
          onFailure();
          return false;
        }
      });
    },
    dispose() {
      pause();
      cube.dispose();
    },
  };
}
