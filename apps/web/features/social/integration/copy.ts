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
    "This page opens after we confirm your account online. Your drafts are kept on this device, and the Timer keeps working offline.",
  failedTabsDetail:
    "Another CubeCore tab has not confirmed that it closed the previous account. Close or reload your other CubeCore tabs. This page opens by itself after that.",
  unsupportedTitle: "Update your browser to continue",
  unsupportedDetail:
    "This browser version cannot hide your private content when you change tabs, so CubeCore does not open it here. Use Chrome or Edge 114, Firefox 125, Safari 17 or a later version. On iPhone and iPad, update the system to version 17 or later.",
  unsupportedWorkTitle: "Your saved work stays in this browser",
  unsupportedWorkDetail:
    "Any drafts and solves that have not synced are still here. Another browser or device does not have them, so update this browser if you can and do not clear its data.",
  retry: "Try again",
  signIn: "Sign in",
  heldTitle: "Drafts are hidden for now",
  heldDetail:
    "They are kept on this device and open after we confirm your account online.",
  heldSavedTitle: "Draft saved on this device",
  heldSavedDetail:
    "It includes this solve and nothing was published. It opens after we confirm your account online.",
  heldFailedTitle: "Could not save a draft",
  heldFailedDetail: "Your solve is still saved. Go back and share it again.",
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
    "Esta página abre depois que confirmarmos sua conta online. Seus rascunhos ficam neste dispositivo e o Timer continua funcionando sem conexão.",
  failedTabsDetail:
    "Outra aba do CubeCore não confirmou que fechou a conta anterior. Feche ou recarregue as outras abas do CubeCore. Depois disso, esta página abre sozinha.",
  unsupportedTitle: "Atualize o navegador para continuar",
  unsupportedDetail:
    "Esta versão do navegador não consegue ocultar seu conteúdo privado quando você troca de aba, então o CubeCore não o abre aqui. Use Chrome ou Edge 114, Firefox 125, Safari 17 ou uma versão mais recente. No iPhone e no iPad, atualize o sistema para a versão 17 ou mais recente.",
  unsupportedWorkTitle: "O que você salvou continua neste navegador",
  unsupportedWorkDetail:
    "Rascunhos e solves ainda não sincronizados, se houver, continuam aqui. Outro navegador ou dispositivo não tem esses dados. Se puder, atualize este navegador e não limpe os dados dele.",
  retry: "Tentar novamente",
  signIn: "Entrar",
  heldTitle: "Rascunhos ocultos por enquanto",
  heldDetail:
    "Eles ficam neste dispositivo e abrem depois que confirmarmos sua conta online.",
  heldSavedTitle: "Rascunho salvo neste dispositivo",
  heldSavedDetail:
    "Ele inclui este solve e nada foi publicado. Ele abre depois que confirmarmos sua conta online.",
  heldFailedTitle: "Não foi possível salvar o rascunho",
  heldFailedDetail: "Seu solve continua salvo. Volte e compartilhe de novo.",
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
