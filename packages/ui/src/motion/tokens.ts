// Motion tokens accepted with the Motion Design System (docs/design/motion/tokens.md).
// The prototype source of truth is docs/design/motion/prototypes/src/tokens.mjs;
// motion.css carries the same values as custom properties.

export const duration = {
  instant: 0,
  press: 90,
  quick: 120,
  select: 180,
  dialog: 200,
  sheet: 280,
  expand: 360,
  emphasis: 520,
  celebrate: 900,
} as const;

export const exitRatio = 0.75;
/** Ceiling applied to every functional duration under reduced motion. */
export const reducedCeiling = 150;

export type Bezier = readonly [number, number, number, number];
export const easing = {
  standard: [0.2, 0, 0, 1],
  enter: [0.16, 1, 0.3, 1],
  exit: [0.4, 0, 1, 1],
  turn: [0.45, 0, 0.2, 1],
  linear: [0, 0, 1, 1],
} as const satisfies Record<string, Bezier>;

export type SpringPreset = { stiffness: number; damping: number };
export const spring = {
  snappy: { stiffness: 620, damping: 44 },
  gentle: { stiffness: 260, damping: 31 },
  bouncy: { stiffness: 420, damping: 19 },
  release: { stiffness: 380, damping: 36 },
} as const satisfies Record<string, SpringPreset>;
export type SpringName = keyof typeof spring;

export const cube = {
  quarter: 220,
  half: 330,
  gap: 60,
  hold: 320,
  orbit: 24_000,
  showAfter: 400,
  exitBudget: 250,
  settle: 360,
} as const;

export const tempo = { calm: 0.72, default: 1, fast: 1.45 } as const;
export type Tempo = keyof typeof tempo;

export const stagger = { list: 30, max: 6 } as const;

export const gesture = {
  pullThreshold: 72,
  pullResistance: 0.5,
  closeDistance: 120,
  flingVelocity: 0.8, // px per ms
  tabCommitRatio: 0.35,
  tabCommitVelocity: 0.5, // 500 px/s
  directionLock: 8,
  reactionHold: 350,
  doubleTapWindow: 300,
} as const;
