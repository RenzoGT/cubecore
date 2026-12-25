// Camera and pose math shared by the WebGL renderer and the SVG diagrams, so
// the static picture and the live cube line up.
import { axisRotation, multiply, poses, transform } from "@repo/ui/motion/pose";
import type { Pose } from "@repo/ui/motion/pose";
import type { Vec } from "@repo/ui/motion/cube-model";
import { ease } from "@repo/ui/motion/easing";
import type { PlayableCase } from "./case.ts";

/** Radians around the vertical axis, then towards the viewer. */
export type View = { yaw: number; pitch: number };

/** Reviewed grip: yellow up, orange front on the left, blue right. */
export const DEFAULT_VIEW: View = { yaw: -0.69, pitch: 0.59 };
const PITCH_LIMIT = 1.45;

/** Distance from the cube center, in cubie widths. */
export const DISTANCE = 23;
/** Half of the visible height at the cube center. Fits every orbit angle. */
export const HALF_FRAME = 2.72;

export const clampView = ({ yaw, pitch }: View): View => ({
  yaw,
  pitch: Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, pitch)),
});

/** The equivalent of `yaw` closest to `reference`, for the shortest way back. */
export function nearestTurn(yaw: number, reference: number) {
  const full = 2 * Math.PI;
  return yaw + full * Math.round((reference - yaw) / full);
}

/** Row-major rotation from cube space to view space. */
export const viewMatrix = ({ yaw, pitch }: View) =>
  multiply(axisRotation([1, 0, 0], pitch), axisRotation([0, 1, 0], yaw));

/** Projects a view-space point to -1..1 on both axes, y up. */
export function project([x, y, z]: Vec): [number, number] {
  const scale = DISTANCE / (DISTANCE - z) / HALF_FRAME;
  return [x * scale, y * scale];
}

/** Placement of the 26 pieces at a position such as 5.25, a quarter into move 6. */
export function posesAt(
  { boundaries, turns }: PlayableCase,
  position: number,
): Pose[] {
  const index = Math.floor(position);
  const turn = turns[index];
  const progress = position - index;
  return poses({
    state: boundaries[index]!,
    turn:
      turn && progress > 0
        ? {
            info: turn.info,
            // Clockwise seen from the face is a negative rotation.
            angle: (-turn.info.q * Math.PI * ease.turn(progress)) / 2,
          }
        : null,
    yaw: 0,
  });
}

export { transform };
