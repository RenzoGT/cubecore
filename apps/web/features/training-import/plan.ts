import { single } from "../training/scoring.ts";
import type { EventId } from "./events.ts";
import type {
  ImportBatch,
  ParsedFile,
  SourceGroup,
  SourceSolve,
} from "./model.ts";
import { SolveIndex } from "./similar.ts";
import type { Matches } from "./similar.ts";

/** What the account already holds that concerns this file. */
export type KnownSolves = {
  /** Refs of this exact file that an earlier import saved, with their event. */
  imported: ReadonlyMap<string, EventId>;
  /** Refs that resemble solves saved from another file, by saved event. */
  similar: ReadonlyMap<string, Matches>;
};

/** "skip" leaves the solve out. */
export type SolveEvent = EventId | "skip";
/** "mixed" asks for the event of each solve instead of one for the session. */
export type SessionEvent = SolveEvent | "mixed";

export type Decisions = {
  /** Event per source session, null until the member chooses. */
  events: Readonly<Record<string, SessionEvent | null>>;
  /** Event per ref, used only in the sessions marked as mixed. */
  rows: ReadonlyMap<string, SolveEvent>;
  /** Default for possible duplicates, null until the member chooses. */
  similar: "import" | "skip" | null;
  /** Refs that take the opposite of the default. */
  exceptions: ReadonlySet<string>;
};

export type SimilarSolve = {
  solve: SourceSolve;
  event: EventId;
  origin: "earlier" | "file";
  samePenalty: boolean;
  importing: boolean;
};

/** The solves of one session being imported under one event. */
export type PlanPart = {
  event: EventId;
  importing: number;
  plusTwo: number;
  dnf: number;
  /** Best result with penalties applied. */
  bestMs: number | null;
};

export type PlanGroup = SourceGroup & {
  event: SessionEvent | null;
  found: number;
  replayed: number;
  /** At most one, except in a mixed session. */
  parts: PlanPart[];
  /** In a mixed session, every solve still to import and its event. */
  rows: { solve: SourceSolve; event: SolveEvent | null }[];
  /** The first solves of the session, to check how they were read. */
  sample: SourceSolve[];
};

export type ImportPlan = {
  groups: PlanGroup[];
  importing: { solve: SourceSolve; event: EventId }[];
  similar: SimilarSolve[];
  counts: {
    read: number;
    importing: number;
    /** Saved before from this same file. */
    replayed: number;
    similarSkipped: number;
    /** Left out by the member, as a whole session or one by one. */
    excluded: number;
    rejected: number;
    /** Waiting for an event or for the decision about possible duplicates. */
    waiting: number;
    undated: number;
    notes: number;
  };
  /** Sessions where some solve still needs an event. */
  unmapped: string[];
  needsSimilarDecision: boolean;
};

/** Effective result under the training rules. The +2 is applied only here. */
export function resultOf({
  rawMs,
  penalty,
}: Pick<SourceSolve, "rawMs" | "penalty">) {
  return single({
    rawMs,
    override: penalty === "OK" ? null : penalty,
    incidents: [],
    inspectionMs: null,
    interrupted: false,
    source: "MANUAL",
    occurredAt: "",
    setup: null,
  });
}

/**
 * Sorts every solve of the file into exactly one outcome. Counts always add
 * up to the number of solves read, so nothing can disappear unnoticed.
 */
