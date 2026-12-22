// Cube model used by every diagram, so drawings always match the notation next to them.
// Facelets follow docs/architecture/fixtures/sune-facelets.json: URFDLB, row-major, head-on.
const F = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const right = { U: [1, 0, 0], R: [0, 0, -1], F: [1, 0, 0], D: [1, 0, 0], L: [0, 0, 1], B: [-1, 0, 0] };
const down = { U: [0, 0, 1], R: [0, -1, 0], F: [0, -1, 0], D: [0, 0, -1], L: [0, -1, 0], B: [0, -1, 0] };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const key = (p, n) => `${p}|${n}`;
const slots = [];
for (const f of 'URFDLB') for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) slots.push({ f, i: r * 3 + c, p: add(add(F[f], right[f], c - 1), down[f], r - 1), n: F[f] });
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const turnCw = (v, ax) => add(cross(v, ax), ax, dot(v, ax)).map((x) => x + 0); // -90 degrees about ax
export const solved = () => Object.fromEntries([...'URFDLB'].map((f) => [f, f.repeat(9)]));
export function apply(state, alg) {
  let map = new Map(slots.map((s) => [key(s.p, s.n), state[s.f][s.i]]));
  for (const m of alg.trim().split(/\s+/).filter(Boolean)) {
    const ax = F[m[0]]; const n = m.includes('2') ? 2 : /['’]/.test(m) ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const next = new Map(map);
      for (const s of slots) if (dot(s.p, ax) === 1) next.set(key(turnCw(s.p, ax), turnCw(s.n, ax)), map.get(key(s.p, s.n)));
      map = next;
    }
  }
  const out = {};
  for (const s of slots) { out[s.f] ??= []; out[s.f][s.i] = map.get(key(s.p, s.n)); }
  return Object.fromEntries(Object.entries(out).map(([f, a]) => [f, a.join('')]));
}
// Brand grip: yellow up, orange front, blue right. WCA grip: white up, green front.
export const BRAND = { U: '#FFC928', F: '#FA5B1C', R: '#0077B6', D: '#FFFFFF', L: '#20A866', B: '#D3264B' };
export const WCA = { U: '#FFFFFF', F: '#20A866', R: '#D3264B', D: '#FFC928', L: '#FA5B1C', B: '#0077B6' };
const poly = (pts, fill, extra = '') => `<path fill="${fill}" stroke="${fill}" stroke-width="2.4" stroke-linejoin="round" d="M${pts.map((p) => p.map((x) => x.toFixed(1)).join(' ')).join('L')}Z"${extra}/>`;
// Isometric view of U, F and R as one SVG.
export function iso(state, size = 120, { pal = BRAND, dim = null } = {}) {
  const ux = [27.7, 16], uz = [-27.7, 16], uy = [0, 32]; const o = [100, 6];
  const at = (a, b, c) => [o[0] + a * ux[0] / 1 + b * uz[0] + c * uy[0], o[1] + a * ux[1] + b * uz[1] + c * uy[1]];
  const quad = (fn, g = 0.09) => [fn(g, g), fn(1 - g, g), fn(1 - g, 1 - g), fn(g, 1 - g)];
  let s = `<path fill="#141D27" stroke="#141D27" stroke-width="5" stroke-linejoin="round" d="M${[at(0, 0, 0), at(3, 0, 0), at(3, 0, 3), at(3, 3, 3), at(0, 3, 3), at(0, 3, 0)].map((p) => p.map((x) => x.toFixed(1)).join(' ')).join('L')}Z"/>`;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const i = r * 3 + c; const col = (f) => (dim && !dim.includes(f + i) ? '#8A98A5' : pal[state[f][i]]);
    s += poly(quad((x, y) => at(c + x, r + y, 0)), col('U'));
    s += poly(quad((x, y) => at(c + x, 3, r + y)), col('F'));
    s += poly(quad((x, y) => at(3, 3 - c - x, r + y)), col('R'));
  }
  return `<svg name="Diagrama 3D do cubo" w={${size}} h={${size}} viewBox="0 0 200 204">${s}</svg>`;
}
// Unfolded net after a scramble.
export function net(state, cell = 11, pal = WCA) {
  const g = 1.2, W = 12 * cell + 9, H = 9 * cell + 6; const pos = { U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6] };
  let s = '';
  for (const f of 'ULFRBD') for (let i = 0; i < 9; i++) {
    const [px, py] = pos[f]; const x = px * cell + (px / 3) * 3 + (i % 3) * cell, y = py * cell + (py / 3) * 3 + Math.floor(i / 3) * cell;
    s += `<rect x="${(x + g / 2).toFixed(1)}" y="${(y + g / 2).toFixed(1)}" width="${(cell - g).toFixed(1)}" height="${(cell - g).toFixed(1)}" rx="1.8" fill="${pal[state[f][i]]}" stroke="#5C6B78" stroke-width="0.7"/>`;
  }
  return `<svg name="Diagrama do embaralhamento" w={${W}} h={${H}} viewBox="0 0 ${W} ${H}">${s}</svg>`;
}
// Last-layer view from above: the U face plus the stickers that border it.
export function top(state, size = 72, { pal = BRAND, only = null } = {}) {
  const off = '#8A98A5'; const col = (l) => (only && l !== only ? off : pal[l]);
  let s = '<rect x="13" y="13" width="74" height="74" rx="7" fill="#141D27"/>';
  for (let i = 0; i < 9; i++) s += `<rect x="${15.5 + (i % 3) * 23.6}" y="${15.5 + Math.floor(i / 3) * 23.6}" width="21.8" height="21.8" rx="3.4" fill="${col(state.U[i])}"/>`;
  for (let i = 0; i < 3; i++) {
    const p = 17 + i * 23.6;
    s += `<rect x="${p}" y="90" width="18.8" height="6" rx="2.4" fill="${col(state.F[i])}"/><rect x="${p}" y="4" width="18.8" height="6" rx="2.4" fill="${col(state.B[2 - i])}"/>`;
    s += `<rect x="4" y="${p}" width="6" height="18.8" rx="2.4" fill="${col(state.L[i])}"/><rect x="90" y="${p}" width="6" height="18.8" rx="2.4" fill="${col(state.R[2 - i])}"/>`;
  }
  return `<svg name="Vista de cima" w={${size}} h={${size}} viewBox="0 0 100 100">${s}</svg>`;
}
export const inverse = (alg) => alg.trim().split(/\s+/).reverse().map((m) => (m.includes('2') ? m : /['’]/.test(m) ? m[0] : `${m}'`)).join(' ');
