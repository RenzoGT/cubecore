import type { Locale } from "../../lib/i18n.ts";
import type { ColumnRole, CsvQuestion } from "./csv.ts";
import type { EventId, UntimedEvent } from "./events.ts";
import type { LedgerFailure } from "./ledger.ts";
import type { FileError, RejectReason } from "./model.ts";

const ptBR = {
  title: "Importar tempos",
  titles: {
    choose: "Importar tempos",
    columns: "Explique as colunas",
    review: "Confira antes de importar",
    done: "Importação concluída",
  },
  cancel: "Cancelar",
  cancelling: "Cancelando…",
  close: "Fechar",
  intro:
    "Traga seu histórico de outro timer. Você confere tudo antes de salvar.",
  local: "O arquivo é lido neste aparelho e não é enviado.",
  source: "Origem do arquivo",
  cstimer: "csTimer",
  csv: "CSV",
  chooseFile: "Escolher arquivo",
  sourceHelp: {
    cstimer:
      "Use o arquivo .txt criado pela exportação para arquivo do csTimer. Backups em nuvem ou compactados não são aceitos.",
    csv: "Uma linha por tempo, com colunas separadas por vírgula, ponto e vírgula ou tabulação. No próximo passo você diz o que cada coluna significa.",
  },
  limits: (solves: string) => `Até 16 MB e ${solves} tempos por arquivo.`,
  reading: "Lendo o arquivo…",
  notices: {
    cancelled: ["Importação cancelada", "Nada foi salvo."],
    uncertain: [
      "Importação interrompida",
      "O último salvamento ficou sem resposta. Abra o mesmo arquivo para conferir. Tempos já salvos não serão repetidos.",
    ],
    undone: [
      "Importação desfeita",
      "Os tempos desta importação foram removidos.",
    ],
    locked: [
      "Sua sessão terminou",
      "O arquivo foi fechado e nada foi salvo em outra conta. Entre de novo para continuar.",
    ],
  },
  fileProblem: "Não foi possível usar este arquivo",
  fileErrors: {
    TOO_LARGE: "O arquivo passa de 16 MB.",
    EMPTY: "O arquivo está vazio.",
    UNREADABLE: "O arquivo não pôde ser aberto. Escolha-o de novo.",
    ENCODING: "O texto não está em UTF-8.",
    BINARY: "O arquivo não é um texto simples.",
    NOT_CSTIMER:
      "O conteúdo não é uma exportação do csTimer. Se for uma planilha, escolha CSV.",
    REPEATED_SESSION:
      "A mesma sessão aparece duas vezes. Exporte de novo pelo csTimer para não perder tempos.",
    UNCLOSED_QUOTE: "Há aspas abertas que nunca se fecham.",
    NO_SOLVES: "Nenhum tempo foi encontrado.",
    TOO_MANY_SOLVES:
      "O arquivo tem mais de 100.000 tempos. Divida-o em partes.",
    TOO_MANY_GROUPS:
      "Há mais de 500 sessões. Confira se a coluna de sessão está certa.",
    PARSER: "A leitura falhou. Tente de novo.",
  } satisfies Record<FileError, string>,
  atLine: (line: number) => `Linha ${line}.`,
  readWindows: "Ler como Windows-1252 (Excel antigo)",

  delimiter: "Separador",
  delimiters: { ",": "Vírgula", ";": "Ponto e vírgula", "\t": "Tabulação" },
  columnsFound: (count: number) =>
    count === 1 ? "1 coluna encontrada" : `${count} colunas encontradas`,
  header: "Primeira linha",
  headerYes: "São títulos",
  headerNo: "Já é um tempo",
  columnsTitle: "Colunas",
  roles: {
    time: "Tempo",
    penalty: "Penalidade",
    date: "Data",
    session: "Sessão",
    event: "Modalidade",
    scramble: "Embaralhamento",
    note: "Nota",
  } satisfies Record<ColumnRole, string>,
  noColumn: "Não há",
  pickColumn: "Escolha a coluna",
  column: (index: number, label: string) =>
    label ? `${index} · ${label}` : `Coluna ${index}`,
  resultsTitle: "Tempos",
  unit: "Como os tempos estão escritos",
  units: {
    seconds: "Segundos",
    centiseconds: "Centésimos",
    milliseconds: "Milésimos",
  },
  unitHelp: {
    seconds: "Como 12.34 ou 1:02.34.",
    centiseconds: "Número inteiro: 1234 vale 12.34.",
    milliseconds: "Número inteiro: 12340 vale 12.34.",
  },
  decimal: "Separador decimal",
  decimals: { ".": "Ponto", ",": "Vírgula" },
  penalties: "Penalidades",
  penaltyModes: {
    none: "Não há",
    inline: "Junto do tempo",
    column: "Em uma coluna",
  },
  penaltyHelp: {
    none: "Um tempo com + ou DNF será recusado.",
    inline: "Aceita 12.34+, DNF e DNF(12.34).",
    column: "Aceita OK, 0, +2, 2000, DNF, -1 ou vazio.",
  },
  plusTwo: "Tempos com +2",
  plusTwoModes: { included: "Já somam os 2 s", excluded: "Sem os 2 s" },
  datesTitle: "Datas",
  dateFormat: "Formato da data",
  dateFormats: {
    iso: "2026-12-31 18:30:00",
    dmy: "31/12/2026 (dia primeiro)",
    mdy: "12/31/2026 (mês primeiro)",
    "unix-seconds": "Unix em segundos",
    "unix-milliseconds": "Unix em milissegundos",
  },
  timeZone: "Fuso horário das datas",
  timeZoneHelp: "Vale para datas sem fuso escrito no arquivo.",
  thisDevice: "deste aparelho",
  pick: "Escolha",
  example: "Exemplo",
  exampleBad: "não corresponde a esse formato",
  questions: {
    delimiter: "Escolha o separador.",
    header: "Diga o que há na primeira linha.",
    time: "Escolha a coluna do tempo.",
    sharedColumn: "A mesma coluna foi usada duas vezes.",
    unit: "Diga como os tempos estão escritos.",
    decimal: "Escolha o separador decimal.",
    penalties: "Diga onde estão as penalidades.",
    penaltyColumn: "Escolha a coluna da penalidade.",
    plusTwo: "Diga se o +2 já está somado.",
    dateFormat: "Escolha o formato da data.",
    timeZone: "Escolha o fuso horário.",
  } satisfies Record<CsvQuestion, string>,
  review: "Conferir tempos",
  backToMapping: "Mudar colunas",

  ready: (one: boolean): string =>
    one ? "tempo pronto para importar" : "tempos prontos para importar",
  counts: {
    read: "Lidos no arquivo",
    waiting: "Esperando sua escolha",
    replayed: "Já importados deste arquivo",
    similarSkipped: "Possíveis repetidos fora",
    excluded: "Fora por sua escolha",
    rejected: "Recusados",
  },
  nothingLeft: "Não há tempos novos para importar",
  allReplayed: "Todos os tempos deste arquivo já foram importados.",
  notesKept: (count: string, one: boolean) =>
    one
      ? "1 nota será guardada como privada. O texto não aparece aqui."
      : `${count} notas serão guardadas como privadas. Os textos não aparecem aqui.`,
  undated: (count: string, one: boolean) =>
    one
      ? "1 tempo sem data continuará sem data."
      : `${count} tempos sem data continuarão sem data.`,
  extras: (count: string, one: boolean) =>
    one
      ? "1 tempo tem dados extras que não serão importados."
      : `${count} tempos têm dados extras que não serão importados.`,
  metadataMissing: "O arquivo não traz os nomes das sessões.",
  unreadable: (sessions: string) =>
    `Não foi possível ler: ${sessions}. A quantidade de tempos é desconhecida.`,
  sessions: "Sessões",
  session: (number: number) => `Sessão ${number}`,
  csvGroup: (order: number) => `Grupo ${order}`,
  unnamed: "Sem nome",
  event: "Modalidade",
  eventFor: (name: string) => `Modalidade de ${name}`,
  chooseEvent: "Escolha a modalidade",
  skipSession: "Não importar",
  skipSolve: "Não importar",
  mixedSession: "Misturada: separar tempos",
  useSuggested: (event: string) => `Todos são ${event}`,
  hintSuggested: (hint: string) =>
    `Sugerida por “${hint}” no arquivo. Confira.`,
  hintSession: (hint: string) =>
    `O arquivo diz “${hint}” para a sessão inteira, não para cada tempo. Confirme ou separe.`,
  hintUnknown: (hint: string) =>
    `O arquivo diz “${hint}”, que não indica uma modalidade.`,
  hintUntimed: (event: string) =>
    `${event} ainda não pode ser importado, porque o resultado não é só um tempo.`,
  hintNone: "O arquivo não informa a modalidade.",
  sessionReplayed: "Já importada deste arquivo.",
  eventNeeded: "Escolha uma modalidade ou “Não importar”.",
  splitTitle: (name: string) => `Separar ${name}`,
  splitLeft: (count: string, one: boolean) =>
    one ? "Falta decidir 1 tempo." : `Falta decidir ${count} tempos.`,
  splitDone: "Todos os tempos têm uma escolha.",
  splitNeeded: "Escolha a modalidade dos tempos que faltam.",
  splitItems: { from: "Do item", to: "Até o item" },
  splitLines: { from: "Da linha", to: "Até a linha" },
  splitEvent: "Modalidade deste trecho",
  splitHelp:
    "Vale para os tempos do trecho que ainda não têm escolha. Você pode mudar cada tempo na lista.",
  splitApply: (count: string, one: boolean) =>
    one ? "Aplicar a 1 tempo" : `Aplicar a ${count} tempos`,
  splitClear: "Limpar escolhas",
  itemPlace: (item: number) => `item ${item}`,
  eventForSolve: (place: string, name: string) =>
    `Modalidade: ${place} de ${name}`,
  found: (count: string, one: boolean) => (one ? "1 tempo" : `${count} tempos`),
  best: "Melhor",
  firstSolves: "Ver primeiros tempos",
  noDate: "Sem data",
  hasNote: "Tem nota privada",
  similarTitle: "Possíveis repetidos",
  similarDetail:
    "Têm a mesma modalidade, o mesmo tempo e também a mesma data ou o mesmo embaralhamento de outro. Tempos apenas iguais ou com horários exatos diferentes não entram aqui.",
  similarChoice: "O que fazer com eles",
  similarSkip: "Deixar de fora",
  similarImport: "Importar também",
  similarNeeded: "Escolha o que fazer com os possíveis repetidos.",
  similarOrigin: {
    earlier: "Parecido com um tempo já salvo",
    file: "Repetido neste arquivo",
  },
  otherPenalty: "com outra penalidade",
  penaltyChanged: (count: string, one: boolean) =>
    `${one ? "1 tempo tem" : `${count} tempos têm`} penalidade diferente da que está salva. O que já está salvo não muda. Importar também cria outra cópia.`,
  importThis: "Importar",
  rejectedTitle: "Recusados",
  rejectedDetail:
    "Estes itens não serão importados. O conteúdo deles não é guardado.",
  reasons: {
    SHAPE: "Fora do formato do csTimer",
    COLUMNS: "Número de colunas diferente",
    QUOTES: "Aspas fora de lugar",
    TIME: "Tempo inválido",
    PENALTY: "Penalidade desconhecida",
    DATE: "Data inválida",
    DATE_AMBIGUOUS: "Hora repetida pela mudança de horário",
    SCRAMBLE: "Embaralhamento inválido ou longo demais",
    NOTE: "Nota inválida ou longa demais",
  } satisfies Record<RejectReason, string>,
  linePlace: (line: number) => `linha ${line}`,
  sessionPlace: (session: number, position: number) =>
    `sessão ${session}, item ${position}`,
  andMore: (count: string) => `e mais ${count}`,
  showMore: "Mostrar mais",
  confirm: (count: string, one: boolean) =>
    one ? "Importar 1 tempo" : `Importar ${count} tempos`,
  resolve: (count: string, one: boolean) =>
    one ? "Resolver 1 pendente" : `Resolver ${count} pendentes`,
  retry: "Tentar salvar de novo",
  saving: "Salvando…",
  savingDetail: (saved: string, total: string) => `${saved} de ${total}`,
  failures: {
    WRITE_FAILED: [
      "Não foi possível salvar",
      "Nada foi gravado. Tente de novo.",
    ],
    UNKNOWN: [
      "Não sabemos se os tempos foram salvos",
      "Tente de novo. Nenhum tempo será salvo duas vezes.",
    ],
    BATCH_REUSED: [
      "Não foi possível salvar",
      "Cancele e abra o arquivo de novo.",
    ],
    BATCH_UNDONE: [
      "Esta importação já foi desfeita",
      "Nada foi salvo agora. Confirme de novo para fazer outra importação.",
    ],
    LOCKED: ["Sua sessão terminou", "Entre de novo para continuar."],
  } satisfies Record<LedgerFailure, [string, string]>,
  imported: (one: boolean): string =>
    one ? "tempo importado" : "tempos importados",
  alreadyImported: (count: string, one: boolean) =>
    one
      ? "1 tempo já tinha sido importado e não foi repetido."
      : `${count} tempos já tinham sido importados e não foram repetidos.`,
  notOfficial:
    "Tempos importados são de treino. Eles não viram resultados oficiais da WCA.",
  another: "Importar outro arquivo",
  undo: "Desfazer importação",
  undoTitle: "Desfazer esta importação?",
  undoDetail:
    "Só os tempos desta importação serão removidos. Você pode importar o arquivo de novo.",
  undoConfirm: "Desfazer",
  undoCancel: "Manter tempos",
  undoFailed: "Não foi possível desfazer. Tente de novo.",
  events: {
    "333": "3×3",
    "222": "2×2",
    "444": "4×4",
    "555": "5×5",
    "666": "6×6",
    "777": "7×7",
    "333oh": "3×3 com uma mão",
    "333bf": "3×3 vendado",
    minx: "Megaminx",
    pyram: "Pyraminx",
    clock: "Clock",
    skewb: "Skewb",
    sq1: "Square-1",
    "444bf": "4×4 vendado",
    "555bf": "5×5 vendado",
  } satisfies Record<EventId, string>,
  untimed: {
    "333fm": "Menos movimentos",
    "333mbf": "Múltiplos cubos vendado",
  } satisfies Record<UntimedEvent, string>,
};

