export type ShellLocale = "pt-BR" | "en";

const en = {
  navigation: "Main navigation",
  skip: "Skip to content",
  home: "Home",
  timer: "Timer",
  profile: "Profile",
  create: "New post",
  loading: "Checking access…",
  pageLoading: "Loading…",
  signedOutTitle: "Sign in to see the community",
  signedOutDetail:
    "Your feed, profile and drafts open after you sign in on this device.",
  endedTitle: "Your session ended",
  endedDetail:
    "Nothing from the previous account stays on screen. Sign in again to continue.",
  failedTitle: "Could not verify access",
  failedDetail: "Check your connection and try again.",
  failedOfflineDetail:
    "This page opens when you reconnect. The Timer keeps working offline.",
  retry: "Try again",
  signIn: "Sign in",
  offlineTitle: "You are offline",
  offlineDetail:
    "Private drafts on this device are available. The feed, profiles and publishing return when you reconnect.",
  openDrafts: "Open drafts",
  openTimer: "Open Timer",
  unavailableTitle: "This page is not available",
  unavailableDetail:
    "The link may be wrong, or the content was removed or is no longer shared with you.",
  backHome: "Go to Home",
  drafts: "Drafts",
  share: "Share",
  back: "Back",
  onlineAgain:
    "You are back online. This offline view keeps the draft private. Continue to review and publish it.",
  continueOnline: "Continue",
};

const ptBR: typeof en = {
  navigation: "Navegação principal",
  skip: "Pular para o conteúdo",
  home: "Início",
  timer: "Timer",
  profile: "Perfil",
  create: "Novo post",
  loading: "Verificando acesso…",
  pageLoading: "Carregando…",
  signedOutTitle: "Entre para ver a comunidade",
  signedOutDetail:
    "Seu feed, perfil e rascunhos abrem depois que você entrar neste dispositivo.",
  endedTitle: "Sua sessão terminou",
  endedDetail:
    "Nada da conta anterior fica na tela. Entre de novo para continuar.",
  failedTitle: "Não foi possível verificar o acesso",
  failedDetail: "Confira sua conexão e tente de novo.",
  failedOfflineDetail:
    "Esta página abre quando você se reconectar. O Timer continua funcionando sem conexão.",
  retry: "Tentar novamente",
  signIn: "Entrar",
  offlineTitle: "Você está sem conexão",
  offlineDetail:
    "Os rascunhos privados deste dispositivo estão disponíveis. Feed, perfis e publicação voltam quando você se reconectar.",
  openDrafts: "Abrir rascunhos",
  openTimer: "Abrir o Timer",
  unavailableTitle: "Esta página não está disponível",
  unavailableDetail:
    "O link pode estar errado, ou o conteúdo foi removido ou não está mais compartilhado com você.",
  backHome: "Ir para o Início",
  drafts: "Rascunhos",
  share: "Compartilhar",
  back: "Voltar",
  onlineAgain:
    "Você voltou a ter conexão. Esta tela offline mantém o rascunho privado. Continue para revisar e publicar.",
  continueOnline: "Continuar",
};

export const shellCopy = { "pt-BR": ptBR, en };
export type ShellCopy = typeof en;
