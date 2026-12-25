// Lesson, access and practice types shared by the player, its host and WEB5.
import type { Locale } from "../../lib/i18n.ts";

export type LessonLocale = Locale;

/** Outcome a reviewed variant reaches from its adjusted start. */
export type LessonGoal = "exact-solved" | "last-layer-oriented";

/** One reviewed revision of a case, independent of language. */
export type LessonCase = {
  /** Opaque and stable across languages. */
  id: string;
  revision: number;
  variant: string;
  event: "333";
  puzzle: "3x3x3";
  /** Moves from a solved cube, held in `orientation`, to the start pattern. */
  setup: string;
  /** Preparation outside the numbered algorithm. */
  adjustment?: string | null;
  recognitionFacelets?: string;
  startFacelets?: string;
  solution: string;
  goal: LessonGoal;
  orientation: { up: "U"; front: "F" };
  /** Inclusive 1-based move ranges that cover the solution in order. */
  steps: readonly (readonly [number, number])[];
};

/** Editorial text for one language. Rendered as plain text only. */
export type LessonText = {
  locale: LessonLocale;
  category: string;
  title: string;
  summary: string;
  recognition: string;
  grip: string;
  /** One explanation per entry in `LessonCase.steps`. */
  steps: readonly { title: string; body: string }[];
};

export type Lesson = LessonCase & { text: LessonText };

export type LessonRequest = {
  id: string;
  revision: number;
  locale: LessonLocale;
  /** The post that opened the lesson, when there is one. */
  originPostId: string | null;
};

/**
 * Result of one access check. `gone` covers withdrawn, revoked and unknown
 * lessons alike, so the client cannot reveal which one happened.
 */
export type LessonAccess =
  | { status: "available"; lesson: Lesson; originPostId: string | null }
  | { status: "gone" }
  | { status: "offline" }
  | { status: "failed" };

export interface LessonSource {
  /** Must authorize on every call. The player never reuses an earlier grant. */
  load(request: LessonRequest, signal: AbortSignal): Promise<LessonAccess>;
}

/** Everything a dedicated drill session needs. It carries no result. */
export type DrillIntent = {
  kind: "drill";
  lessonId: string;
  revision: number;
  variant: string;
  event: "333";
  setup: string;
  orientation: { up: "U"; front: "F" };
  /** True once the learner revealed the solution on the practice brief. */
  assisted: boolean;
  /** Reauthorize before using it as a link. */
  originPostId: string | null;
};

/** Regular timing never inherits the case. The Timer generates a new scramble. */
export type RegularIntent = { kind: "regular"; event: "333" };

export type PracticeIntent = DrillIntent | RegularIntent;
