import { completeMapping, draftFor, openQuestions } from "./csv.ts";
import type { CsvDraft, CsvInspection, Delimiter } from "./csv.ts";
import { LedgerError } from "./ledger.ts";
import type { ImportLedger, ImportReceipt, LedgerFailure } from "./ledger.ts";
import { ImportError, importLimits } from "./model.ts";
import type {
  FileError,
  ImportBatch,
  ParsedFile,
  SourceFormat,
} from "./model.ts";
import type { ImportParser } from "./parser.ts";
import { buildPlan, remap, toBatch } from "./plan.ts";
import type {
  Decisions,
  ImportPlan,
  KnownSolves,
  SessionEvent,
  SolveEvent,
} from "./plan.ts";
import type { Encoding } from "./text.ts";

export type ImportNotice =
  /** Closed before saving. Nothing was written. */
  | "cancelled"
  /** Closed after a save without an answer. It may have been written. */
  | "uncertain"
  | "undone"
  | "locked";

type Problem = { code: FileError; line: number | null };

export type ImportState = {
  step: "choose" | "columns" | "review" | "done";
  busy: "reading" | "saving" | "cancelling" | "undoing" | null;
  format: SourceFormat;
  fileName: string | null;
  problem: Problem | null;
  notice: ImportNotice | null;
  csv: {
    encoding: Encoding;
    inspection: CsvInspection | null;
    draft: CsvDraft;
  } | null;
  parsed: ParsedFile | null;
  plan: ImportPlan | null;
  decisions: Decisions;
  /** Set once the member tried to go on, to point at what is missing. */
  checked: boolean;
  saved: number;
  failure: LedgerFailure | null;
  /** A save went unanswered. The plan is frozen until it is repeated. */
  uncertain: boolean;
  receipt: ImportReceipt | null;
};

const noDecisions = (): Decisions => ({
  events: {},
  rows: new Map(),
  similar: null,
  exceptions: new Set(),
});

const initial = (format: SourceFormat): ImportState => ({
  step: "choose",
  busy: null,
  format,
  fileName: null,
  problem: null,
  notice: null,
  csv: null,
  parsed: null,
  plan: null,
  decisions: noDecisions(),
  checked: false,
  saved: 0,
  failure: null,
  uncertain: false,
  receipt: null,
});

export type ImportSource = Pick<File, "name" | "size" | "arrayBuffer">;
export type ImportController = ReturnType<typeof createImportController>;

/**
 * Drives one member's import from file to receipt. Create one per login and
 * dispose of it on sign-out: the ledger it holds belongs to that login.
 */
