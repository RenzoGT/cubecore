"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { Choice, Picker } from "@repo/ui/choice";
import { Notice } from "@repo/ui/feedback";
import { Icon } from "@repo/ui/icon";
import { formatTime } from "../training/format.ts";
import type { Locale } from "../../lib/i18n.ts";
import type { ImportCopy } from "./copy.ts";
import { events } from "./events.ts";
import type { EventId } from "./events.ts";
import type { Reject, SourceSolve } from "./model.ts";
import type { PlanGroup } from "./plan.ts";
import { counter, sessionName, writtenDate, writtenTime } from "./shared.tsx";
import type { StepProps } from "./shared.tsx";
import styles from "./import.module.css";

const page = 20;

export function ReviewStep({ controller, state, copy, locale }: StepProps) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(page);
  const count = counter(locale);
  const plan = state.plan!;
  const parsed = state.parsed!;
  const { counts, groups, similar } = plan;
  const frozen = state.uncertain;
  const finished = !counts.waiting && !counts.importing;
  const failure = state.failure && copy.failures[state.failure];
  const outcomes = (
    [
      "read",
      "waiting",
      "replayed",
      "similarSkipped",
      "sessionSkipped",
      "rejected",
    ] as const
  ).filter((key) => key === "read" || counts[key] > 0);

  function confirm() {
    void controller.confirm();
    if (!counts.waiting) return;
    root.current
      ?.querySelector<HTMLElement>(
        "[data-unmapped] select, [data-undecided] input",
      )
      ?.focus();
  }

  return (
    <div className={styles.review} ref={root}>
      <p className={styles.fileName}>{state.fileName}</p>
      {finished ? (
        <Notice
          tone="info"
          title={copy.nothingLeft}
          detail={
            counts.replayed && counts.replayed + counts.rejected === counts.read
              ? copy.allReplayed
              : undefined
          }
          live
        />
      ) : (
        <p className={styles.total} role="status">
          <strong>{count(counts.importing)}</strong>
          <span>{copy.ready(counts.importing === 1)}</span>
        </p>
      )}
      <dl className={styles.counts}>
        {outcomes.map((key) => (
          <div key={key}>
            <dt>{copy.counts[key]}</dt>
            <dd>{count(counts[key])}</dd>
          </div>
        ))}
      </dl>
      <Remarks {...{ parsed, counts, copy, count }} />

      <h2>{copy.sessions}</h2>
      <ul className={styles.sessions}>
        {groups
          .filter(({ found }) => found > 0)
          .map((group) => (
            <Session
              key={group.key}
              group={group}
              copy={copy}
              locale={locale}
              frozen={frozen}
              missing={plan.unmapped.includes(group.key)}
              checked={state.checked}
              onEvent={(event) => controller.setEvent(group.key, event)}
            />
          ))}
      </ul>

      {similar.length > 0 && (
        <section
          className={styles.block}
          data-undecided={plan.needsSimilarDecision || undefined}
        >
          <h2>
            {copy.similarTitle} · {count(similar.length)}
          </h2>
          <p className={styles.muted}>{copy.similarDetail}</p>
          <Choice
            label={copy.similarChoice}
            items={[
              { value: "skip", label: copy.similarSkip },
              { value: "import", label: copy.similarImport },
            ]}
            value={state.decisions.similar as "skip"}
            disabled={frozen}
            onChange={controller.decideSimilar}
          />
          {state.checked && plan.needsSimilarDecision && (
            <p className={styles.missing} role="alert">
              {copy.similarNeeded}
            </p>
          )}
          <ul className={styles.solves}>
            {similar
              .slice(0, visible)
              .map(({ solve, origin, samePenalty, importing }) => (
                <li key={solve.ref}>
                  <SolveLine solve={solve} copy={copy} locale={locale} />
                  <span className={styles.muted}>
                    {copy.similarOrigin[origin]}
                    {samePenalty ? "" : `, ${copy.otherPenalty}`} ·{" "}
                    {place(
                      {
                        session: sessionNumber(groups, solve),
                        position: solve.position,
                      },
                      copy,
                    )}
                  </span>
                  {state.decisions.similar && (
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={importing}
                        disabled={frozen}
                        onChange={() => controller.toggleSimilar(solve.ref)}
                      />
                      {copy.importThis}
                    </label>
                  )}
                </li>
              ))}
          </ul>
          {similar.length > visible && (
            <Button variant="quiet" onClick={() => setVisible(visible + page)}>
              {copy.showMore}
            </Button>
          )}
        </section>
      )}

      {parsed.rejects.length > 0 && (
        <section className={styles.block}>
          <h2>
            {copy.rejectedTitle} · {count(parsed.rejects.length)}
          </h2>
          <p className={styles.muted}>{copy.rejectedDetail}</p>
          <Rejects rejects={parsed.rejects} copy={copy} count={count} />
        </section>
      )}

      {failure && (
        <Notice tone="error" title={failure[0]} detail={failure[1]} live />
      )}
      <div className={styles.actions}>
        {!finished && (
          <Button onClick={confirm}>
            {failure
              ? copy.retry
              : counts.waiting
                ? copy.resolve(count(counts.waiting), counts.waiting === 1)
                : copy.confirm(count(counts.importing), counts.importing === 1)}
          </Button>
        )}
        {state.csv && !frozen && (
          <Button variant="secondary" onClick={controller.backToMapping}>
            {copy.backToMapping}
          </Button>
        )}
        <Button variant="secondary" onClick={controller.cancel}>
          {copy.cancel}
        </Button>
      </div>
    </div>
  );
}

