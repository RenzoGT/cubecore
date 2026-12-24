import type { Locale } from "../../lib/i18n.ts";
import { learningCopy } from "./copy.ts";
import type { LearnCategory } from "./generated/catalog.ts";

const pt = {
  paths: "Trilhas",
  algorithms: "Algoritmos",
  pathsTitle: "Trilhas indisponíveis",
  pathsDetail:
    "As trilhas guiadas ainda não estão disponíveis. Consulte os casos na biblioteca de algoritmos.",
  search: "Nome, número do caso ou algoritmo",
  searchAction: "Buscar",
  category: "Categoria",
  all: "Todas",
  categories: {
    BEGINNER: "Iniciante",
    CROSS: "Cruz",
    F2L: "F2L",
    OLL: "OLL",
    PLL: "PLL",
  } satisfies Record<LearnCategory, string>,
  empty: "Nenhum caso encontrado",
  emptyDetail: "Tente outro termo ou selecione todas as categorias.",
  results: "Casos",
  previousPage: "Página anterior",
  nextPage: "Próxima página",
  loading: "Verificando acesso ao Aprender",
  loadingLesson: "Abrindo a aula",
  catalogLoading: "Buscando algoritmos",
  catalogFailedTitle: "Não foi possível carregar os algoritmos",
  catalogFailed: "Tente carregar a lista novamente.",
  locked: "Entre para aprender",
  lockedDetail: "Use sua conta CubeCore para abrir a biblioteca.",
  signIn: "Entrar",
  unknown: "Caso não encontrado",
  unknownDetail: "Confira o endereço ou abra outro caso na biblioteca.",
  guideDetail: "Os guias estarão disponíveis nas trilhas.",
  withdrawn: "Aula retirada",
  withdrawnDetail:
    "Esta revisão saiu do ar. Consulte os outros casos na biblioteca.",
  variant: "Variante do algoritmo",
  goal: "Objetivo",
  exact: "Resolver o cubo",
  oriented: "Orientar a última camada",
  adjust: "Ajuste antes do passo 1",
  adjustHelp:
    "Faça o ajuste uma vez, depois da preparação e antes de começar o algoritmo.",
  player: "Passo a passo",
  openPlayer: "Ver passo a passo",
  returnToCase: "Voltar ao caso",
  backToCatalog: "Voltar aos algoritmos",
  drillPending: "O treino cronometrado deste caso ainda não está disponível.",
  fingerTip: "Dica de dedo",
  changed: "A aula foi atualizada. O algoritmo volta ao início.",
  variantRemoved:
    "A variante selecionada saiu desta versão. A primeira variante disponível está selecionada.",
  caseNumber: (number: number) => `Caso ${number}`,
  revision: (date: string, revision: number) =>
    `Revisada em ${date} · Versão ${revision}`,
  stepCount: (count: number) =>
    count === 1 ? "1 movimento" : `${count} movimentos`,
};

const en: typeof pt = {
  paths: "Learning paths",
  algorithms: "Algorithms",
  pathsTitle: "Learning paths are unavailable",
  pathsDetail:
    "Guided paths are not available yet. Browse cases in the algorithm library.",
  search: "Name, case number or algorithm",
  searchAction: "Search",
  category: "Category",
  all: "All",
  categories: {
    BEGINNER: "Beginner",
    CROSS: "Cross",
    F2L: "F2L",
    OLL: "OLL",
    PLL: "PLL",
  },
  empty: "No cases found",
  emptyDetail: "Try another search or select all categories.",
  results: "Cases",
  previousPage: "Previous page",
  nextPage: "Next page",
  loading: "Checking access to Learn",
  loadingLesson: "Opening the lesson",
  catalogLoading: "Loading algorithms",
  catalogFailedTitle: "Could not load algorithms",
  catalogFailed: "Try loading the list again.",
  locked: "Sign in to Learn",
  lockedDetail: "Use your CubeCore account to open the library.",
  signIn: "Sign in",
  unknown: "Case not found",
  unknownDetail: "Check the address or open another case in the library.",
  guideDetail: "Guides will be available in learning paths.",
  withdrawn: "Lesson withdrawn",
  withdrawnDetail:
    "This revision was taken down. Browse other cases in the library.",
  variant: "Algorithm variant",
  goal: "Goal",
  exact: "Solve the cube",
  oriented: "Orient the last layer",
  adjust: "Adjustment before step 1",
  adjustHelp:
    "Do the adjustment once after the setup and before starting the algorithm.",
  player: "Step by step",
  openPlayer: "View step by step",
  returnToCase: "Back to the case",
  backToCatalog: "Back to algorithms",
  drillPending: "Timed practice for this case is unavailable.",
  fingerTip: "Finger trick",
  changed: "This lesson was updated. The algorithm restarts at the beginning.",
  variantRemoved:
    "Your selected variant is unavailable in this revision. The first available variant is selected.",
  caseNumber: (number) => `Case ${number}`,
  revision: (date, revision) => `Reviewed on ${date} · Version ${revision}`,
  stepCount: (count) => (count === 1 ? "1 move" : `${count} moves`),
};

export const catalogCopy = (locale: Locale) => ({
  ...learningCopy[locale],
  ...(locale === "pt-BR" ? pt : en),
});
