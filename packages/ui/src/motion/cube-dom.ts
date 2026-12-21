// CSS 3D renderer: the rounded cube used on the login (UI-03) generalized to the
// shared move model. No WebGL context, a few KB, and safe on the Timer route.
import type { CubeFrame } from "./cube-director.ts";
import type { Face, Vec } from "./cube-model.ts";
import { FACES } from "./cube-model.ts";
import type { Framing, Pose } from "./pose.ts";
import { COLORS, FRAMING, poses, viewRotation } from "./pose.ts";

const PITCH = 25;
// Model space has y up; CSS has y down. Conjugating by diag(1,-1,1) keeps handedness.
function css(r: number[], t: Vec = [0, 0, 0], unit = 1) {
  const m = [r[0]!, -r[1]!, r[2]!, -r[3]!, r[4]!, -r[5]!, r[6]!, -r[7]!, r[8]!];
  return `matrix3d(${m[0]},${m[3]},${m[6]},0,${m[1]},${m[4]},${m[7]},0,${m[2]},${m[5]},${m[8]},0,${t[0] * unit},${-t[1] * unit},${t[2] * unit},1)`;
}
const SIDES: { normal: Vec; transform: string }[] = [
  { normal: [0, 0, 1], transform: "rotateY(0deg)" },
  { normal: [0, 0, -1], transform: "rotateY(180deg)" },
  { normal: [1, 0, 0], transform: "rotateY(90deg)" },
  { normal: [-1, 0, 0], transform: "rotateY(-90deg)" },
  { normal: [0, 1, 0], transform: "rotateX(90deg)" },
  { normal: [0, -1, 0], transform: "rotateX(-90deg)" },
];

export type DomCube = {
  draw(frame: CubeFrame): void;
  resize(): void;
  dispose(): void;
  rig: HTMLElement;
};

export function mountDomCube(
  host: HTMLElement,
  { framing = "tight" as Framing, rigClass = "" } = {},
): DomCube {
  if (
    typeof CSS === "undefined" ||
    !CSS.supports("transform-style", "preserve-3d")
  )
    throw new Error("CUBE_RENDERER");
  const stage = document.createElement("div");
  stage.className = "cc-cube-stage";
  const camera = document.createElement("div");
  camera.className = "cc-cube-camera";
  camera.style.perspective = PITCH * 23 + "px";
  const rig = document.createElement("div");
  rig.className = ["cc-cube-rig", rigClass].filter(Boolean).join(" ");
  const pieces: HTMLElement[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const piece = document.createElement("div");
        piece.className = "cc-cube-piece";
        for (const { normal, transform } of SIDES) {
          const face = document.createElement("div");
          face.className = "cc-cube-face";
          face.style.transform = `${transform} translateZ(${PITCH * 0.46}px)`;
          if (normal[0] * x + normal[1] * y + normal[2] * z === 1) {
            const side = (Object.entries(FACES) as [Face, Vec][]).find(
              ([, n]) => n[0] === normal[0] && n[1] === normal[1] && n[2] === normal[2],
            )![0];
            face.style.setProperty("--cc-sticker", COLORS[side]);
            face.dataset.sticker = side;
          }
          piece.append(face);
        }
        rig.append(piece);
        pieces.push(piece);
      }
  camera.append(rig);
  stage.append(camera);
  host.replaceChildren(stage);

  let last: string[] = [];
  let lastRig = "";
  function resize() {
    const size = Math.min(host.clientWidth, host.clientHeight);
    stage.style.scale = String(size / (FRAMING[framing] * PITCH) || 0);
  }
  resize();
  const observer =
    typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  observer?.observe(host);

  return {
    rig,
    draw(frame) {
      const view = css(viewRotation(frame.yaw));
      if (view !== lastRig) rig.style.transform = lastRig = view;
      poses(frame).forEach(({ r, t }: Pose, index) => {
        const value = css(r, t, PITCH);
        if (last[index] !== value) {
          last[index] = value;
          pieces[index]!.style.transform = value;
        }
      });
    },
    resize,
    dispose() {
      observer?.disconnect();
      stage.remove();
      last = [];
    },
  };
}
