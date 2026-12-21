// Flat isometric SVG cube: the economy renderer and the reduced-motion poster.
// It reads the same state model and steps one real move at a time.
import type { CubeState, Face } from "./cube-model.ts";
import { face, solved } from "./cube-model.ts";
import { BODY, COLORS } from "./pose.ts";

const K = Math.cos(Math.PI / 6);
const H = 0.5;
type P3 = [number, number, number];
const project = ([x, y, z]: P3) => [(x - z) * K, (x + z) * H - y] as const;

function quad(corners: P3[], inset = 0.8) {
  const points = corners.map(project);
  const cx = points.reduce((s, p) => s + p[0], 0) / 4;
  const cy = points.reduce((s, p) => s + p[1], 0) / 4;
  return points
    .map(
      ([x, y]) =>
        `${(cx + (x - cx) * inset).toFixed(3)},${(cy + (y - cy) * inset).toFixed(3)}`,
    )
    .join(" ");
}
// Orange on the left, blue on the right, yellow on top: the brand view.
const CELLS: Record<"U" | "F" | "R", (c: number, r: number) => P3[]> = {
  U: (c, r) => [
    [c - 0.5, 1.5, r - 0.5],
    [c + 0.5, 1.5, r - 0.5],
    [c + 0.5, 1.5, r + 0.5],
    [c - 0.5, 1.5, r + 0.5],
  ],
  F: (c, r) => [
    [c - 0.5, -r + 0.5, 1.5],
    [c + 0.5, -r + 0.5, 1.5],
    [c + 0.5, -r - 0.5, 1.5],
    [c - 0.5, -r - 0.5, 1.5],
  ],
  R: (c, r) => [
    [1.5, -r + 0.5, -c + 0.5],
    [1.5, -r + 0.5, -c - 0.5],
    [1.5, -r - 0.5, -c - 0.5],
    [1.5, -r - 0.5, -c + 0.5],
  ],
};
const HEX: P3[] = [
  [-1.5, 1.5, -1.5],
  [1.5, 1.5, -1.5],
  [1.5, -1.5, -1.5],
  [1.5, -1.5, 1.5],
  [-1.5, -1.5, 1.5],
  [-1.5, 1.5, 1.5],
];

/** Static markup for a solved (or given) state, usable on the server as a poster. */
export function flatCubeMarkup(state: CubeState = solved()) {
  const body = `<polygon points="${HEX.map((c) => project(c).join(",")).join(" ")}" fill="${BODY}" stroke="${BODY}" stroke-width=".22" stroke-linejoin="round"/>`;
  const cells = (["U", "F", "R"] as const)
    .map((side) => {
      const colors = face(state, side);
      let out = "";
      for (let r = -1; r <= 1; r++)
        for (let c = -1; c <= 1; c++) {
          const color = COLORS[colors[(r + 1) * 3 + c + 1] as Face];
          out += `<polygon data-cell="${side}" points="${quad(CELLS[side](c, r))}" fill="${color}" stroke="${color}" stroke-width=".11" stroke-linejoin="round"/>`;
        }
      return out;
    })
    .join("");
  return `<svg class="cc-cube-flat" viewBox="-2.9 -3.3 5.8 6.6" aria-hidden="true" focusable="false">${body}${cells}</svg>`;
}

export function mountFlatCube(host: HTMLElement) {
  host.innerHTML = flatCubeMarkup();
  const cells = [...host.querySelectorAll<SVGPolygonElement>("[data-cell]")];
  let key = "";
  return {
    draw(state: CubeState) {
      const colors = (["U", "F", "R"] as const).flatMap((side) => face(state, side));
      const next = colors.join("");
      if (next === key) return;
      key = next;
      colors.forEach((side, index) => {
        const cell = cells[index]!;
        cell.setAttribute("fill", COLORS[side]);
        cell.setAttribute("stroke", COLORS[side]);
      });
    },
    dispose() {
      host.replaceChildren();
    },
  };
}
