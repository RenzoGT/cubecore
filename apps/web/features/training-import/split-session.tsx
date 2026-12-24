"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { Picker } from "@repo/ui/choice";
import { TextField } from "@repo/ui/text-field";
import type { Locale } from "../../lib/i18n.ts";
import type { ImportCopy } from "./copy.ts";
import type { PlanGroup, SolveEvent } from "./plan.ts";
import { EventOptions, SolveLine, counter } from "./shared.tsx";
import styles from "./import.module.css";

const page = 20;
type Rows = PlanGroup["rows"];

/** The positions from the first to the last solve, as typed in the fields. */
const span = (rows: Rows) => ({
  from: String(rows[0]?.solve.position ?? ""),
  to: String(rows.at(-1)?.solve.position ?? ""),
});

/**
 * Gives each solve of a mixed session its own event. Members usually change
 * puzzles in stretches, so a stretch is decided at once and any single solve
 * can still be corrected in the list.
 */
export function SplitSession({
  group,
  name,
  copy,
  locale,
  frozen,
  checked,
  onRows,
}: {
  group: PlanGroup;
  name: string;
  copy: ImportCopy;
  locale: Locale;
  frozen: boolean;
  checked: boolean;
  onRows: (refs: string[], event: SolveEvent | null) => void;
}) {
  const id = useId();
  const { rows } = group;
  const [range, setRange] = useState(() =>
    span(rows.filter(({ event }) => !event)),
  );
  const [event, setEvent] = useState<SolveEvent | "">("");
  const [visible, setVisible] = useState(page);
  const status = useRef<HTMLParagraphElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  const count = counter(locale);
  const place = group.number === null ? copy.linePlace : copy.itemPlace;

  const open = rows.filter((row) => !row.event);
  // An empty field leaves that end open.
  const inside = ({ solve }: Rows[number]) =>
    solve.position >= Number(range.from) &&
    (range.to === "" || solve.position <= Number(range.to));
  const listed = rows.filter(inside);
  const target = open.filter(inside);

  function apply() {
    if (!event || !target.length) return;
    onRows(
      target.map(({ solve }) => solve.ref),
      event,
    );
    const left = open.filter((row) => !inside(row));
    setRange(span(left.length ? left : rows));
    setEvent("");
    setVisible(page);
    // The button is about to be disabled and would drop the focus.
    (left.length ? picker : status).current?.focus();
  }

  const end = (key: "from" | "to") => (
    <TextField
      label={
        group.number === null ? copy.splitLines[key] : copy.splitItems[key]
      }
      type="number"
      inputMode="numeric"
      min={1}
      value={range[key]}
      disabled={frozen}
      onChange={({ target: { value } }) => {
        setRange({ ...range, [key]: value });
        setVisible(page);
      }}
    />
  );

  return (
    <div className={styles.split} role="group" aria-labelledby={`${id}-title`}>
      <h4 id={`${id}-title`}>{copy.splitTitle(name)}</h4>
      <p ref={status} role="status" tabIndex={-1}>
        {open.length
          ? copy.splitLeft(count(open.length), open.length === 1)
          : copy.splitDone}
      </p>
      {checked && open.length > 0 && (
        <p className={styles.missing} role="alert">
          {copy.splitNeeded}
        </p>
      )}
      <div className={styles.columns}>
        {end("from")}
        {end("to")}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-event`}>{copy.splitEvent}</label>
        <Picker
          ref={picker}
          id={`${id}-event`}
          aria-describedby={`${id}-help`}
          aria-invalid={(checked && open.length > 0) || undefined}
          data-pending={open.length > 0 || undefined}
          value={event}
          disabled={frozen || !open.length}
          onChange={({ target: { value } }) => setEvent(value as SolveEvent)}
        >
          <EventOptions copy={copy} />
          <option value="skip">{copy.skipSolve}</option>
        </Picker>
      </div>
      <p className={styles.muted} id={`${id}-help`}>
        {copy.splitHelp}
      </p>
      <div className={styles.splitActions}>
        <Button
          variant="secondary"
          disabled={frozen || !event || !target.length}
          onClick={apply}
        >
          {copy.splitApply(count(target.length), target.length === 1)}
        </Button>
        {open.length < rows.length && !frozen && (
          <Button
            variant="quiet"
            onClick={() => {
              onRows(
                rows.map(({ solve }) => solve.ref),
                null,
              );
              setRange(span(rows));
              status.current?.focus();
            }}
          >
            {copy.splitClear}
          </Button>
        )}
      </div>
      <ul className={styles.solves}>
        {listed.slice(0, visible).map(({ solve, event: chosen }) => (
          <li key={solve.ref}>
            <SolveLine solve={solve} copy={copy} locale={locale} />
            <span className={styles.muted}>{place(solve.position)}</span>
            {solve.scramble && (
              <span className={styles.scramble}>{solve.scramble}</span>
            )}
            <Picker
              aria-label={copy.eventForSolve(place(solve.position), name)}
              value={chosen ?? ""}
              disabled={frozen}
              onChange={({ target: { value } }) =>
                onRows([solve.ref], (value || null) as SolveEvent | null)
              }
            >
              <EventOptions copy={copy} />
              <option value="skip">{copy.skipSolve}</option>
            </Picker>
          </li>
        ))}
      </ul>
      {listed.length > visible && (
        <Button variant="quiet" onClick={() => setVisible(visible + page)}>
          {copy.showMore}
        </Button>
      )}
    </div>
  );
}
