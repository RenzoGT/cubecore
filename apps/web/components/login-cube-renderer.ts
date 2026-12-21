import { CubeDirector } from "@repo/ui/motion/cube-director";
import { mountDomCube } from "@repo/ui/motion/cube-dom";
import { mountFlatCube } from "@repo/ui/motion/cube-flat";
import { onFrame } from "@repo/ui/motion/engine";
import {
  economyMode,
  reportSlowFrames,
  subscribeEconomy,
} from "@repo/ui/motion/preference";

// UI-03: the shared rounded CSS 3D cube plays the signature loop (Sune, hold,
// exact inverse) at the motion tempo while the camera orbits slowly about Y.
// The shared economy policy (Save-Data, low battery, a slow first second)
// switches it to the flat cube without the orbit, at the same tempo.
export function mountLoginCube(host: HTMLElement, onFailure: () => void) {
  const director = new CubeDirector({ orbit: !economyMode() });
  director.play();
  let flat = false;
  let cube: { draw(): void; dispose(): void } | undefined;
  const frames: number[] = [];

  function mount() {
    cube?.dispose();
    flat = economyMode();
    director.setOrbit(!flat);
    if (flat) {
      const view = mountFlatCube(host);
      cube = {
        draw: () => view.draw(director.frame().state),
        dispose: view.dispose,
      };
    } else {
      const view = mountDomCube(host, {
        framing: "normal",
        rigClass: "login-cube-rig",
      });
      cube = { draw: () => view.draw(director.frame()), dispose: view.dispose };
    }
    host.dataset.renderer = flat ? "flat" : "css";
    cube.draw();
    return cube;
  }
  mount();
  const unsubscribe = subscribeEconomy(() => {
    if (economyMode() !== flat) mount();
  });
  let stop: (() => void) | null = null;

  return {
    play() {
      stop ??= onFrame((dt) => {
        try {
          director.step(dt);
          cube?.draw();
          if (!flat && frames.length < 30) {
            frames.push(dt);
            if (
              frames.length === 30 &&
              [...frames].sort((a, b) => a - b)[15]! > 20
            )
              reportSlowFrames();
          }
        } catch {
          stop = null;
          onFailure();
          return false;
        }
      });
    },
    pause() {
      stop?.();
      stop = null;
    },
    dispose() {
      stop?.();
      stop = null;
      unsubscribe();
      cube?.dispose();
    },
  };
}
