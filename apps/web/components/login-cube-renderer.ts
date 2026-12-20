import { CubeDirector } from "@repo/ui/motion/cube-director";
import { mountDomCube } from "@repo/ui/motion/cube-dom";
import { onFrame } from "@repo/ui/motion/engine";

// UI-03: the shared rounded CSS 3D cube plays the signature loop (Sune, hold,
// exact inverse) at the motion tempo while the camera orbits slowly about Y.
export function mountLoginCube(host: HTMLElement, onFailure: () => void) {
  const cube = mountDomCube(host, {
    framing: "normal",
    rigClass: "login-cube-rig",
  });
  const director = new CubeDirector({ orbit: true });
  director.play();
  cube.draw(director.frame());
  let stop: (() => void) | null = null;

  return {
    play() {
      stop ??= onFrame((dt) => {
        try {
          director.step(dt);
          cube.draw(director.frame());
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
      cube.dispose();
    },
  };
}