export function createImportController(services: {
  parser: ImportParser;
  ledger: ImportLedger;
}) {
  const { parser, ledger } = services;
  const listeners = new Set<() => void>();
  let state = initial("cstimer");
  let bytes: ArrayBuffer | null = null;
  let known: KnownSolves | null = null;
  let batch: ImportBatch | null = null;
  let disposed = false;
  let current = new AbortController();

  function set(patch: Partial<ImportState>) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  /** Forgets the file and everything derived from it. */
  function clear(notice: ImportNotice | null = null) {
    current.abort();
    bytes = null;
    known = null;
    batch = null;
    set({ ...initial(state.format), notice });
  }

  /** Runs one cancellable step. Its result is dropped once another begins. */
  async function run(
    work: (signal: AbortSignal) => Promise<Partial<ImportState>>,
  ) {
    current.abort();
    current = new AbortController();
    const { signal } = current;
    set({ busy: "reading", problem: null, notice: null });
    try {
      const patch = await work(signal);
      if (!signal.aborted) set({ ...patch, busy: null });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof LedgerError && error.code === "LOCKED")
        return clear("locked");
      const { code, line } =
        error instanceof ImportError
          ? error
          : { code: "PARSER" as const, line: null };
      set({ busy: null, problem: { code, line } });
    }
  }

  async function review(
    parsed: ParsedFile,
    signal: AbortSignal,
  ): Promise<Partial<ImportState>> {
    const facts = await ledger.known(parsed.digest, parsed.solves);
    // Another file may be open by now. Its facts must not be replaced.
    signal.throwIfAborted();
    const decisions: Decisions = {
      ...noDecisions(),
      // A CSV states the event on every line. csTimer states one scramble type
      // per session, which says nothing about a session that mixes events.
      events: Object.fromEntries(
        parsed.groups.map(({ key, suggested }) => [
          key,
          parsed.format === "csv" ? suggested : null,
        ]),
      ),
    };
    known = facts;
    return {
      step: "review",
      parsed,
      decisions,
      plan: buildPlan(parsed, facts, decisions),
      checked: false,
      failure: null,
    };
  }

  async function inspect(encoding: Encoding, signal: AbortSignal) {
    const inspection = await parser(
      { task: "inspect", bytes: bytes!, encoding },
      signal,
    );
    return {
      step: "columns" as const,
      checked: false,
      csv: { encoding, inspection, draft: draftFor(inspection) },
    };
  }

  const open = (file: ImportSource) => {
    const { format } = state;
    clear();
    set({ fileName: file.name });
    return run(async (signal) => {
      if (file.size > importLimits.bytes) throw new ImportError("TOO_LARGE");
      let contents: ArrayBuffer;
      try {
        contents = await file.arrayBuffer();
      } catch {
        throw new ImportError("UNREADABLE");
      }
      signal.throwIfAborted();
      bytes = contents;
      return format === "csv"
        ? inspect("utf-8", signal)
        : review(await parser({ task: "cstimer", bytes }, signal), signal);
    });
  };

  function decide(patch: Partial<Decisions>) {
    const { parsed, plan, decisions: previous } = state;
    if (!parsed || !plan || !known || state.busy) return;
    // A changed plan is a new batch, which an unanswered save cannot become.
    if (state.uncertain) return;
    batch = null;
    const decisions = { ...previous, ...patch };
    set({
      ...(patch.events || patch.rows
        ? remap(parsed, known, { decisions: previous, plan }, patch)
        : { decisions, plan: buildPlan(parsed, known, decisions) }),
      failure: null,
    });
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    chooseFormat(format: SourceFormat) {
      if (state.step === "choose" && !state.busy)
        set({ format, problem: null, notice: null });
    },
    open,

    /** Retries an undecodable CSV with the encoding the member picked. */
    async readAs(encoding: Encoding) {
      if (bytes && state.format === "csv" && !state.busy)
        await run((signal) => inspect(encoding, signal));
    },
    editMapping(patch: Partial<CsvDraft>) {
      if (state.csv && !state.busy)
        set({
          csv: { ...state.csv, draft: { ...state.csv.draft, ...patch } },
          problem: null,
        });
    },
    /** Another delimiter means other columns, so their roles start over. */
    splitBy(delimiter: Delimiter) {
      const { csv } = state;
      if (!csv?.inspection || state.busy) return;
      const { header, columns } = draftFor(csv.inspection, delimiter);
      set({
        csv: { ...csv, draft: { ...csv.draft, delimiter, header, columns } },
        problem: null,
      });
    },
    async applyMapping() {
      const { csv } = state;
      if (!csv || !bytes || state.busy) return;
      const mapping = completeMapping(csv.draft);
      if (!mapping) return set({ checked: true });
      const job = {
        task: "csv" as const,
        bytes,
        encoding: csv.encoding,
        mapping,
      };
      await run(async (signal) => review(await parser(job, signal), signal));
    },
    openQuestions: () => (state.csv ? openQuestions(state.csv.draft) : []),
    backToMapping() {
      if (
        state.step === "review" &&
        state.csv &&
        !state.busy &&
        !state.uncertain
      ) {
        known = null;
        batch = null;
        set({
          step: "columns",
          parsed: null,
          plan: null,
          checked: false,
          failure: null,
        });
      }
    },

    setEvent(group: string, event: SessionEvent | null) {
      decide({ events: { ...state.decisions.events, [group]: event } });
    },
    /** Decides solves of a mixed session one by one. Null asks again. */
    setRows(refs: Iterable<string>, event: SolveEvent | null) {
      const rows = new Map(state.decisions.rows);
      for (const ref of refs)
        if (event) rows.set(ref, event);
        else rows.delete(ref);
      decide({ rows });
    },
    decideSimilar(similar: "import" | "skip") {
      decide({ similar, exceptions: new Set() });
    },
    toggleSimilar(ref: string) {
      const exceptions = new Set(state.decisions.exceptions);
      if (!exceptions.delete(ref)) exceptions.add(ref);
      decide({ exceptions });
    },

    /** Saves the reviewed plan, or repeats the same save after a failure. */
    async confirm() {
      const { parsed, plan } = state;
      if (!parsed || !plan || state.busy) return;
      if (plan.counts.waiting) return set({ checked: true });
      if (!plan.importing.length) return;
      batch ??= toBatch(parsed, plan);
      current = new AbortController();
      const { signal } = current;
      set({ busy: "saving", saved: 0, failure: null });
      try {
        const receipt = await ledger.commit(batch, {
          signal,
          onProgress: (saved) => {
            if (!signal.aborted) set({ saved });
          },
        });
        if (disposed) return;
        bytes = null;
        set({ busy: null, step: "done", receipt, csv: null, uncertain: false });
      } catch (error) {
        if (disposed) return;
        const code = error instanceof LedgerError ? error.code : null;
        if (code === "LOCKED") return clear("locked");
        if (signal.aborted && code !== "UNKNOWN")
          return clear(state.uncertain ? "uncertain" : "cancelled");
        // An undone batch stays undone. Confirming again is a new import.
        const undone = code === "BATCH_UNDONE";
        if (undone) batch = null;
        set({
          busy: null,
          failure: code ?? "UNKNOWN",
          uncertain:
            !undone && (state.uncertain || !code || code === "UNKNOWN"),
        });
      }
    },

    /** Leaves at any point. During a save, waits to learn what happened. */
    cancel() {
      if (state.busy === "saving") {
        set({ busy: "cancelling" });
        return current.abort();
      }
      if (state.busy === "cancelling" || state.busy === "undoing") return;
      clear(
        state.step === "done" || !state.fileName
          ? null
          : state.uncertain
            ? "uncertain"
            : "cancelled",
      );
    },
    async undo() {
      const { receipt } = state;
      if (!receipt || state.busy) return;
      set({ busy: "undoing" });
      try {
        await ledger.undo(receipt.batchId);
        if (!disposed) clear("undone");
      } catch (error) {
        if (disposed) return;
        if (error instanceof LedgerError && error.code === "LOCKED")
          return clear("locked");
        set({ busy: null });
        throw error;
      }
    },
    /** Sign-out or unmount. Drops all file content and late answers. */
    dispose() {
      disposed = true;
      clear();
      listeners.clear();
    },
  };
}
