// Flat isometric 3×3 in SVG: the low-power, no-WebGL and small-size loader.
// It reads the exact same state model as the 3D view and steps one real move at a time.
import { solved, apply, face, SEQUENCES, rng, isSolved } from "./cube-core.mjs"
import { onFrame, settings, onSettings, wait } from "./engine.mjs"
import { cube as C } from "./tokens.mjs"

const COLORS = { U: "#FFC31A", R: "#007DC0", F: "#FF5E16", D: "#F7F9FF", L: "#11B86D", B: "#E21E3D" }
const K = Math.cos(Math.PI / 6), H = 0.5
const P = (x, y, z) => [(x - z) * K, (x + z) * H - y]
const NS = "http://www.w3.org/2000/svg"

function quad(corners, inset = 0.8) {
  const pts = corners.map(c => P(...c))
  const cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4
  return pts.map(([x, y]) => `${(cx + (x - cx) * inset).toFixed(3)},${(cy + (y - cy) * inset).toFixed(3)}`).join(" ")
}
const CELLS = {
  U: (c, r) => [[c - .5, 1.5, r - .5], [c + .5, 1.5, r - .5], [c + .5, 1.5, r + .5], [c - .5, 1.5, r + .5]],
  F: (c, r) => [[c - .5, -r + .5, 1.5], [c + .5, -r + .5, 1.5], [c + .5, -r - .5, 1.5], [c - .5, -r - .5, 1.5]],
  R: (c, r) => [[1.5, -r + .5, -c + .5], [1.5, -r + .5, -c - .5], [1.5, -r - .5, -c - .5], [1.5, -r - .5, -c + .5]],
}

export class FlatCube {
  constructor(host, { seq = "palindrome", seed = 5, loop = false, rate = 1.35, body = true } = {}) {
    this.o = { seq, loop, rate }
    this.random = rng(seed)
    this.state = solved()
    this.queue = []
    this.t = 0
    const svg = document.createElementNS(NS, "svg")
    svg.setAttribute("viewBox", "-2.9 -3.3 5.8 6.6")
    svg.setAttribute("aria-hidden", "true")
    svg.classList.add("flat-cube")
    if (body) {
      const hex = document.createElementNS(NS, "polygon")
      hex.setAttribute("points", [[-1.5, 1.5, -1.5], [1.5, 1.5, -1.5], [1.5, -1.5, -1.5], [1.5, -1.5, 1.5], [-1.5, -1.5, 1.5], [-1.5, 1.5, 1.5]].map(c => P(...c).join(",")).join(" "))
      hex.setAttribute("fill", "#0E1118")
      hex.setAttribute("stroke", "#0E1118")
      hex.setAttribute("stroke-width", ".22")
      hex.setAttribute("stroke-linejoin", "round")
      svg.append(hex)
    }
    this.cells = {}
    for (const f of ["U", "F", "R"]) {
      this.cells[f] = []
      for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
        const p = document.createElementNS(NS, "polygon")
        p.setAttribute("points", quad(CELLS[f](c, r)))
        p.setAttribute("stroke-width", ".11")
        p.setAttribute("stroke-linejoin", "round")
        svg.append(p)
        this.cells[f].push(p)
      }
    }
    host.append(svg)
    this.svg = svg
    this.paint()
    onSettings(() => this.wake())
    if (loop) this.wake()
  }
  paint() {
    for (const f of ["U", "F", "R"]) face(this.state, f).forEach((k, i) => { this.cells[f][i].setAttribute("fill", COLORS[k]); this.cells[f][i].setAttribute("stroke", COLORS[k]) })
  }
  step(m) { apply(this.state, m); this.paint() }
  jump(moves) { for (const m of moves) apply(this.state, m); this.paint() }
  reset() { this.state = solved(); this.queue = []; this.paint() }
  get solved() { return isSolved(this.state) }
  run(moves) { return new Promise(res => { moves.forEach((m, i) => this.queue.push({ m, res: i === moves.length - 1 ? res : null })); this.wake() }) }
  play() { this.o.loop = true; this.wake() }
  stop() { this.o.loop = false }
  set() {}
  on() { return () => {} }
  jam() { return Promise.resolve() }
  scrub() {}
  releaseScrub(commit) { if (commit) this.step("U"); return Promise.resolve() }
  hold(ms) { return wait(ms) }
  async finish() { this.o.loop = false; while (this.queue.length) { const q = this.queue.shift(); if (q.m) this.step(q.m); q.res?.(true) } this.paint() }
  wake() {
    if (this.ticking) return
    this.ticking = true
    onFrame(dt => {
      if (settings.reduced) { this.ticking = false; return false }
      this.t += dt
      const every = (C.quarter + C.gap) * this.o.rate
      while (this.t >= every) {
        this.t -= every
        if (!this.queue.length && this.o.loop) {
          const { moves } = SEQUENCES[this.o.seq].build(this.random)
          this.queue.push(...moves.map(m => ({ m })), { hold: true })
        }
        const next = this.queue.shift()
        if (next?.m) this.step(next.m)
        next?.res?.(true)
      }
      if (!this.queue.length && !this.o.loop) { this.ticking = false; return false }
    })
  }
}
