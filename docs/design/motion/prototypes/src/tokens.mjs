// Single source for the proposed motion tokens. tokens.md documents them and
// build-tokens.mjs turns them into prototypes/tokens.css and tokens.json.

export const duration = {
  instant: 0,     // state that must not wait: timer focus, inspection, keyboard actions
  press: 90,      // pressed state on touch down
  quick: 120,     // reaction feedback (frontend.md: 120 ms)
  select: 180,    // selection changes: tabs, toggles, segmented choices (frontend.md: 180 ms)
  dialog: 200,    // dialogs and menus (frontend.md: 200 ms)
  sheet: 280,     // sheets, push and pop between screens
  expand: 360,    // shared elements: full-screen video, profile, timer to composer
  emphasis: 520,  // the one moment worth noticing: new post highlight, success
  celebrate: 900, // ceiling for a personal best choreography
}

// Exit is shorter than entry: things that leave should get out of the way.
export const exitRatio = 0.75

export const easing = {
  standard: [0.2, 0, 0, 1],    // on-screen movement and size changes
  enter: [0.16, 1, 0.3, 1],    // elements arriving: fast start, long settle
  exit: [0.4, 0, 1, 1],        // elements leaving: accelerate out
  turn: [0.45, 0, 0.2, 1],     // a cube layer: finger push, then a soft stop
  linear: [0, 0, 1, 1],        // real progress only
}

// Damped springs, mass 1. Damping ratio = damping / (2 * sqrt(stiffness)).
export const spring = {
  snappy: { stiffness: 620, damping: 44 },  // tab indicator, toggles, press release. ζ ≈ 0.88
  gentle: { stiffness: 260, damping: 31 },  // sheets, cards, shared elements. ζ ≈ 0.96
  bouncy: { stiffness: 420, damping: 19 },  // small playful marks only: heart, reaction, PB chip. ζ ≈ 0.46
  release: { stiffness: 380, damping: 36 }, // gesture release, carries the finger velocity. ζ ≈ 0.92
}

export const cube = {
  quarter: 220,    // one face quarter turn, ≈ 3.5 turns per second with the gap (UI-03 asks ≈ 3)
  half: 330,       // a half turn is 1.5 × a quarter, like a real double flick
  gap: 60,         // pause between turns so each move reads
  hold: 320,       // pause at the scrambled midpoint and at solved
  orbit: 24000,    // one full turn of the slow camera orbit, ms
  showAfter: 400,  // a loader never appears for work that ends sooner
  exitBudget: 250, // ready: finish the loop within this budget, then leave
}

export const stagger = { list: 30, max: 6 } // ms between siblings, at most this many staggered

export function dampingRatio({ stiffness, damping }) { return damping / (2 * Math.sqrt(stiffness)) }

/** Simulates a spring from 0 to 1 and returns samples, settle time and overshoot. */
export function simulate({ stiffness, damping }, v0 = 0, step = 1) {
  let x = 0, v = v0, t = 0, peak = 0
  const samples = [[0, 0]]
  while (t < 3000) {
    const a = stiffness * (1 - x) - damping * v
    v += a * step / 1000
    x += v * step / 1000
    t += step
    peak = Math.max(peak, x)
    samples.push([t, x])
    if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break
  }
  return { samples, settle: t, overshoot: Math.max(0, peak - 1) }
}

/** CSS linear() approximation of a spring, for engines without a spring runtime. */
export function linearCss(s, points = 40) {
  const { samples, settle } = simulate(s)
  const out = []
  for (let i = 0; i <= points; i++) {
    const t = settle * i / points
    const x = samples[Math.min(samples.length - 1, Math.round(t))][1]
    out.push(+x.toFixed(4))
  }
  return { css: `linear(${out.join(", ")})`, duration: Math.round(settle) }
}