export type ImportCopy = typeof ptBR;

const en: ImportCopy = {
  title: "Import times",
  titles: {
    choose: "Import times",
    columns: "Explain the columns",
    review: "Check before importing",
    done: "Import finished",
  },
  cancel: "Cancel",
  cancelling: "Cancelling…",
  close: "Close",
  intro:
    "Bring your history from another timer. You check everything before saving.",
  local: "The file is read on this device and is not uploaded.",
  source: "File source",
  cstimer: "csTimer",
  csv: "CSV",
  chooseFile: "Choose file",
  sourceHelp: {
    cstimer:
      "Use the .txt file created by csTimer's export to file. Cloud or compressed backups are not accepted.",
    csv: "One time per line, with columns separated by comma, semicolon or tab. In the next step you say what each column means.",
  },
  limits: (solves) => `Up to 16 MB and ${solves} times per file.`,
  reading: "Reading the file…",
  notices: {
    cancelled: ["Import cancelled", "Nothing was saved."],
    uncertain: [
      "Import interrupted",
      "The last save went unanswered. Open the same file to check. Times already saved will not be repeated.",
    ],
    undone: ["Import undone", "The times from this import were removed."],
    locked: [
      "Your session ended",
      "The file was closed and nothing was saved to another account. Sign in again to continue.",
    ],
  },
  fileProblem: "This file could not be used",
  fileErrors: {
    TOO_LARGE: "The file is larger than 16 MB.",
    EMPTY: "The file is empty.",
    UNREADABLE: "The file could not be opened. Choose it again.",
    ENCODING: "The text is not UTF-8.",
    BINARY: "The file is not plain text.",
    NOT_CSTIMER:
      "The content is not a csTimer export. If it is a spreadsheet, choose CSV.",
    REPEATED_SESSION:
      "The same session appears twice. Export again from csTimer so no times are lost.",
    UNCLOSED_QUOTE: "A quotation mark is opened and never closed.",
    NO_SOLVES: "No times were found.",
    TOO_MANY_SOLVES:
      "The file has more than 100,000 times. Split it into parts.",
    TOO_MANY_GROUPS:
      "There are more than 500 sessions. Check the session column.",
    PARSER: "Reading failed. Try again.",
  },
  atLine: (line) => `Line ${line}.`,
  readWindows: "Read as Windows-1252 (older Excel)",
  delimiter: "Separator",
  delimiters: { ",": "Comma", ";": "Semicolon", "\t": "Tab" },
  columnsFound: (count) =>
    count === 1 ? "1 column found" : `${count} columns found`,
  header: "First line",
  headerYes: "Has titles",
  headerNo: "Is already a time",
  columnsTitle: "Columns",
  roles: {
    time: "Time",
    penalty: "Penalty",
    date: "Date",
    session: "Session",
    event: "Event",
    scramble: "Scramble",
    note: "Note",
  },
  noColumn: "None",
  pickColumn: "Choose the column",
  column: (index, label) => (label ? `${index} · ${label}` : `Column ${index}`),
  resultsTitle: "Times",
  unit: "How times are written",
  units: {
    seconds: "Seconds",
    centiseconds: "Hundredths",
    milliseconds: "Milliseconds",
  },
  unitHelp: {
    seconds: "Such as 12.34 or 1:02.34.",
    centiseconds: "Whole number: 1234 means 12.34.",
    milliseconds: "Whole number: 12340 means 12.34.",
  },
  decimal: "Decimal mark",
  decimals: { ".": "Point", ",": "Comma" },
  penalties: "Penalties",
  penaltyModes: {
    none: "None",
    inline: "Next to the time",
    column: "In a column",
  },
  penaltyHelp: {
    none: "A time with + or DNF will be rejected.",
    inline: "Accepts 12.34+, DNF and DNF(12.34).",
    column: "Accepts OK, 0, +2, 2000, DNF, -1 or blank.",
  },
  plusTwo: "Times with +2",
  plusTwoModes: { included: "Include the 2 s", excluded: "Without the 2 s" },
  datesTitle: "Dates",
  dateFormat: "Date format",
  dateFormats: {
    iso: "2026-12-31 18:30:00",
    dmy: "31/12/2026 (day first)",
    mdy: "12/31/2026 (month first)",
    "unix-seconds": "Unix in seconds",
    "unix-milliseconds": "Unix in milliseconds",
  },
  timeZone: "Time zone of the dates",
  timeZoneHelp: "Used for dates written without an offset in the file.",
  thisDevice: "this device",
  pick: "Choose",
  example: "Example",
  exampleBad: "does not match this format",
  questions: {
    delimiter: "Choose the separator.",
    header: "Say what the first line contains.",
    time: "Choose the time column.",
    sharedColumn: "The same column is used twice.",
    unit: "Say how times are written.",
    decimal: "Choose the decimal mark.",
    penalties: "Say where the penalties are.",
    penaltyColumn: "Choose the penalty column.",
    plusTwo: "Say whether the +2 is already added.",
    dateFormat: "Choose the date format.",
    timeZone: "Choose the time zone.",
  },
  review: "Check times",
  backToMapping: "Change columns",
  ready: (one) => (one ? "time ready to import" : "times ready to import"),
  counts: {
    read: "Read from the file",
    waiting: "Waiting for your choice",
    replayed: "Already imported from this file",
    similarSkipped: "Possible repeats left out",
    excluded: "Left out by you",
    rejected: "Rejected",
  },
  nothingLeft: "There are no new times to import",
  allReplayed: "Every time in this file was already imported.",
  notesKept: (count, one) =>
    one
      ? "1 note will be kept private. Its text is not shown here."
      : `${count} notes will be kept private. Their text is not shown here.`,
  undated: (count, one) =>
    one
      ? "1 time without a date will stay undated."
      : `${count} times without a date will stay undated.`,
  extras: (count, one) =>
    one
      ? "1 time has extra data that will not be imported."
      : `${count} times have extra data that will not be imported.`,
  metadataMissing: "The file does not include the session names.",
  unreadable: (sessions) =>
    `Could not read: ${sessions}. The number of times is unknown.`,
  sessions: "Sessions",
  session: (number) => `Session ${number}`,
  csvGroup: (order) => `Group ${order}`,
  unnamed: "Unnamed",
  event: "Event",
  eventFor: (name) => `Event for ${name}`,
  chooseEvent: "Choose the event",
  skipSession: "Do not import",
  skipSolve: "Do not import",
  mixedSession: "Mixed: separate the times",
  useSuggested: (event) => `All are ${event}`,
  hintSuggested: (hint) => `Suggested by “${hint}” in the file. Please check.`,
  hintSession: (hint) =>
    `The file says “${hint}” for the whole session, not for each time. Confirm or separate.`,
  hintUnknown: (hint) =>
    `The file says “${hint}”, which does not identify an event.`,
  hintUntimed: (event) =>
    `${event} cannot be imported yet, because its result is not just a time.`,
  hintNone: "The file does not state the event.",
  sessionReplayed: "Already imported from this file.",
  eventNeeded: "Choose an event or “Do not import”.",
  splitTitle: (name) => `Separate ${name}`,
  splitLeft: (count, one) =>
    one ? "1 time left to decide." : `${count} times left to decide.`,
  splitDone: "Every time has a choice.",
  splitNeeded: "Choose the event of the remaining times.",
  splitItems: { from: "From item", to: "To item" },
  splitLines: { from: "From line", to: "To line" },
  splitEvent: "Event for this stretch",
  splitHelp:
    "Applies to the times in the stretch that have no choice yet. You can change each time in the list.",
  splitApply: (count, one) =>
    one ? "Apply to 1 time" : `Apply to ${count} times`,
  splitClear: "Clear choices",
  itemPlace: (item) => `item ${item}`,
  eventForSolve: (place, name) => `Event: ${place} of ${name}`,
  found: (count, one) => (one ? "1 time" : `${count} times`),
  best: "Best",
  firstSolves: "See first times",
  noDate: "No date",
  hasNote: "Has a private note",
  similarTitle: "Possible repeats",
  similarDetail:
    "They share the event, the time and also the date or the scramble with another one. Times that are merely equal or have different exact start times are not listed here.",
  similarChoice: "What to do with them",
  similarSkip: "Leave out",
  similarImport: "Import too",
  similarNeeded: "Choose what to do with the possible repeats.",
  similarOrigin: {
    earlier: "Similar to a saved time",
    file: "Repeated in this file",
  },
  otherPenalty: "with another penalty",
  penaltyChanged: (count, one) =>
    `${one ? "1 time has" : `${count} times have`} a different penalty from the saved one. What is saved does not change. Importing too creates another copy.`,
  importThis: "Import",
  rejectedTitle: "Rejected",
  rejectedDetail:
    "These items will not be imported. Their content is not kept.",
  reasons: {
    SHAPE: "Not in the csTimer format",
    COLUMNS: "Different number of columns",
    QUOTES: "Misplaced quotation marks",
    TIME: "Invalid time",
    PENALTY: "Unknown penalty",
    DATE: "Invalid date",
    DATE_AMBIGUOUS: "Hour repeated by a clock change",
    SCRAMBLE: "Scramble invalid or too long",
    NOTE: "Note invalid or too long",
  },
  linePlace: (line) => `line ${line}`,
  sessionPlace: (session, position) => `session ${session}, item ${position}`,
  andMore: (count) => `and ${count} more`,
  showMore: "Show more",
  confirm: (count, one) => (one ? "Import 1 time" : `Import ${count} times`),
  resolve: (count, one) =>
    one ? "Resolve 1 pending" : `Resolve ${count} pending`,
  retry: "Try saving again",
  saving: "Saving…",
  savingDetail: (saved, total) => `${saved} of ${total}`,
  failures: {
    WRITE_FAILED: ["Could not save", "Nothing was written. Try again."],
    UNKNOWN: [
      "We do not know whether the times were saved",
      "Try again. No time will be saved twice.",
    ],
    BATCH_REUSED: ["Could not save", "Cancel and open the file again."],
    BATCH_UNDONE: [
      "This import was already undone",
      "Nothing was saved now. Confirm again to make another import.",
    ],
    LOCKED: ["Your session ended", "Sign in again to continue."],
  },
  imported: (one) => (one ? "time imported" : "times imported"),
  alreadyImported: (count, one) =>
    one
      ? "1 time had already been imported and was not repeated."
      : `${count} times had already been imported and were not repeated.`,
  notOfficial:
    "Imported times are practice. They never become official WCA results.",
  another: "Import another file",
  undo: "Undo import",
  undoTitle: "Undo this import?",
  undoDetail:
    "Only the times from this import will be removed. You can import the file again.",
  undoConfirm: "Undo",
  undoCancel: "Keep times",
  undoFailed: "Could not undo. Try again.",
  events: {
    "333": "3×3",
    "222": "2×2",
    "444": "4×4",
    "555": "5×5",
    "666": "6×6",
    "777": "7×7",
    "333oh": "3×3 one-handed",
    "333bf": "3×3 blindfolded",
    minx: "Megaminx",
    pyram: "Pyraminx",
    clock: "Clock",
    skewb: "Skewb",
    sq1: "Square-1",
    "444bf": "4×4 blindfolded",
    "555bf": "5×5 blindfolded",
  },
  untimed: { "333fm": "Fewest moves", "333mbf": "Multi-blind" },
};

export const importCopy: Record<Locale, ImportCopy> = { "pt-BR": ptBR, en };
