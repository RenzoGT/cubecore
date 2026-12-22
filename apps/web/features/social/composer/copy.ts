export type ComposerLocale = "en" | "pt-BR";

const strings = {
  create: ["New post", "Novo post"],
  edit: ["Edit post", "Editar post"],
  draft: ["Private draft", "Rascunho privado"],
  list: ["Drafts", "Rascunhos"],
  draftPrivacy: [
    "Drafts are private and stay on this device.",
    "Os rascunhos são privados e ficam neste dispositivo.",
  ],
  noDrafts: ["No drafts yet.", "Nenhum rascunho por enquanto."],
  timeDraft: ["Timer draft", "Rascunho do Timer"],
  load: ["Opening draft…", "Abrindo rascunho…"],
  openAgain: ["Open again", "Abrir novamente"],
  close: ["Close composer", "Fechar editor"],
  caption: ["Caption", "Legenda"],
  captionPlaceholder: [
    "What would you like to share?",
    "O que você quer compartilhar?",
  ],
  audience: ["Who can see this", "Quem pode ver"],
  approved: ["Approved followers", "Seguidores aprovados"],
  members: ["All members", "Todos os membros"],
  feedback: ["Ask for feedback", "Pedir feedback"],
  share: ["What to share", "O que compartilhar"],
  SCRAMBLE: ["Scramble", "Embaralhamento"],
  METHOD: ["Method", "Método"],
  EQUIPMENT: ["Equipment", "Cubo"],
  AO5: ["Average of 5", "Média de 5"],
  AO12: ["Average of 12", "Média de 12"],
  time: ["Time", "Tempo"],
  event: ["Event", "Modalidade"],
  video: ["Video", "Vídeo"],
  manual: ["Manual", "Manual"],
  timer: ["Timer", "Timer"],
  addVideo: ["Add video", "Adicionar vídeo"],
  replace: ["Replace video", "Trocar vídeo"],
  limits: [
    "MP4 or WebM · up to 32 MiB and 10 minutes",
    "MP4 ou WebM · até 32 MiB e 10 minutos",
  ],
  videoRequired: [
    "A Solve badge requires an event, a result and a ready video.",
    "O selo Solve exige modalidade, resultado e vídeo pronto.",
  ],
  check: ["Check video status", "Verificar status do vídeo"],
  "needs-file": [
    "Select the video again. Its bytes were kept only while this screen was open.",
    "Selecione o vídeo novamente. O arquivo só ficou disponível enquanto esta tela estava aberta.",
  ],
  selected: ["Video selected", "Vídeo selecionado"],
  preparing: ["Preparing video…", "Preparando vídeo…"],
  uploading: ["Uploading video…", "Enviando vídeo…"],
  processing: ["Processing video…", "Processando vídeo…"],
  ready: ["Video ready", "Vídeo pronto"],
  failed: ["Video processing failed.", "Falha no processamento do vídeo."],
  expired: ["Upload expired.", "O envio expirou."],
  paused: ["Upload paused.", "Envio pausado."],
  cancelled: [
    "Upload stopped here. The video is still attached to the draft.",
    "O envio foi interrompido neste dispositivo. O vídeo continua no rascunho.",
  ],
  uploadRetry: ["Retry video", "Tentar enviar o vídeo novamente"],
  uploadCancel: ["Stop upload", "Interromper envio"],
  remove: ["Remove video", "Remover vídeo"],
  unlinkTime: ["Remove linked time", "Remover tempo vinculado"],
  removeLesson: ["Remove linked lesson", "Remover aula vinculada"],
  abandonConfirmed: [
    "Server confirmed that the previous upload ended.",
    "O servidor confirmou o encerramento do envio anterior.",
  ],
  abandonUnknown: [
    "The previous upload’s server status is unconfirmed.",
    "O estado do envio anterior no servidor ainda é desconhecido.",
  ],
  review: ["Review post", "Revisar post"],
  preview: ["Preview", "Prévia"],
  previewPrivate: [
    "Only you can see this preview",
    "Só você pode ver esta prévia",
  ],
  visibleTo: ["Visible to", "Visível para"],
  shares: ["Shared", "Compartilhado"],
  private: ["Stays private", "Fica privado"],
  privateDetails: [
    "Training notes and session history",
    "Anotações e histórico da sessão",
  ],
  none: ["None", "Nenhum"],
  noVideo: ["Time card", "Cartão de tempo"],
  excluded: ["Excluded by the server", "Excluído pelo servidor"],
  publish: ["Publish", "Publicar"],
  confirmEdit: ["Save post edit", "Salvar edição do post"],
  back: ["Back to editing", "Voltar e editar"],
  stored: ["Draft saved on this device", "Rascunho salvo neste dispositivo"],
  saving: ["Saving draft changes…", "Salvando alterações do rascunho…"],
  working: ["Working…", "Aguarde…"],
  offline: ["Waiting for connection", "Aguardando conexão"],
  waitingVideo: ["Waiting for video", "Aguardando o vídeo"],
  discard: ["Discard draft", "Descartar rascunho"],
  discardPrivate: ["Discard private draft", "Descartar rascunho privado"],
  discardQuestion: ["Discard this draft?", "Descartar este rascunho?"],
  discardHint: [
    "This removes the private draft from this device.",
    "Isso remove o rascunho privado deste dispositivo.",
  ],
  keep: ["Keep draft", "Manter rascunho"],
  discarded: ["Draft discarded", "Rascunho descartado"],
  nothing: ["Draft unavailable", "Rascunho indisponível"],
  recover: ["Check publication", "Verificar publicação"],
  pending: [
    "Publication is unconfirmed. Check again to recover the original request.",
    "A publicação ainda não foi confirmada. Verifique novamente para recuperar o pedido original.",
  ],
  published: ["Post confirmed", "Publicação confirmada"],
  deleted: [
    "The confirmed post was deleted.",
    "A publicação confirmada foi excluída.",
  ],
  refreshTime: ["Use current time data", "Usar os dados atuais do tempo"],
  refreshEdit: ["Use the latest post revision", "Usar a versão atual do post"],
  reloadDraft: [
    "Open latest saved draft",
    "Abrir o rascunho salvo mais recente",
  ],
  saveDraft: ["Retry saving draft", "Tentar salvar o rascunho novamente"],
  error: [
    "Could not complete this action. Try again.",
    "Não foi possível concluir esta ação. Tente novamente.",
  ],
} as const;

