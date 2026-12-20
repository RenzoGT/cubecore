// Renderer-independent timeline for the cube loader. Every renderer (CSS 3D,
// WebGL, flat SVG) draws the frame this director produces, so loops, early
// exits, progress and the error jam behave identically and can be tested in
// Node with a controlled clock.
import type { CubeState, Move, MoveInfo } from "./cube-model.ts";
import {
  apply,
  inverse,
  isSolved,
  moveInfo,
  solved,
  suneLoop,
} from "./cube-model.ts";
import { ease, SpringValue } from "./easing.ts";
import type { Tempo } from "./tokens.ts";
import { cube as C, spring, tempo as tempos } from "./tokens.ts";

type Item =
  | { kind: "move"; move: Move; scale: number; loop: boolean; done?: () => void }
  | { kind: "hold"; ms: number; done?: () => void };
type Active = {
  move: Move;
  info: MoveInfo;
  t: number;
  dur: number;
  scale: number;
  loop: boolean;
  /** Set when an early exit turns this partial move back instead of finishing it. */
  reverseFrom?: number;
  done?: () => void;
};
type Jam = { info: MoveInfo; t: number; back?: SpringValue; done: () => void };

export type CubeFrame = {
  state: CubeState;
  /** The layer in motion and its signed angle in radians (counter-clockwise about the axis). */
  turn: { info: MoveInfo; angle: number } | null;
  /** Camera yaw in radians added to the brand view. */
  yaw: number;
};

export type CubeEvent =
  | { type: "move"; move: Move; solved: boolean }
  | { type: "loop" }
  | { type: "idle" };

const TAU = Math.PI * 2;
const JAM_ANGLE = 0.2; // 18° of a quarter turn
const JAM_IN = 140;

export class CubeDirector {
  state: CubeState = solved();
  history: Move[] = [];
  private queue: Item[] = [];
  private active: Active | null = null;
  private gap = 0;
  private looping = false;
  private loopDone: Move[] = [];
  private fast = 1;
  private jamming: Jam | null = null;
  private manual: { info: MoveInfo; move: Move; ratio: number } | null = null;
  private finishers: (() => void)[] = [];
  private settling: { from: number; to: number; t: number; dur: number; done: () => void } | null = null;
  private listeners = new Set<(event: CubeEvent) => void>();
  orbit: boolean;
  yaw = 0;
  tempo: Tempo;

  constructor({
    orbit = false,
    tempo = "default" as Tempo,
  }: { orbit?: boolean; tempo?: Tempo } = {}) {
    this.orbit = orbit;
    this.tempo = tempo;
  }

