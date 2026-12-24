import { single } from "../training/scoring.ts";
import type { EventId } from "./events.ts";
import type {
  ImportBatch,
  ParsedFile,
  SourceGroup,
  SourceSolve,
} from "./model.ts";
import { SolveIndex } from "./similar.ts";
import type { Match } from "./similar.ts";

/** What the account already holds that concerns this file. */
export type KnownSolves = {
  /** Refs of this exact file that an earlier import saved. */
  imported: ReadonlySet<string>;
  /** Refs that resemble a solve saved from another file. */
  similar: ReadonlyMap<string, Match>;
};

export type Decisions = {
  /** Event per source session. "skip" leaves the whole session out. */
  events: Readonly<Record<string, EventId | "skip" | null>>;
  /** Default for possible duplicates, null until the member chooses. */
  similar: "import" | "skip" | null;
  /** Refs that take the opposite of the default. */
  exceptions: ReadonlySet<string>;
};

export type SimilarSolve = {
  solve: SourceSolve;
  origin: "earlier" | "file";
  samePenalty: boolean;
  importing: boolean;
};

export type PlanGroup = SourceGroup & {
  event: EventId | "skip" | null;
  found: number;
  replayed: number;
  importing: number;
  plusTwo: number;
  dnf: number;
  /** Best result among the solves being imported, with penalties applied. */
  bestMs: number | null;
  /** The first solves of the session, to check how they were read. */
  sample: SourceSolve[];
};

export type ImportPlan = {
  groups: PlanGroup[];
  importing: SourceSolve[];
  similar: SimilarSolve[];
  counts: {
    read: number;
    importing: number;
    /** Saved before from this same file. */
    replayed: number;
    similarSkipped: number;
    sessionSkipped: number;
    rejected: number;
    /** Waiting for an event or for the decision about possible duplicates. */
    waiting: number;
    undated: number;
    notes: number;
  };
  /** Sessions that still need an event. */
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
  { events, similar: similarDefault, exceptions }: Decisions,
): ImportPlan {
  const groups = new Map<string, PlanGroup>(
    file.groups.map((group) => [
      group.key,
      {
        ...group,
        event: events[group.key] ?? null,
        found: 0,
        replayed: 0,
        importing: 0,
        plusTwo: 0,
        dnf: 0,
        bestMs: null,
        sample: [],
      },
    ]),
  );
  const counts: ImportPlan["counts"] = {
    read: file.read,
    importing: 0,
    replayed: 0,
    similarSkipped: 0,
    sessionSkipped: 0,
    rejected: file.rejects.length,
    waiting: 0,
    undated: 0,
    notes: 0,
  };
  const importing: SourceSolve[] = [];
  const similar: SimilarSolve[] = [];
  const unmapped = new Set<string>();
  const seen = new SolveIndex();

  for (const solve of file.solves) {
    const group = groups.get(solve.group)!;
    if (group.found++ < 5) group.sample.push(solve);
    if (known.imported.has(solve.ref)) {
      counts.replayed++;
      group.replayed++;
      seen.add(solve);
      continue;
    }
    if (group.event === "skip") {
      counts.sessionSkipped++;
      continue;
    }
    const earlier = known.similar.get(solve.ref);
    const match = earlier ?? seen.find(solve);
    seen.add(solve);
    let wanted = true;
    if (match) {
      wanted =
        similarDefault !== null &&
        (similarDefault === "import") !== exceptions.has(solve.ref);
      similar.push({
        solve,
        origin: earlier ? "earlier" : "file",
        samePenalty: match.samePenalty,
        importing: wanted,
      });
    }
    if (!group.event) unmapped.add(group.key);
    if (!group.event || (match && similarDefault === null)) {
      counts.waiting++;
      continue;
    }
    if (!wanted) {
      counts.similarSkipped++;
      continue;
    }
    importing.push(solve);
    counts.importing++;
    if (!solve.occurredAt) counts.undated++;
    if (solve.note) counts.notes++;
    group.importing++;
    if (solve.penalty === "PLUS_TWO") group.plusTwo++;
    if (solve.penalty === "DNF") group.dnf++;
    const result = resultOf(solve);
    if (result !== null && (group.bestMs === null || result < group.bestMs))
      group.bestMs = result;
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
  const chosen = new Map(
    plan.groups.flatMap(({ key, name, event }) =>
      event && event !== "skip" ? [[key, { key, name, event }]] : [],
    ),
  );
  const order = new Map<string, number>();
  const used = new Set<string>();
  const solves = plan.importing.map((solve) => {
    const sourceOrder = (order.get(solve.group) ?? 0) + 1;
    order.set(solve.group, sourceOrder);
    used.add(solve.group);
    return {
      ...solve,
      id: newId(),
      event: chosen.get(solve.group)!.event,
      sourceOrder,
    };
  });
  return {
    batchId: newId(),
    format: file.format,
    digest: file.digest,
    sessions: [...chosen.values()].filter(({ key }) => used.has(key)),
    solves,
  };
}
