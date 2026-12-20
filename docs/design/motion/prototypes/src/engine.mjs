// Tiny motion runtime for the gallery. Every animation reads time from one
// requestAnimationFrame loop, so speed, reduced motion and recordings stay in step.
import { easing as E, spring as S } from "./tokens.mjs"

export const settings = { speed: 1, reduced: false, lowPower: false }
const listeners = new Set()
export const onSettings = fn => (listeners.add(fn), () => listeners.delete(fn))
export function setSetting(k, v) { settings[k] = v; for (const f of listeners) f(settings) }

const subs = new Set()
let raf = 0, last = null
export function onFrame(fn) { subs.add(fn); kick(); return () => subs.delete(fn) }
// ?virtual drives time by hand, for frame-exact recordings: window.__motionStep(ms).
const virtual = typeof location !== "undefined" && new URLSearchParams(location.search).has("virtual")
function kick() { if (!virtual && !raf) raf = requestAnimationFrame(loop) }
function step(ms) { const sdt = ms * settings.speed; for (const f of [...subs]) if (f(sdt, 0) === false) subs.delete(f) }
if (virtual) window.__motionStep = async (ms, sub = 8) => { for (let t = 0; t < ms; t += sub) { step(Math.min(sub, ms - t)); await new Promise(r => setTimeout(r, 0)) } }
function loop(now) {
  raf = 0
  const dt = last == null ? 16 : Math.min(64, Math.max(0, now - last))
  last = now
  const sdt = dt * settings.speed
  for (const f of [...subs]) if (f(sdt, now) === false) subs.delete(f)
  if (subs.size) kick(); else last = null
}

export function bezier([x1, y1, x2, y2]) {
  if (x1 === y1 && x2 === y2) return t => t
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t
  const dX = t => (3 * ax * t + 2 * bx) * t + cx
  return x => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d }
    if (t < 0 || t > 1) { let lo = 0, hi = 1; t = x; for (let i = 0; i < 24; i++) { X(t) < x ? (lo = t) : (hi = t); t = (lo + hi) / 2 } }
    return Y(t)
  }
}
export const ease = Object.fromEntries(Object.entries(E).map(([k, v]) => [k, bezier(v)]))

/** Time-based tween. Resolves when done or cancelled. */
export function tween({ from = 0, to = 1, dur = 200, ease: e = ease.standard, delay = 0, onUpdate, signal }) {
  return new Promise(resolve => {
    let t = -delay
    if (dur <= 0) { onUpdate?.(to); resolve(true); return }
    const off = onFrame(dt => {
      if (signal?.aborted) { resolve(false); return false }
      t += dt
      if (t < 0) return
      const p = Math.min(1, t / dur)
      onUpdate?.(from + (to - from) * e(p), p)
      if (p === 1) { resolve(true); return false }
    })
    signal?.addEventListener("abort", () => { off(); resolve(false) })
  })
}

/** Damped spring integrated in 1 ms steps. Interruptible: pass the current value and velocity. */
export function spring({ from = 0, to = 1, velocity = 0, preset = "gentle", stiffness, damping, onUpdate, signal, rest = 0.0015 }) {
  const k = stiffness ?? S[preset].stiffness, c = damping ?? S[preset].damping
  const span = Math.abs(to - from) || 1
  let x = from, v = velocity
  return new Promise(resolve => {
    const off = onFrame(dt => {
      if (signal?.aborted) { resolve(false); return false }
      for (let i = 0; i < Math.round(dt); i++) { const a = k * (to - x) - c * v; v += a / 1000; x += v / 1000 }
      const done = Math.abs(to - x) / span < rest && Math.abs(v) / span < 0.02
      onUpdate?.(done ? to : x, v)
      if (done) { resolve(true); return false }
    })
    signal?.addEventListener("abort", () => { off(); resolve(false) })
  })
}

export function wait(ms, signal) {
  return new Promise(resolve => {
    let t = 0
    onFrame(dt => { if (signal?.aborted) { resolve(false); return false } t += dt; if (t >= ms) { resolve(true); return false } })
  })
}

/** Duration helper: decorative motion collapses to 0 under reduced motion, functional motion to a short fade. */
export const D = (ms, kind = "decorative") => settings.reduced ? (kind === "functional" ? Math.min(ms, 150) : 0) : ms
export const reduced = () => settings.reduced
