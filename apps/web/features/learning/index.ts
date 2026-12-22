// Public surface for WEB5. The renderer is reachable only through the lesson
// screen's dynamic import.
export { LessonScreen } from "./lesson-screen.tsx";
export type { LessonScreenProps } from "./lesson-screen.tsx";
export { CubeDiagram } from "./cube-diagram.tsx";
export { LessonError, prepareCase, prepareLesson } from "./case.ts";
export type { PlayableCase } from "./case.ts";
export type {
  DrillIntent,
  Lesson,
  LessonAccess,
  LessonCase,
  LessonLocale,
  LessonRequest,
  LessonSource,
  LessonText,
  PracticeIntent,
  RegularIntent,
} from "./contract.ts";
