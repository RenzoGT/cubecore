// Synthetic, reviewed-looking content for tests and the isolated preview.
// Written for this project. It is not a published lesson and never ships.
import type {
  Lesson,
  LessonCase,
  LessonLocale,
  LessonText,
} from "../../features/learning/contract.ts";

export const suneCase: LessonCase = {
  id: "333-oll-sune",
  revision: 1,
  variant: "right-hand",
  event: "333",
  puzzle: "3x3x3",
  setup: "R U2 R' U' R U' R'",
  solution: "R U R' U R U2 R'",
  goal: "exact-solved",
  orientation: { up: "U", front: "F" },
  steps: [
    [1, 3],
    [4, 7],
  ],
};

export const suneText: Record<LessonLocale, LessonText> = {
  "pt-BR": {
    locale: "pt-BR",
    category: "3×3 / OLL / Caso 27",
    title: "Sune",
    summary: "Oriente os cantos da última camada.",
    recognition:
      "A cruz amarela está pronta e só um canto tem amarelo em cima. Deixe esse canto à frente, à esquerda. O canto ao lado mostra amarelo na face da frente.",
    grip: "Amarelo em cima, laranja à frente e azul à direita.",
    steps: [
      {
        title: "Tire o par do lugar",
        body: "O par da frente, à direita, sobe para a camada de cima e vai para a esquerda.",
      },
      {
        title: "Traga o par de volta",
        body: "O par dá a volta por trás e entra de novo no lugar, já com os cantos orientados.",
      },
    ],
  },
  en: {
    locale: "en",
    category: "3×3 / OLL / Case 27",
    title: "Sune",
    summary: "Orient the last layer corners.",
    recognition:
      "The yellow cross is done and only one corner has yellow on top. Keep that corner at the front left. The corner next to it shows yellow on the front face.",
    grip: "Yellow on top, orange in front and blue on the right.",
    steps: [
      {
        title: "Take the pair out",
        body: "The front right pair rises to the top layer and moves to the left.",
      },
      {
        title: "Bring the pair back",
        body: "The pair travels around the back and returns to its slot with the corners oriented.",
      },
    ],
  },
};

export const suneLesson = (locale: LessonLocale): Lesson => ({
  ...suneCase,
  text: suneText[locale],
});
