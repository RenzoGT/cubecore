import type { Locale } from "../../lib/i18n.ts";

const en = {
  paths: "Learning paths",
  empty: "There are no published learning paths yet.",
  unavailable: "Path unavailable",
  missing: "This path or step could not be found.",
  loading: "Loading learning paths",
  failed: "Learning paths could not be loaded. Try again.",
  back: "Back to paths",
  backToPath: "Back to path",
  progress: "My progress",
  private: "Only you can see this progress.",
  completed: "Path complete",
  done: "Done",
  undo: "Undo completion",
  markDone: "Mark step as done",
  next: "Next step",
  resume: "Continue lesson",
  resumeTitle: "Continue where you left off",
  reviewPath: "View path",
  withdrawn: "Lesson withdrawn",
  withdrawnDetail: "This lesson was taken down. Your progress is still saved.",
  changed:
    "This lesson was updated. You’re starting at the beginning of the current revision.",
  positionUpdated:
    "Your saved position changed on another device. Select Save position to save this step again.",
  save: "Save position",
  saving: "Saving progress…",
  saved: "Progress saved.",
  retry: "Retry pending save",
  discard: "Discard pending save",
  offline:
    "Reconnect to save. The pending change stays in memory while Learn is open.",
  uncertain:
    "We couldn’t confirm the save. Retry to check it or finish saving.",
  stale:
    "Your progress changed on another device. We’re loading the latest progress.",
  "lesson-changed":
    "This lesson was updated. We’re loading the current revision.",
  removed: "This step is no longer available in the path.",
  rejected: "This change could not be saved.",
  caseMark: "Case status",
  unmarked: "Unmarked",
  learning: "Learning",
  learned: "Learned",
  savedStep: (done: number, total: number) => `${done} of ${total} moves`,
  steps: (done: number, total: number) => `${done} of ${total} steps done`,
  step: (at: number, total: number) => `Step ${at} of ${total}`,
};

const pt: typeof en = {
  paths: "Trilhas",
  empty: "Ainda não há trilhas publicadas.",
  unavailable: "Trilha indisponível",
  missing: "Não foi possível encontrar esta trilha ou etapa.",
  loading: "Carregando trilhas",
  failed: "Não foi possível carregar as trilhas. Tente novamente.",
  back: "Voltar às trilhas",
  backToPath: "Voltar à trilha",
  progress: "Meu progresso",
  private: "Só você pode ver este progresso.",
  completed: "Trilha concluída",
  done: "Feita",
  undo: "Desfazer conclusão",
  markDone: "Marcar etapa como feita",
  next: "Próxima etapa",
  resume: "Continuar lição",
  resumeTitle: "Continue de onde parou",
  reviewPath: "Ver trilha",
  withdrawn: "Lição retirada",
  withdrawnDetail: "Esta lição saiu do ar. Seu progresso continua salvo.",
  changed:
    "Esta lição foi atualizada. Você vai começar do início da revisão atual.",
  positionUpdated:
    "Sua posição salva mudou em outro aparelho. Selecione Salvar posição para salvar esta etapa novamente.",
  save: "Salvar posição",
  saving: "Salvando progresso…",
  saved: "Progresso salvo.",
  retry: "Tentar salvar novamente",
  discard: "Descartar alteração pendente",
  offline:
    "Reconecte-se para salvar. A alteração pendente fica na memória enquanto Aprender estiver aberto.",
  uncertain:
    "Não conseguimos confirmar a alteração. Tente novamente para consultar ou concluir o salvamento.",
  stale:
    "Seu progresso mudou em outro aparelho. Estamos carregando o mais recente.",
  "lesson-changed":
    "Esta lição foi atualizada. Estamos carregando a revisão atual.",
  removed: "Esta etapa não está mais disponível na trilha.",
  rejected: "Não foi possível salvar esta alteração.",
  caseMark: "Status do caso",
  unmarked: "Sem marcação",
  learning: "Aprendendo",
  learned: "Aprendido",
  savedStep: (done, total) => `${done} de ${total} movimentos`,
  steps: (done, total) => `${done} de ${total} etapas feitas`,
  step: (at, total) => `Etapa ${at} de ${total}`,
};

export const pathCopy = (locale: Locale) => (locale === "pt-BR" ? pt : en);
