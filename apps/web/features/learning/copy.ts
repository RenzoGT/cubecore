// Interface text of the lesson. Editorial text comes with each lesson.
import type { Face, MoveInfo } from "@repo/ui/motion/cube-model";
import type { LessonLocale } from "./contract.ts";

const pt = {
  learn: "Aprender",
  back: "Voltar",
  loading: "Abrindo a aula",
  cube: "Cubo 3×3",
  cubeHelp:
    "Arraste para girar o cubo. No teclado, use as setas para mudar de movimento, Shift com as setas para girar e espaço para reproduzir.",
  dragHint: "Arraste para girar",
  turnView: "Girar a vista 90°",
  resetView: "Restaurar a vista",
  algorithm: "Algoritmo",
  step: (step: number, total: number) => `Passo ${step} de ${total}`,
  part: (part: number, total: number) => `Parte ${part} de ${total}`,
  complete: "Caso resolvido",
  oriented: "Última camada orientada",
  completeDetail: "Repita ou reveja um movimento.",
  position: "Posição no algoritmo",
  start: "Voltar ao início",
  previous: "Movimento anterior",
  next: "Próximo movimento",
  play: "Reproduzir",
  pause: "Pausar",
  replay: "Repetir",
  advance: "Avançar um movimento",
  speed: "Velocidade",
  faces: {
    U: "Face de cima",
    D: "Face de baixo",
    R: "Face direita",
    L: "Face esquerda",
    F: "Face da frente",
    B: "Face de trás",
  } satisfies Record<Face, string>,
  clockwise: "Gire 90° no sentido horário.",
  counterclockwise: "Gire 90° no sentido anti-horário.",
  half: "Gire 180°. Conta como um movimento só.",
  fallback: "O cubo 3D não está disponível. Siga os desenhos passo a passo.",
  lost: "O cubo 3D parou. Você continua no mesmo passo com os desenhos.",
  retry3d: "Tentar o 3D de novo",
  diagrams: "Ver todos os passos em desenhos",
  startPattern: "Padrão inicial",
  recognize: "Como reconhecer",
  grip: "Como segurar",
  practice: "Praticar este caso",
  practiceTitle: (title: string) => `Praticar ${title}`,
  practiceIntro:
    "Monte o caso no seu cubo e execute a solução. O treino fica separado dos seus tempos e recordes de 3×3.",
  setup: "Preparação",
  setupHelp: "Comece com o cubo resolvido, nesta posição, e faça:",
  hint: "Ver a solução",
  solution: "Solução",
  assisted: "Treino com ajuda. Ele será marcado como assistido.",
  begin: "Começar treino",
  backToLesson: "Voltar à aula",
  regular: "Treinar 3×3 normal",
  regularHelp: "Usa um embaralhamento novo no Timer.",
  origin: "Voltar à publicação",
  originGone: "A publicação que abriu esta aula não está mais disponível.",
  goneTitle: "Aula indisponível",
  gone: "Esta aula não está mais disponível para você.",
  offlineTitle: "Você está sem conexão",
  offline:
    "Precisamos confirmar seu acesso antes de abrir a aula. Tente de novo quando a conexão voltar.",
  failedTitle: "Não foi possível abrir a aula",
  failed: "Algo deu errado. Tente de novo.",
  history: (count: number) =>
    count === 1
      ? "1 treino deste caso continua salvo neste aparelho."
      : `${count} treinos deste caso continuam salvos neste aparelho.`,
  retry: "Tentar de novo",
};

export type LearningCopy = typeof pt;

const en: LearningCopy = {
  learn: "Learn",
  back: "Back",
  loading: "Opening the lesson",
  cube: "3×3 cube",
  cubeHelp:
    "Drag to turn the cube. On a keyboard, use the arrows to change moves, Shift with the arrows to turn it and Space to play.",
  dragHint: "Drag to turn",
  turnView: "Turn the view 90°",
  resetView: "Reset the view",
  algorithm: "Algorithm",
  step: (step, total) => `Step ${step} of ${total}`,
  part: (part, total) => `Part ${part} of ${total}`,
  complete: "Case solved",
  oriented: "Last layer oriented",
  completeDetail: "Replay it or review a move.",
  position: "Position in the algorithm",
  start: "Back to the start",
  previous: "Previous move",
  next: "Next move",
  play: "Play",
  pause: "Pause",
  replay: "Replay",
  advance: "Advance one move",
  speed: "Speed",
  faces: {
    U: "Top face",
    D: "Bottom face",
    R: "Right face",
    L: "Left face",
    F: "Front face",
    B: "Back face",
  },
  clockwise: "Turn it 90° clockwise.",
  counterclockwise: "Turn it 90° counterclockwise.",
  half: "Turn it 180°. It counts as a single move.",
  fallback: "The 3D cube is unavailable. Follow the step-by-step drawings.",
  lost: "The 3D cube stopped. You are still on the same step with drawings.",
  retry3d: "Try 3D again",
  diagrams: "See every step as a drawing",
  startPattern: "Start pattern",
  recognize: "How to recognize it",
  grip: "How to hold it",
  practice: "Practice this case",
  practiceTitle: (title) => `Practice ${title}`,
  practiceIntro:
    "Set up the case on your cube and execute the solution. Drills stay separate from your 3×3 times and personal bests.",
  setup: "Setup",
  setupHelp: "Start from a solved cube, held like this, and do:",
  hint: "Show the solution",
  solution: "Solution",
  assisted: "Assisted drill. It will be marked that way.",
  begin: "Start drill",
  backToLesson: "Back to the lesson",
  regular: "Regular 3×3 training",
  regularHelp: "Uses a new scramble in the Timer.",
  origin: "Back to the post",
  originGone: "The post that opened this lesson is no longer available.",
  goneTitle: "Lesson unavailable",
  gone: "This lesson is no longer available to you.",
  offlineTitle: "You are offline",
  offline:
    "We need to confirm your access before opening the lesson. Try again when you are back online.",
  failedTitle: "The lesson could not be opened",
  failed: "Something went wrong. Try again.",
  history: (count) =>
    count === 1
      ? "1 drill of this case is still saved on this device."
      : `${count} drills of this case are still saved on this device.`,
  retry: "Try again",
};

export const learningCopy: Record<LessonLocale, LearningCopy> = {
  "pt-BR": pt,
  en,
};

export function describeMove(copy: LearningCopy, info: MoveInfo) {
  return {
    face: copy.faces[info.face],
    action:
      info.q === 2
        ? copy.half
        : info.q === 1
          ? copy.clockwise
          : copy.counterclockwise,
  };
}