type Count = (value: number) => string;

function Remarks({
  parsed,
  counts,
  copy,
  count,
}: {
  parsed: NonNullable<StepProps["state"]["parsed"]>;
  counts: NonNullable<StepProps["state"]["plan"]>["counts"];
  copy: ImportCopy;
  count: Count;
}) {
  const remarks = [
    parsed.unreadableSessions.length > 0 &&
      copy.unreadable(parsed.unreadableSessions.map(copy.session).join(", ")),
    counts.notes > 0 && copy.notesKept(count(counts.notes), counts.notes === 1),
    counts.undated > 0 &&
      copy.undated(count(counts.undated), counts.undated === 1),
    parsed.extrasIgnored > 0 &&
      copy.extras(count(parsed.extrasIgnored), parsed.extrasIgnored === 1),
    parsed.metadataMissing && copy.metadataMissing,
  ].filter((remark) => typeof remark === "string");
  if (!remarks.length) return null;
  return (
    <ul className={styles.remarks}>
      {remarks.map((remark) => (
        <li key={remark}>{remark}</li>
      ))}
    </ul>
  );
}

function Session({
  group,
  copy,
  locale,
  frozen,
  missing,
  checked,
  onEvent,
}: {
  group: PlanGroup;
  copy: ImportCopy;
  locale: Locale;
  frozen: boolean;
  missing: boolean;
  checked: boolean;
  onEvent: (event: EventId | "skip" | null) => void;
}) {
  const id = useId();
  const count = counter(locale);
  const name = sessionName(group, copy);
  const hint = group.untimed
    ? copy.hintUntimed(copy.untimed[group.untimed])
    : !group.hint
      ? copy.hintNone
      : group.suggested
        ? copy.hintSuggested(group.hint)
        : copy.hintUnknown(group.hint);
  return (
    <li className={styles.session} data-unmapped={missing || undefined}>
      <div className={styles.sessionHead}>
        <h3>{name}</h3>
        <span className={styles.muted}>
          {copy.found(count(group.found), group.found === 1)}
        </span>
      </div>
      {group.replayed === group.found ? (
        <p className={styles.muted}>{copy.sessionReplayed}</p>
      ) : (
        <>
          <Picker
            aria-label={copy.eventFor(name)}
            aria-describedby={`${id}-hint`}
            aria-invalid={(checked && missing) || undefined}
            value={group.event ?? ""}
            disabled={frozen}
            onChange={({ target }) =>
              onEvent((target.value || null) as EventId | "skip" | null)
            }
          >
            <option value="">{copy.chooseEvent}</option>
            {events.map((event) => (
              <option key={event} value={event}>
                {copy.events[event]}
              </option>
            ))}
            <option value="skip">{copy.skipSession}</option>
          </Picker>
          <p className={styles.muted} id={`${id}-hint`}>
            {hint}
          </p>
        </>
      )}
      {checked && missing && (
        <p className={styles.missing} role="alert">
          {copy.eventNeeded}
        </p>
      )}
      {group.importing > 0 && (
        <dl className={styles.metrics}>
          <div>
            <dt>{copy.best}</dt>
            <dd>{formatTime(group.bestMs)}</dd>
          </div>
          <div>
            <dt>+2</dt>
            <dd>{count(group.plusTwo)}</dd>
          </div>
          <div>
            <dt>DNF</dt>
            <dd>{count(group.dnf)}</dd>
          </div>
        </dl>
      )}
      <details>
        <summary>{copy.firstSolves}</summary>
        <ul className={styles.solves}>
          {group.sample.map((solve) => (
            <li key={solve.ref}>
              <SolveLine solve={solve} copy={copy} locale={locale} />
              {solve.scramble && (
                <span className={styles.scramble}>{solve.scramble}</span>
              )}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

function SolveLine({
  solve,
  copy,
  locale,
}: {
  solve: SourceSolve;
  copy: ImportCopy;
  locale: Locale;
}) {
  return (
    <span className={styles.solve}>
      <strong>{writtenTime(solve)}</strong>
      <span className={styles.muted}>
        {solve.occurredAt ? writtenDate(solve.occurredAt, locale) : copy.noDate}
      </span>
      {solve.note && (
        <span className={styles.note} title={copy.hasNote}>
          <Icon name="lock" />
          <span className="cc-sr-only">{copy.hasNote}</span>
        </span>
      )}
    </span>
  );
}

const sessionNumber = (groups: PlanGroup[], solve: SourceSolve) =>
  groups.find(({ key }) => key === solve.group)?.number ?? null;

const place = (
  { session, position }: Pick<Reject, "session" | "position">,
  copy: ImportCopy,
) =>
  session === null
    ? copy.linePlace(position)
    : copy.sessionPlace(session, position);

function Rejects({
  rejects,
  copy,
  count,
}: {
  rejects: Reject[];
  copy: ImportCopy;
  count: Count;
}) {
  const reasons = useMemo(() => {
    const grouped = new Map<Reject["reason"], Reject[]>();
    for (const reject of rejects)
      if (!grouped.get(reject.reason)?.push(reject))
        grouped.set(reject.reason, [reject]);
    return [...grouped];
  }, [rejects]);
  return (
    <ul className={styles.rejects}>
      {reasons.map(([reason, list]) => (
        <li key={reason}>
          <strong>
            {copy.reasons[reason]} · {count(list.length)}
          </strong>
          <span className={styles.muted}>
            {list
              .slice(0, page)
              .map((reject) => place(reject, copy))
              .join("; ")}
            {list.length > page &&
              ` ${copy.andMore(count(list.length - page))}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