export function buildPlan(
  file: ParsedFile,
  known: KnownSolves,
  { events, rows, similar: similarDefault, exceptions }: Decisions,
): ImportPlan {
  const groups = new Map<string, PlanGroup>(
    file.groups.map((group) => [
      group.key,
      {
        ...group,
        event: events[group.key] ?? null,
        found: 0,
        replayed: 0,
        parts: [],
        rows: [],
        sample: [],
      },
    ]),
  );
  const counts: ImportPlan["counts"] = {
    read: file.read,
    importing: 0,
    replayed: 0,
    similarSkipped: 0,
    excluded: 0,
    rejected: file.rejects.length,
    waiting: 0,
    undated: 0,
    notes: 0,
  };
  const importing: ImportPlan["importing"] = [];
  const similar: SimilarSolve[] = [];
  const unmapped = new Set<string>();
  const seen = new SolveIndex();

  for (const solve of file.solves) {
    const group = groups.get(solve.group)!;
    if (group.found++ < 5) group.sample.push(solve);
    const saved = known.imported.get(solve.ref);
    if (saved) {
      counts.replayed++;
      group.replayed++;
      seen.add(solve, saved);
      continue;
    }
    let event: SolveEvent | null;
    if (group.event === "mixed") {
      event = rows.get(solve.ref) ?? null;
      group.rows.push({ solve, event });
    } else event = group.event;
    if (event === "skip") {
      counts.excluded++;
      continue;
    }
    // Without an event there is nothing to compare it with yet.
    if (!event) {
      unmapped.add(group.key);
      counts.waiting++;
      continue;
    }
    const earlier = known.similar.get(solve.ref)?.get(event);
    const match = earlier ?? seen.find(solve).get(event);
    seen.add(solve, event);
    let wanted = true;
    if (match) {
      wanted =
        similarDefault !== null &&
        (similarDefault === "import") !== exceptions.has(solve.ref);
      similar.push({
        solve,
        event,
        origin: earlier ? "earlier" : "file",
        samePenalty: match.samePenalty,
        importing: wanted,
      });
    }
    if (match && similarDefault === null) {
      counts.waiting++;
      continue;
    }
    if (!wanted) {
      counts.similarSkipped++;
      continue;
    }
    importing.push({ solve, event });
    counts.importing++;
    if (!solve.occurredAt) counts.undated++;
    if (solve.note) counts.notes++;
    let part = group.parts.find((other) => other.event === event);
    if (!part) {
      part = { event, importing: 0, plusTwo: 0, dnf: 0, bestMs: null };
      group.parts.push(part);
    }
    part.importing++;
    if (solve.penalty === "PLUS_TWO") part.plusTwo++;
    if (solve.penalty === "DNF") part.dnf++;
    const result = resultOf(solve);
    if (result !== null && (part.bestMs === null || result < part.bestMs))
      part.bestMs = result;
  }
  return {
    groups: [...groups.values()],
    importing,
    similar,
    counts,
    unmapped: [...unmapped],
    needsSimilarDecision: similar.length > 0 && similarDefault === null,
  };
}

/**
 * Decides again under another event mapping. Which solves are possible repeats
 * depends on their events. If the new mapping flags any that the member has not
 * seen, the earlier answer does not cover them and the question reopens.
 */
export function remap(
  file: ParsedFile,
  known: KnownSolves,
  previous: { decisions: Decisions; plan: ImportPlan },
  mapping: Partial<Pick<Decisions, "events" | "rows">>,
): { decisions: Decisions; plan: ImportPlan } {
  const mark = ({ solve, event }: SimilarSolve) => `${event}/${solve.ref}`;
  const answered = new Set(previous.plan.similar.map(mark));
  const draft = { ...previous.decisions, ...mapping };
  const plan = buildPlan(file, known, draft);
  if (!plan.similar.every((item) => answered.has(mark(item)))) {
    const decisions = {
      ...draft,
      similar: null,
      exceptions: new Set<string>(),
    };
    return { decisions, plan: buildPlan(file, known, decisions) };
  }
  // An exception to a repeat that is gone must not apply if it ever returns.
  const exceptions = new Set(
    plan.similar
      .map(({ solve }) => solve.ref)
      .filter((ref) => draft.exceptions.has(ref)),
  );
  return { decisions: { ...draft, exceptions }, plan };
}

/**
 * Freezes a decided plan. The batch keeps its identifiers across retries, so
 * an uncertain save can be repeated without creating a second copy.
 */
export function toBatch(
  file: ParsedFile,
  plan: ImportPlan,
  newId: () => string = () => crypto.randomUUID(),
): ImportBatch {
  if (plan.counts.waiting || !plan.importing.length)
    throw new Error("PLAN_INCOMPLETE");
  const order = new Map<string, number>();
  const solves = plan.importing.map(({ solve, event }) => {
    const sourceOrder = (order.get(solve.group) ?? 0) + 1;
    order.set(solve.group, sourceOrder);
    return { ...solve, id: newId(), event, sourceOrder };
  });
  return {
    batchId: newId(),
    format: file.format,
    digest: file.digest,
    sessions: plan.groups.flatMap(({ key, name, parts }) =>
      parts.map(({ event }) => ({ key, name, event })),
    ),
    solves,
  };
}
