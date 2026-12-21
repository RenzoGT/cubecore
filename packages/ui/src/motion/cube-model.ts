// Exact 3×3 state model for every production cube renderer. Ported from the
// accepted prototype (docs/design/motion/prototypes/src/cube-core.mjs), with
// an integer orientation matrix per cubie so renderers can place each piece.

export type Vec = readonly [number, number, number];
export type Face = "U" | "D" | "R" | "L" | "F" | "B";
export type Move = string;

export const FACES: Record<Face, Vec> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};
const SLICE: Record<string, Face> = { M: "L", E: "D", S: "F" };

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const same = (a: Vec, b: Vec) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export const parse = (alg: string): Move[] =>
  alg.trim().split(/\s+/).filter(Boolean);

export type MoveInfo = { face: Face; axis: Vec; layer: 0 | 1; q: -1 | 1 | 2 };

/** Axis, layer and quarter turns of a move such as R, U', F2 or M2. Clockwise is seen from the face. */
export function moveInfo(move: Move): MoveInfo {
  const base = move[0] ?? "";
  const face = (SLICE[base] ?? base) as Face;
  const axis = FACES[face];
  if (!axis || move.length > 2 || (move.length === 2 && !/['2]$/.test(move)))
    throw new Error("Unknown move " + move);
  return {
    face,
    axis,
    layer: SLICE[base] ? 0 : 1,
    q: move.endsWith("2") ? 2 : move.endsWith("'") ? -1 : 1,
  };
}

export const invert = (move: Move): Move =>
  move.endsWith("2")
    ? move
    : move.endsWith("'")
      ? move.slice(0, -1)
      : move + "'";
export const inverse = (moves: readonly Move[]): Move[] =>
  moves.slice().reverse().map(invert);

// A clockwise quarter turn about the outward axis a is a rotation by -90°.
const cw = (v: Vec, a: Vec): Vec => {
  const c = cross(a, v);
  const d = dot(a, v);
  return [-c[0] + a[0] * d, -c[1] + a[1] * d, -c[2] + a[2] * d];
};
const rotate = (v: Vec, a: Vec, q: number): Vec => {
  let r = v;
  for (let i = 0; i < (((q % 4) + 4) % 4); i++) r = cw(r, a);
  return r;
};

export type Sticker = { face: Face; normal: Vec };
export type Cubie = {
  /** Position in the solved cube; identifies the piece. */
  home: Vec;
  /** Current integer position. */
  position: Vec;
  /** Columns of the orientation relative to the solved cube: images of x, y and z. */
  basis: [Vec, Vec, Vec];
  stickers: Sticker[];
};
export type CubeState = Cubie[];

export function solved(): CubeState {
  const cubies: CubeState = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const home: Vec = [x, y, z];
        cubies.push({
          home,
          position: home,
          basis: [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ],
          stickers: (Object.entries(FACES) as [Face, Vec][])
            .filter(([, normal]) => dot(normal, home) === 1)
            .map(([face, normal]) => ({ face, normal })),
        });
      }
  return cubies;
}

export const inLayer = (cubie: Cubie, info: MoveInfo) =>
  dot(cubie.position, info.axis) === info.layer;

export function apply(state: CubeState, move: Move) {
  const info = moveInfo(move);
  const { axis, q } = info;
  for (const cubie of state)
    if (inLayer(cubie, info)) {
      cubie.position = rotate(cubie.position, axis, q);
      cubie.basis = cubie.basis.map((v) => rotate(v, axis, q)) as [
        Vec,
        Vec,
        Vec,
      ];
      for (const sticker of cubie.stickers)
        sticker.normal = rotate(sticker.normal, axis, q);
    }
  return state;
}
export const applyAll = (state: CubeState, moves: readonly Move[]) => {
  for (const move of moves) apply(state, move);
  return state;
};

/** Sticker faces on one side, row by row, seen from outside with U on top. */
export function face(state: CubeState, side: Face): Face[] {
  const normal = FACES[side];
  const grid: Face[] = Array(9);
  for (const cubie of state)
    if (dot(cubie.position, normal) === 1) {
      const sticker = cubie.stickers.find((s) => same(s.normal, normal));
      if (!sticker) continue;
      const [x, y, z] = cubie.position;
      const [col, row] = (
        {
          U: [x, z],
          D: [x, -z],
          F: [x, -y],
          B: [-x, -y],
          R: [-z, -y],
          L: [z, -y],
        } as const
      )[side];
      grid[(row + 1) * 3 + col + 1] = sticker.face;
    }
  return grid;
}

/** Solved means each side shows one color, whatever the whole-cube orientation. */
export const isSolved = (state: CubeState) =>
  (Object.keys(FACES) as Face[]).every(
    (side) => new Set(face(state, side)).size === 1,
  );

/** Small deterministic generator so loops and recordings are reproducible. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** Short scramble of faces that read well from the brand view. No axis repeats back to back. */
export function scramble(length: number, random: () => number): Move[] {
  const faces = ["R", "U", "F", "L", "D"] as const;
  const axisOf = { R: "x", L: "x", U: "y", D: "y", F: "z" } as const;
  const out: Move[] = [];
  while (out.length < length) {
    const next = faces[Math.floor(random() * faces.length)]!;
    const previous = out.at(-1);
    if (previous && axisOf[previous[0] as keyof typeof axisOf] === axisOf[next])
      continue;
    const r = random();
    out.push(next + (r < 0.42 ? "" : r < 0.84 ? "'" : "2"));
  }
  return out;
}

export const SUNE: readonly Move[] = parse("R U R' U R U2 R'");

/** The signature loop (founder decision, 2026-12-20): Sune, hold, exact inverse. */
export function suneLoop() {
  return { moves: [...SUNE, ...inverse(SUNE)], holdAt: SUNE.length };
}

/** A scramble whose inverse is played in proportion to confirmed progress. */
export function progressPair(length = 8, seed = 7) {
  const moves = scramble(length, rng(seed));
  return { scramble: moves, solution: inverse(moves) };
}