const issues: Record<string, readonly [string, string]> = {
  VIDEO_TYPE: ["Choose an MP4 or WebM video.", "Escolha um vídeo MP4 ou WebM."],
  VIDEO_SIZE: [
    "Choose a video between 1 byte and 32 MiB.",
    "Escolha um vídeo entre 1 byte e 32 MiB.",
  ],
  VIDEO_DURATION: [
    "Choose a video up to 10 minutes long.",
    "Escolha um vídeo de até 10 minutos.",
  ],
  VIDEO_METADATA: [
    "Could not read this video. Choose another file.",
    "Não foi possível ler este vídeo. Escolha outro arquivo.",
  ],
  VIDEO_RESELECT: strings["needs-file"],
  INVALID_VIDEO: [
    "The server could not read this video.",
    "O servidor não conseguiu ler este vídeo.",
  ],
  LIMIT_EXCEEDED: [
    "The video exceeds the upload limits.",
    "O vídeo ultrapassa os limites de envio.",
  ],
  PROCESSING_FAILED: strings.failed,
  PROCESSING_TIMEOUT: [
    "Processing is taking longer. Check the video again.",
    "O processamento está demorando. Verifique o vídeo novamente.",
  ],
  MEDIA_NOT_READY: [
    "Wait for the video or remove it before review.",
    "Aguarde o vídeo ou remova-o antes de revisar.",
  ],
  MEDIA_FAILED: strings.failed,
  SYNC_REQUIRED: [
    "Sync this time in the Timer before review.",
    "Sincronize este tempo no Timer antes de revisar.",
  ],
  STALE_PREVIEW: [
    "The preview expired or its data changed. Review the current post again.",
    "A prévia expirou ou os dados mudaram. Revise o post atual novamente.",
  ],
  ATTEMPT_INELIGIBLE: [
    "This time cannot be shared.",
    "Este tempo não pode ser compartilhado.",
  ],
  ATTEMPT_UNAVAILABLE: [
    "This time is unavailable.",
    "Este tempo está indisponível.",
  ],
  CONTENT_REQUIRED: [
    "Add a caption, video or time to your post.",
    "Adicione uma legenda, um vídeo ou um tempo ao post.",
  ],
  SHARE_UNAVAILABLE: [
    "Deselect unavailable fields and review again.",
    "Desmarque os campos indisponíveis e revise novamente.",
  ],
  LESSON_NOT_REVIEWED: [
    "This draft has a lesson that is unavailable for sharing.",
    "Este rascunho tem uma aula indisponível para compartilhamento.",
  ],
  DRAFT_CONFLICT: [
    "Another tab changed this draft. Open the latest saved version.",
    "Outra aba alterou este rascunho. Abra a versão salva mais recente.",
  ],
  DRAFT_NOT_FOUND: strings.nothing,
  QuotaExceededError: [
    "Device storage is full. Free some space and retry.",
    "O armazenamento está cheio. Libere espaço e tente novamente.",
  ],
  PUBLICATION_PENDING: strings.pending,
  PUBLICATION_BUSY: [
    "Another tab is checking this publication.",
    "Outra aba está verificando esta publicação.",
  ],
  IDEMPOTENCY_CONFLICT: [
    "The original request conflicts with a saved operation. You can discard this private draft.",
    "O pedido original conflita com uma operação registrada. Você pode descartar este rascunho privado.",
  ],
  RECEIPT_UNAVAILABLE: [
    "The server could not confirm the original request. The draft is kept for recovery.",
    "O servidor não confirmou o pedido original. O rascunho foi mantido para recuperação.",
  ],
  OFFLINE: strings.offline,
  UNAVAILABLE: ["This post is unavailable.", "Este post está indisponível."],
  ACCESS_LOCKED: [
    "Open CubeCore with a verified session to continue.",
    "Abra o CubeCore com uma sessão verificada para continuar.",
  ],
  RATE_LIMITED: [
    "Too many requests. Wait before trying again.",
    "Muitas solicitações. Aguarde antes de tentar novamente.",
  ],
  TRANSPORT: [
    "The connection was interrupted. Try again.",
    "A conexão foi interrompida. Tente novamente.",
  ],
};

export function copy(locale: ComposerLocale) {
  const index = locale === "pt-BR" ? 1 : 0;
  return {
    t: (key: keyof typeof strings) => strings[key][index],
    error: (code: string) => (issues[code] ?? strings.error)[index],
  };
}
