// Static picture of one boundary, projected with the same camera as the live
// cube. It is server-renderable and needs neither WebGL nor scripts. With
// `arrow` it also shows the move that comes next.
import { useMemo } from "react";
import { FACES } from "@repo/ui/motion/cube-model";
import type { Face, Vec } from "@repo/ui/motion/cube-model";
import { axisRotation, BODY, COLORS } from "@repo/ui/motion/pose";
import {
  DEFAULT_VIEW,
  DISTANCE,
  posesAt,
  project,
  transform,
  viewMatrix,
} from "./camera.ts";
import type { View } from "./camera.ts";
import type { PlayableCase, Turn } from "./case.ts";

const SIZE = 100;
const STICKER = { half: 0.436, radius: 0.15 };
const PLATE = { half: 0.5, radius: 0.1 };

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vec, b: Vec, scale = 1): Vec => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
];
const format = ([x, y]: readonly [number, number]) =>
  `${(x * SIZE).toFixed(2)} ${(-y * SIZE).toFixed(2)}`;

/** Projected rounded square centered on a facelet. */
function roundedSquare(
  camera: number[],
  center: Vec,
  normal: Vec,
  { half, radius }: { half: number; radius: number },
) {
  const [u, v] = (Object.values(FACES) as Vec[]).filter(
    (axis) => dot(axis, normal) === 0 && axis[0] + axis[1] + axis[2] > 0,
  ) as [Vec, Vec];
  const at = (x: number, y: number) =>
    format(project(transform(camera, add(add(center, u, x), v, y))));
  const near = half - radius;
  return [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ]
    .map(([x, y], index) => {
      const vertical = at(x! * half, y! * near);
      const horizontal = at(x! * near, y! * half);
      const [from, to] =
        index % 2 ? [horizontal, vertical] : [vertical, horizontal];
      return `${index ? "L" : "M"}${from}Q${at(x! * half, y! * half)} ${to}`;
    })
    .join("")
    .concat("Z");
}

/** Arrow that follows the layer across the sides facing the viewer. */
function turnArrow(camera: number[], { info }: Turn) {
  const { axis, q } = info;
  const viewer: Vec = [camera[6]!, camera[7]!, camera[8]!];
  const sweep = q === 2 ? 2.5 : 1.45;
  const points: [number, number][] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    // Clockwise seen from the face is a negative rotation about its axis.
    const angle = (0.5 - i / steps) * sweep * Math.sign(q);
    const flat = add(viewer, axis, -dot(viewer, axis));
    const length = Math.hypot(...flat);
    const direction = transform(axisRotation(axis, angle), [
      flat[0] / length,
      flat[1] / length,
      flat[2] / length,
    ]);
    const reach = 1.56 / Math.max(...direction.map(Math.abs));
    points.push(
      project(transform(camera, add(axis, direction, Math.min(reach, 1.98)))),
    );
  }
  const [tipX, tipY] = points.at(-1)!;
  const [backX, backY] = points.at(-5)!;
  const length = Math.hypot(tipX - backX, tipY - backY);
  const [dx, dy] = [(tipX - backX) / length, (tipY - backY) / length];
  const head = (along: number, across: number) =>
    format([tipX + dx * along - dy * across, tipY + dy * along + dx * across]);
  return {
    line: "M" + points.slice(0, -2).map(format).join("L"),
    head: `M${head(0.1, 0)}L${head(-0.09, 0.11)}L${head(-0.09, -0.11)}Z`,
  };
}

function drawing(
  playable: PlayableCase,
  index: number,
  view: View,
  arrow: boolean,
) {
  const camera = viewMatrix(view);
  const squares: { key: string; plate: string; cap: string; color: string }[] =
    [];
  posesAt(playable, index).forEach(({ r, t }, piece) => {
    const home = playable.boundaries[index]![piece]!.home;
    for (const [face, side] of Object.entries(FACES) as [Face, Vec][]) {
      if (dot(home, side) !== 1) continue;
      const normal = transform(r, side).map(Math.round) as unknown as Vec;
      const center = add(t, normal, 0.5);
      const seen = transform(camera, center);
      const toCamera: Vec = [-seen[0], -seen[1], DISTANCE - seen[2]];
      if (dot(transform(camera, normal), toCamera) <= 0) continue;
      squares.push({
        key: `${piece}${face}`,
        plate: roundedSquare(camera, center, normal, PLATE),
        cap: roundedSquare(camera, center, normal, STICKER),
        color: COLORS[face],
      });
    }
  });
  const turn = playable.turns[index];
  return { squares, arrow: arrow && turn ? turnArrow(camera, turn) : null };
}

export function CubeDiagram({
  playable,
  index,
  arrow = false,
  label,
  view = DEFAULT_VIEW,
}: {
  playable: PlayableCase;
  index: number;
  arrow?: boolean;
  /** Omit when nearby text already describes the state. */
  label?: string;
  view?: View;
}) {
  const picture = useMemo(
    () => drawing(playable, index, view, arrow),
    [playable, index, view, arrow],
  );
  return (
    <svg
      className="learn-diagram"
      viewBox={`${-SIZE} ${-SIZE} ${SIZE * 2} ${SIZE * 2}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-index={index}
    >
      <g fill={BODY} stroke={BODY} strokeWidth="2" strokeLinejoin="round">
        {picture.squares.map(({ key, plate }) => (
          <path key={key} d={plate} />
        ))}
      </g>
      {picture.squares.map(({ key, cap, color }) => (
        <path key={key} d={cap} fill={color} />
      ))}
      {picture.arrow && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <g stroke="#fff" fill="#fff">
            <path d={picture.arrow.line} fill="none" strokeWidth="13" />
            <path d={picture.arrow.head} strokeWidth="6" />
          </g>
          <path
            d={picture.arrow.line}
            fill="none"
            stroke={BODY}
            strokeWidth="6.5"
          />
          <path d={picture.arrow.head} fill={BODY} />
        </g>
      )}
    </svg>
  );
}
