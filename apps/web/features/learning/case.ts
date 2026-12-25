// Turns a lesson into verified move boundaries. Every boundary is computed
// from the setup plus a move prefix and never from the previous animation.
import {
  apply,
  applyAll,
  face,
  moveInfo,
  solved,
} from "@repo/ui/motion/cube-model";
import type { CubeState, Face, MoveInfo } from "@repo/ui/motion/cube-model";
import type { Lesson, LessonCase } from "./contract.ts";

const MOVE = /^[URFDLB][2']?$/u;
const MAX_MOVES = 40;
const MAX_NOTATION = 200;
/** Face order of the reviewed facelet fixture. */
export const FACE_ORDER = ["U", "R", "F", "D", "L", "B"] as const;

export type Turn = {
  /** Notation with a typographic prime, for display. */
  label: string;
  info: MoveInfo;
};

export type PlayableCase = {
  turns: readonly Turn[];
  /** Exact states before each move, plus the final one. Treat as read-only. */
  boundaries: readonly CubeState[];
};

export class LessonError extends Error {
  constructor(reason: string) {
    super("Invalid lesson: " + reason);
    this.name = "LessonError";
  }
}

/** Parses a flat, bounded sequence of outer face turns. Nothing is expanded. */
export function parseMoves(notation: string): string[] {
  if (notation.length > MAX_NOTATION) throw new LessonError("notation length");
  const moves = notation.trim().split(/\s+/u);
  if (moves.length > MAX_MOVES) throw new LessonError("move count");
  for (const move of moves)
    if (!MOVE.test(move)) throw new LessonError("unsupported move");
  return moves;
}

export const displayMove = (move: string) => move.replace("'", "′");
export const displayMoves = (notation: string) =>
  parseMoves(notation).map(displayMove).join(" ");

const copy = (state: CubeState): CubeState =>
  state.map((cubie) => ({
    ...cubie,
    basis: [...cubie.basis],
    stickers: cubie.stickers.map((sticker) => ({ ...sticker })),
  }));

/** Six face strings in URFDLB order, as in docs/architecture/fixtures. */
export function facelets(state: CubeState): Record<Face, string> {
  return Object.fromEntries(
    FACE_ORDER.map((side) => [side, face(state, side).join("")]),
  ) as Record<Face, string>;
}

/** Throws a LessonError when the notation is unsafe or misses its goal. */
export function prepareCase(
  source: Pick<
    LessonCase,
    "event" | "puzzle" | "setup" | "solution" | "goal" | "orientation" | "steps"
    | "adjustment" | "recognitionFacelets" | "startFacelets"
  >,
): PlayableCase {
  if (source.event !== "333" || source.puzzle !== "3x3x3")
    throw new LessonError("unsupported puzzle");
  if (source.goal !== "exact-solved" && source.goal !== "last-layer-oriented")
    throw new LessonError("unsupported goal");
  if (source.orientation.up !== "U" || source.orientation.front !== "F")
    throw new LessonError("unsupported orientation");
  const moves = parseMoves(source.solution);
  let next = 1;
  for (const [from, to] of source.steps) {
    if (from !== next || to < from) throw new LessonError("step ranges");
    next = to + 1;
  }
  if (next !== moves.length + 1) throw new LessonError("step ranges");

  const state = applyAll(solved(), parseMoves(source.setup));
  const serialized = () => Object.values(facelets(state)).join("");
  if (source.recognitionFacelets !== undefined && serialized() !== source.recognitionFacelets)
    throw new LessonError("recognition pattern");
  if (source.adjustment != null) applyAll(state, parseMoves(source.adjustment));
  if (source.startFacelets !== undefined && serialized() !== source.startFacelets)
    throw new LessonError("adjusted start pattern");
  const boundaries = [copy(state)];
  for (const move of moves) boundaries.push(copy(apply(state, move)));
  const end = facelets(state);
  for (const side of FACE_ORDER) {
    const offset = source.goal === "last-layer-oriented" && side !== "U" && side !== "D" ? 3 : 0;
    if (end[side].slice(offset) !== side.repeat(9 - offset))
      throw new LessonError("goal not reached");
  }
  return {
    turns: moves.map((move) => ({
      label: displayMove(move),
      info: moveInfo(move),
    })),
    boundaries,
  };
}

export function prepareLesson(lesson: Lesson): PlayableCase {
  if (lesson.text.steps.length !== lesson.steps.length)
    throw new LessonError("step text");
  return prepareCase(lesson);
}