  on(listener: (event: CubeEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private wakers = new Set<() => void>();
  /** Renderers subscribe to restart their frame loop when new work arrives. */
  onWake(waker: () => void) {
    this.wakers.add(waker);
    return () => this.wakers.delete(waker);
  }
  private wake() {
    for (const waker of this.wakers) waker();
  }
  private emit(event: CubeEvent) {
    for (const listener of this.listeners) listener(event);
  }

  get solved() {
    return isSolved(this.state);
  }
  get isLooping() {
    return this.looping;
  }
  /** True while there is anything to animate; renderers stop drawing otherwise. */
  get busy() {
    return !!(
      this.active ||
      this.queue.length ||
      this.gap > 0 ||
      this.looping ||
      this.jamming ||
      this.settling ||
      this.orbit
    );
  }
  /** Moves still to play, including the one in progress. */
  get pending() {
    return (
      (this.active ? 1 : 0) +
      this.queue.filter((item) => item.kind === "move").length
    );
  }

  durationOf(move: Move) {
    return (move.endsWith("2") ? C.half : C.quarter) / tempos[this.tempo];
  }

  /** Apply moves instantly, for a scrambled starting state. */
  jump(moves: readonly Move[]) {
    for (const move of moves) apply(this.state, move);
    this.history.push(...moves);
    this.wake();
  }

  /** Back to solved with nothing queued, for reduced motion and remounts. */
  reset() {
    this.state = solved();
    this.history = [];
    this.queue = [];
    this.active = null;
    this.gap = 0;
    this.looping = false;
    this.loopDone = [];
    this.fast = 1;
    this.jamming?.done();
    this.jamming = null;
    this.settling?.done();
    this.settling = null;
    this.yaw = 0;
    this.flushFinishers();
    this.wake();
  }

  setOrbit(orbit: boolean) {
    this.orbit = orbit;
    if (orbit) this.wake();
  }

  /**
   * Complete queued work at once: used while the cube is offscreen, hidden or
   * shown as a still poster, so callers awaiting an exit or a move never wait
   * on frames that will not be drawn. A paused loop stays paused.
   */
  drain() {
    if (this.looping) return;
    for (
      let guard = 0;
      guard < 10_000 &&
      (this.active || this.queue.length || this.gap > 0 || this.jamming || this.settling);
      guard++
    )
      this.step(1000);
  }

  play() {
    this.looping = true;
    this.wake();
  }

  /** Queue moves at normal speed (scale < 1 plays faster). Resolves when the last one lands. */
  run(moves: readonly Move[], scale = 1) {
    return new Promise<void>((resolve) => {
      if (!moves.length) return resolve();
      moves.forEach((move, index) =>
        this.queue.push({
          kind: "move",
          move,
          scale,
          loop: false,
          done: index === moves.length - 1 ? resolve : undefined,
        }),
      );
      this.wake();
    });
  }

  /**
   * Stop looping and land solved within the exit budget. The cube takes the
   * shorter way home: it finishes the loop or undoes the moves this loop has
   * made, at most half a loop, compressed into the budget.
   */
  finish(budget: number = C.exitBudget) {
    this.looping = false;
    let rest = this.queue.filter(
      (item): item is Extract<Item, { kind: "move" }> => item.kind === "move",
    );
    const active = this.active;
    let remaining = rest.reduce(
      (sum, item) => sum + this.durationOf(item.move) + C.gap,
      0,
    );
    if (rest.every((item) => item.loop) && (!active || active.loop)) {
      // Undoing costs the moves already made, plus turning back a partial move.
      const undo = this.loopDone.length + (active ? 1 : 0);
      const ahead = rest.length + (active ? 1 : 0);
      if (undo < ahead || (undo === ahead && active && !active.reverseFrom && active.t < active.dur / 2)) {
        rest = inverse(this.loopDone).map((move) => ({
          kind: "move",
          move,
          scale: 1,
          loop: true,
        }));
        remaining = rest.reduce(
          (sum, item) => sum + this.durationOf(item.move) + C.gap,
          0,
        );
        if (active && active.reverseFrom === undefined) {
          const ratio = ease.turn(Math.min(1, active.t / active.dur));
          active.reverseFrom = ratio;
          active.dur = active.t;
          active.t = 0;
        }
      }
    }
    if (active) remaining += active.dur - active.t;
    const factor = Math.max(1, remaining / Math.max(1, budget));
    for (const item of rest) item.scale = 1 / factor;
    // Callers waiting on dropped items (holds) are released now.
    for (const item of this.queue) if (!rest.includes(item as never)) item.done?.();
    this.queue = rest;
    if (this.active) {
      const left = this.active.dur - this.active.t;
      this.active.dur = this.active.t + left / factor;
      this.active.scale = 1 / factor;
    }
    this.fast = factor;
    // A hold in progress is cut short so it never eats the exit budget.
    this.gap = Math.min(this.gap, C.gap / factor);
    return new Promise<void>((resolve) => {
      this.finishers.push(resolve);
      this.maybeFinish();
      this.wake();
    });
  }

  /** Error: the layer starts to turn, catches at 18° and springs back. Nothing is committed. */
  jam(move: Move = "U") {
    return new Promise<void>((resolve) => {
      this.jamming?.done();
      this.jamming = { info: moveInfo(move), t: 0, done: resolve };
      this.wake();
    });
  }

  /** Follow a gesture: show a partial turn (0–1) without committing it. */
  pose(move: Move, ratio: number) {
    this.manual = { info: moveInfo(move), move, ratio: Math.max(0, Math.min(1.02, ratio)) };
    this.wake();
  }
  /** End a gesture pose. A committed pose becomes a real move. */
  release(commit: boolean) {
    const manual = this.manual;
    this.manual = null;
    if (manual && commit) {
      apply(this.state, manual.move);
      this.history.push(manual.move);
      this.emit({ type: "move", move: manual.move, solved: this.solved });
    }
    this.wake();
  }
  get posing() {
    return this.manual?.ratio ?? null;
  }

  /** Turn an orbiting camera back to the brand view by the shortest forward turn. */
  settle(dur: number = C.settle) {
    this.orbit = false;
    return new Promise<void>((resolve) => {
      const from = this.yaw;
      const to = Math.ceil(from / TAU - 0.02) * TAU;
      if (Math.abs(to - from) < 1e-4 || dur <= 0) {
        this.yaw = 0;
        return resolve();
      }
      this.settling?.done();
      this.settling = { from, to, t: 0, dur, done: resolve };
      this.wake();
    });
  }

  private flushFinishers() {
    const finishers = this.finishers;
    this.finishers = [];
    for (const finisher of finishers) finisher();
  }
  private maybeFinish() {
    if (
      !this.looping &&
      !this.active &&
      !this.queue.some((item) => item.kind === "move") &&
      this.finishers.length
    ) {
      this.fast = 1;
      this.gap = 0;
      this.flushFinishers();
    }
  }

  private refill() {
    const { moves, holdAt } = suneLoop();
    this.emit({ type: "loop" });
    this.loopDone = [];
    moves.forEach((move, index) => {
      if (index === holdAt) this.queue.push({ kind: "hold", ms: C.hold });
      this.queue.push({ kind: "move", move, scale: 1, loop: true });
    });
    this.queue.push({ kind: "hold", ms: C.hold });
  }

  /** Advance the timeline by dt milliseconds. */
  step(dt: number) {
    if (this.orbit) this.yaw = (this.yaw + (dt / C.orbit) * TAU) % TAU;
    if (this.settling) {
      const s = this.settling;
      s.t += dt;
      const p = Math.min(1, s.t / s.dur);
      this.yaw = s.from + (s.to - s.from) * ease.standard(p);
      if (p === 1) {
        this.yaw = 0;
        this.settling = null;
        s.done();
      }
    }
    let left = dt;
    while (left > 0) {
      if (this.active) {
        const a = this.active;
        const step = Math.min(left, a.dur - a.t);
        a.t += step;
        left -= step;
        if (a.t < a.dur) break;
        this.active = null;
        this.gap = C.gap * a.scale;
        if (a.reverseFrom === undefined) {
          apply(this.state, a.move);
          this.history.push(a.move);
          if (a.loop) this.loopDone.push(a.move);
          this.emit({ type: "move", move: a.move, solved: this.solved });
        }
        a.done?.();
        this.maybeFinish();
      } else if (this.gap > 0) {
        const step = Math.min(left, this.gap);
        this.gap -= step;
        left -= step;
      } else if (this.queue.length) {
        const next = this.queue.shift()!;
        if (next.kind === "hold") {
          this.gap = this.fast > 1 ? 0 : next.ms;
          next.done?.();
          continue;
        }
        this.active = {
          move: next.move,
          info: moveInfo(next.move),
          t: 0,
          dur: this.durationOf(next.move) * next.scale,
          scale: next.scale,
          loop: next.loop,
          done: next.done,
        };
      } else if (this.looping) {
        this.refill();
      } else break;
    }
    if (this.jamming && !this.active) {
      const j = this.jamming;
      j.t += dt;
      if (j.t > JAM_IN) {
        if (!j.back) {
          j.back = new SpringValue(JAM_ANGLE, spring.bouncy);
          j.back.to(0);
          j.back.step(j.t - JAM_IN);
        } else if (j.back.step(dt)) {
          this.jamming = null;
          j.done();
        }
      }
    }
    if (!this.busy) this.emit({ type: "idle" });
  }

  frame(): CubeFrame {
    let turn: CubeFrame["turn"] = null;
    if (this.active) {
      const a = this.active;
      const p = a.dur > 0 ? Math.min(1, a.t / a.dur) : 1;
      const ratio =
        a.reverseFrom === undefined
          ? ease.turn(p)
          : a.reverseFrom * (1 - ease.standard(p));
      turn = { info: a.info, angle: (-a.info.q * Math.PI * ratio) / 2 };
    } else if (this.manual) {
      const m = this.manual;
      turn = { info: m.info, angle: (-m.info.q * Math.PI * m.ratio) / 2 };
    } else if (this.jamming) {
      const j = this.jamming;
      const ratio = j.back
        ? j.back.value
        : JAM_ANGLE * ease.standard(Math.min(1, j.t / JAM_IN));
      turn = { info: j.info, angle: (-j.info.q * Math.PI * ratio) / 2 };
    }
    return { state: this.state, turn, yaw: this.yaw };
  }
}
