// Pure 3×3 model shared by the WebGL view, the flat SVG fallback and the Node check.
// 26 cubies keep integer positions and sticker normals, so every state is exact.

export const FACES = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] }
const SLICE = { M: "L", E: "D", S: "F" } // slice moves turn like these faces

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]

export const parse = alg => alg.trim().split(/\s+/).filter(Boolean)
export const repeat = (alg, n) => Array.from({ length: n }, () => parse(alg)).flat()

/** Axis, layer and quarter turns for a move such as R, U', F2, M2. Clockwise is seen from the face. */
export function moveInfo(m) {
  const base = m[0]
  const face = SLICE[base] || base
  if (!FACES[face]) throw new Error("Unknown move " + m)
  return { base, face, axis: FACES[face], layer: SLICE[base] ? 0 : 1, q: m.endsWith("2") ? 2 : m.endsWith("'") ? -1 : 1 }
}
export const invert = m => (m.endsWith("2") ? m : m.endsWith("'") ? m.slice(0, -1) : m + "'")
export const inverse = moves => moves.slice().reverse().map(invert)

// One clockwise quarter turn about the outward axis a is a rotation by -90°.
const cw = (v, a) => { const c = cross(a, v), d = dot(a, v); return [-c[0] + a[0] * d, -c[1] + a[1] * d, -c[2] + a[2] * d] }
const rotate = (v, a, q) => { let r = v; for (let i = 0; i < ((q % 4) + 4) % 4; i++) r = cw(r, a); return r }

export function solved() {
  const cubies = []
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const p = [x, y, z]
    if (!x && !y && !z) continue
    cubies.push({ p, s: Object.entries(FACES).filter(([, n]) => dot(n, p) === 1).map(([f, n]) => ({ f, n })) })
  }
  return cubies
}

export function apply(state, m) {
  const { axis, layer, q } = moveInfo(m)
  for (const c of state) if (dot(c.p, axis) === layer) {
    c.p = rotate(c.p, axis, q)
    for (const s of c.s) s.n = rotate(s.n, axis, q)
  }
  return state
}
export const applyAll = (state, moves) => { for (const m of moves) apply(state, m); return state }

/** Sticker colors on a face, row by row, as seen from outside with U on top (U: B row first). */
export function face(state, f) {
  const n = FACES[f]
  const grid = Array(9)
  for (const c of state) if (dot(c.p, n) === 1) {
    const s = c.s.find(s => same(s.n, n))
    const [x, y, z] = c.p
    const [col, row] = { U: [x, z], D: [x, -z], F: [x, -y], B: [-x, -y], R: [-z, -y], L: [z, -y] }[f]
    grid[(row + 1) * 3 + col + 1] = s.f
  }
  return grid
}
/** Solved means every face shows one color, so whole-cube orientation does not matter. */
export const isSolved = state => Object.keys(FACES).every(f => new Set(face(state, f)).size === 1)

/** Small deterministic generator so loops and recordings are reproducible. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

/** Short random scramble of faces that read well from the default 3/4 view. No face repeats back to back and no axis repeats twice. */
export function scramble(n, random) {
  const faces = ["R", "U", "F", "L", "D"]
  const axisOf = f => ({ R: "x", L: "x", U: "y", D: "y", F: "z" })[f]
  const out = []
  while (out.length < n) {
    const f = faces[Math.floor(random() * faces.length)]
    const prev = out[out.length - 1]
    if (prev && axisOf(prev[0]) === axisOf(f)) continue
    const r = random()
    out.push(f + (r < 0.42 ? "" : r < 0.84 ? "'" : "2"))
  }
  return out
}

/** Loops the loader can play. Every entry returns the cube to its solved state; check-sequences.mjs proves it. */
// The signature is the Sune and its exact inverse (founder decision, 2026-12-20). The others stay in the lab for comparison.
const SUNE = "R U R' U R U2 R'"
export const SEQUENCES = {
  sune: { label: "Sune e inverso", note: "R U R′ U R U2 R′, pausa, e o inverso R U2 R′ U′ R U′ R′", build: () => { const s = parse(SUNE); return { moves: [...s, ...inverse(s)], holdAt: s.length } } },
  palindrome: { label: "Embaralha e desfaz", note: "4 movimentos aleatórios e o inverso exato", build: random => { const s = scramble(4, random); return { moves: [...s, ...inverse(s)], holdAt: s.length } } },
  suneOrder: { label: "Sune × 6", note: "R U R′ U R U2 R′ tem ordem 6", build: () => ({ moves: repeat(SUNE, 6) }) },
  sexy: { label: "R U R′ U′ × 6", note: "O gatilho mais comum do 3×3 tem ordem 6", build: () => ({ moves: repeat("R U R' U'", 6) }) },
  checker: { label: "Xadrez", note: "M2 E2 S2 forma o xadrez e repetir desfaz", build: () => ({ moves: repeat("M2 E2 S2", 2), holdAt: 3 }) },
}

/** A scramble whose inverse is played in proportion to real progress (upload, sync). */
export function progressPair(n, seed = 7) {
  const s = scramble(n, rng(seed))
  return { scramble: s, solution: inverse(s) }
}
