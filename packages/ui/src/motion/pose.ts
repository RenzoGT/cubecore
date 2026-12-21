// Placement of each cubie for a director frame, shared by the CSS and WebGL renderers.
import type { Face, Vec } from "./cube-model.ts";
import type { CubeFrame } from "./cube-director.ts";
import { inLayer } from "./cube-model.ts";

/** Row-major 3×3 rotation plus translation. */
export type Pose = { r: number[]; t: Vec };

export const COLORS: Record<Face, string> = {
  U: "#ffc31a",
  R: "#007dc0",
  F: "#ff5e16",
  D: "#f7f9ff",
  L: "#11b86d",
  B: "#e21e3d",
};
export const BODY = "#0e1118";
/** Brand view: yellow up, orange left, blue right, like the Three faces mark. */
export const BRAND_VIEW = [0.6155, -0.7854] as const;
export const FRAMING = { tight: 5.3, normal: 6.1, loose: 7.4 } as const;
export type Framing = keyof typeof FRAMING;

export function axisRotation(axis: Vec, angle: number): number[] {
  const [x, y, z] = axis;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  return [
    c + x * x * k,
    x * y * k - z * s,
    x * z * k + y * s,
    y * x * k + z * s,
    c + y * y * k,
    y * z * k - x * s,
    z * x * k - y * s,
    z * y * k + x * s,
    c + z * z * k,
  ];
}
export function multiply(a: number[], b: number[]) {
  const out = Array<number>(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      out[i * 3 + j] =
        a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!;
  return out;
}
export function transform(m: number[], v: Vec): Vec {
  return [
    m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2],
    m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2],
    m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2],
  ];
}

/** Camera rotation for the brand view plus yaw: Rx(tilt)·Ry(yaw). */
export function viewRotation(yaw: number) {
  return multiply(
    axisRotation([1, 0, 0], BRAND_VIEW[0]),
    axisRotation([0, 1, 0], BRAND_VIEW[1] + yaw),
  );
}

/** Poses of the 26 cubies in solved-order, in cubie units. */
export function poses(frame: CubeFrame): Pose[] {
  const turn = frame.turn
    ? { info: frame.turn.info, r: axisRotation(frame.turn.info.axis, frame.turn.angle) }
    : null;
  return frame.state.map((cubie) => {
    const [bx, by, bz] = cubie.basis;
    // Columns are the images of x, y and z.
    let r = [bx[0], by[0], bz[0], bx[1], by[1], bz[1], bx[2], by[2], bz[2]];
    let t: Vec = cubie.position;
    if (turn && inLayer(cubie, turn.info)) {
      r = multiply(turn.r, r);
      t = transform(turn.r, t);
    }
    return { r, t };
  });
}
