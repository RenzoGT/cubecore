import type { Bezier, SpringPreset } from "./tokens.ts";
import { easing } from "./tokens.ts";

/** Cubic-bezier timing function, solved with Newton steps and a bisection fallback. */
export function bezier([x1, y1, x2, y2]: Bezier): (x: number) => number {
  if (x1 === y1 && x2 === y2) return (t) => t;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const d = dX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (X(t) - x) / d;
    }
    if (t < 0 || t > 1) {
      let lo = 0;
      let hi = 1;
      t = x;
      for (let i = 0; i < 24; i++) {
        if (X(t) < x) lo = t;
        else hi = t;
        t = (lo + hi) / 2;
      }
    }
    return Y(t);
  };
}

export const ease = {
  standard: bezier(easing.standard),
  enter: bezier(easing.enter),
  exit: bezier(easing.exit),
  turn: bezier(easing.turn),
  linear: (t: number) => t,
};

/**
 * Damped spring state, integrated in 1 ms steps like the prototype engine.
 * Interruptible: retarget at any time and the current value and velocity carry over.
 */
export class SpringValue {
  value: number;
  velocity: number;
  target: number;
  private preset: SpringPreset;
  constructor(value: number, preset: SpringPreset, velocity = 0) {
    this.value = value;
    this.target = value;
    this.velocity = velocity;
    this.preset = preset;
  }
  to(target: number, preset = this.preset, velocity?: number) {
    this.target = target;
    this.preset = preset;
    if (velocity !== undefined) this.velocity = velocity;
  }
  jump(value: number) {
    this.value = this.target = value;
    this.velocity = 0;
  }
  /** Advance by dt milliseconds. Returns true when at rest on the target. */
  step(dt: number) {
    const { stiffness, damping } = this.preset;
    const span = Math.max(1e-6, Math.abs(this.target - this.value), 1);
    for (let i = 0; i < Math.max(1, Math.round(dt)); i++) {
      const a = stiffness * (this.target - this.value) - damping * this.velocity;
      this.velocity += a / 1000;
      this.value += this.velocity / 1000;
    }
    if (
      Math.abs(this.target - this.value) / span < 0.0015 &&
      Math.abs(this.velocity) / span < 0.02
    ) {
      this.value = this.target;
      this.velocity = 0;
      return true;
    }
    return false;
  }
  get resting() {
    return this.value === this.target && this.velocity === 0;
  }
}

/** Settle time of a spring from 0 to 1, in ms, to within 0.1%. */
export function settleTime({ stiffness, damping }: SpringPreset, velocity = 0) {
  let x = 0;
  let v = velocity;
  let t = 0;
  while (t < 3000) {
    v += (stiffness * (1 - x) - damping * v) / 1000;
    x += v / 1000;
    t++;
    if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
  }
  return t;
}

/** CSS linear() approximation of a spring and its settle time, for WAAPI and CSS. */
export function springCurve(preset: SpringPreset, points = 40) {
  const settle = settleTime(preset);
  const samples: number[] = [];
  let x = 0;
  let v = 0;
  for (let t = 0; t <= settle; t++) {
    samples.push(x);
    v += (preset.stiffness * (1 - x) - preset.damping * v) / 1000;
    x += v / 1000;
  }
  const out: number[] = [];
  for (let i = 0; i <= points; i++)
    out.push(+samples[Math.min(samples.length - 1, Math.round((settle * i) / points))]!.toFixed(4));
  out[out.length - 1] = 1;
  return { easing: `linear(${out.join(", ")})`, duration: settle };
}
