"use client";

import { useId, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Button } from "@repo/ui/button";
import { Choice, Picker } from "@repo/ui/choice";
import { formatTime } from "../training/format.ts";
import { columnRoles, delimiters, readDate, readDuration } from "./csv.ts";
import type { ColumnRole, CsvDraft, CsvQuestion } from "./csv.ts";
import { FileProblem, writtenDate } from "./shared.tsx";
import type { StepProps } from "./shared.tsx";
import styles from "./import.module.css";

type Option<T extends string> = { value: T; label: string };
const options = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(
    ([value, label]): Option<T> => ({ value, label }),
  );

export function MappingStep({ controller, state, copy, locale }: StepProps) {
  const form = useRef<HTMLFormElement>(null);
  const { draft, inspection } = state.csv!;
  const open = controller.openQuestions();
  const reading = state.busy !== null;
  const zones = useMemo(() => {
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return {
      device,
      others: Intl.supportedValuesOf("timeZone").filter(
        (zone) => zone !== device && zone !== "UTC",
      ),
    };
  }, []);

  const table =
    draft.delimiter && inspection ? inspection[draft.delimiter] : null;
  const sample = (draft.header ? table?.second : table?.first) ?? [];
  const value = (role: ColumnRole) => {
    const column = draft.columns[role];
    return column === null ? "" : (sample[column] ?? "");
  };
  const edit = controller.editMapping;
  const ask = (question: CsvQuestion) => ({
    question,
    error:
      state.checked && open.includes(question)
        ? copy.questions[question]
        : null,
  });

  const duration =
    draft.unit && (draft.unit !== "seconds" || draft.decimal)
      ? readDuration(
          value("time")
            .replace(/^dnf\s*\(|\+$|\)$/giu, "")
            .trim(),
          {
            unit: draft.unit,
            decimal: draft.decimal,
          },
        )
      : undefined;
  const dated = draft.columns.date !== null;
  const zoned =
    dated && !!draft.dateFormat && !draft.dateFormat.startsWith("unix");
  const date =
    draft.dateFormat && value("date") && (!zoned || draft.timeZone)
      ? readDate(value("date"), draft.dateFormat, draft.timeZone)
      : undefined;

  const roles = columnRoles.filter(
    (role) => role !== "penalty" || draft.penalties === "column",
  );
  const columnPicker = (role: ColumnRole) => (
    <ColumnPicker
      key={role}
      label={copy.roles[role]}
      placeholder={
        role === "time" || role === "penalty" ? copy.pickColumn : copy.noColumn
      }
      cells={(table?.first ?? []).map((cell, index) =>
        copy.column(index + 1, cell),
      )}
      value={draft.columns[role]}
      disabled={reading}
      onChange={(column) =>
        edit({ columns: { ...draft.columns, [role]: column } })
      }
    />
  );

  return (
    <form
      ref={form}
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const missing = controller.openQuestions()[0];
        void controller.applyMapping();
        if (missing)
          form.current
            ?.querySelector<HTMLElement>(
              `[data-question~="${missing}"] :is(input, select)`,
            )
            ?.focus();
      }}
    >
      <p className={styles.fileName}>{state.fileName}</p>
      <Question {...ask("delimiter")}>
        <Choice
          label={copy.delimiter}
          items={delimiters.map((item) => ({
            value: item,
            label: copy.delimiters[item],
          }))}
          value={draft.delimiter as (typeof delimiters)[number]}
          disabled={reading}
          onChange={controller.splitBy}
        />
        {table && <Hint>{copy.columnsFound(table.first.length)}</Hint>}
      </Question>

      {table && (
        <>
          <Question {...ask("header")}>
            <Choice
              label={copy.header}
              items={[
                { value: "yes", label: copy.headerYes },
                { value: "no", label: copy.headerNo },
              ]}
              value={
                (draft.header === null
                  ? ""
                  : draft.header
                    ? "yes"
                    : "no") as "yes"
              }
              disabled={reading}
              onChange={(answer: string) => edit({ header: answer === "yes" })}
            />
          </Question>

          <h2>{copy.columnsTitle}</h2>
          <Question
            {...ask("time")}
            also="sharedColumn"
            errorOf={ask("sharedColumn").error}
          >
            <div className={styles.columns}>
              {roles.filter((role) => role !== "penalty").map(columnPicker)}
            </div>
          </Question>

          <h2>{copy.resultsTitle}</h2>
          <Question {...ask("unit")}>
            <Choice
              label={copy.unit}
              items={options(copy.units)}
              value={draft.unit as NonNullable<CsvDraft["unit"]>}
              disabled={reading}
              onChange={(unit) => edit({ unit })}
            />
            {draft.unit && <Hint>{copy.unitHelp[draft.unit]}</Hint>}
          </Question>
          {draft.unit === "seconds" && (
            <Question {...ask("decimal")}>
              <Choice
                label={copy.decimal}
                items={options(copy.decimals)}
                value={draft.decimal as "."}
                disabled={reading}
                onChange={(decimal) => edit({ decimal })}
              />
            </Question>
          )}
          {duration !== undefined && value("time") && (
            <Example
              label={copy.example}
              source={value("time")}
              reading={duration === null ? null : formatTime(duration)}
              bad={copy.exampleBad}
            />
          )}
          <Question {...ask("penalties")}>
            <Choice
              label={copy.penalties}
              items={options(copy.penaltyModes)}
              value={draft.penalties as NonNullable<CsvDraft["penalties"]>}
              disabled={reading}
              onChange={(penalties) => edit({ penalties })}
            />
            {draft.penalties && (
              <Hint>{copy.penaltyHelp[draft.penalties]}</Hint>
            )}
          </Question>
          {draft.penalties === "column" && (
            <Question {...ask("penaltyColumn")}>
              {columnPicker("penalty")}
            </Question>
          )}
          {draft.penalties && draft.penalties !== "none" && (
            <Question {...ask("plusTwo")}>
              <Choice
                label={copy.plusTwo}
                items={options(copy.plusTwoModes)}
                value={draft.plusTwo as "included"}
                disabled={reading}
                onChange={(plusTwo) => edit({ plusTwo })}
              />
            </Question>
          )}

          {dated && (
            <>
              <h2>{copy.datesTitle}</h2>
              <Question {...ask("dateFormat")}>
                <label className={styles.field}>
                  <span>{copy.dateFormat}</span>
                  <Picker
                    value={draft.dateFormat ?? ""}
                    disabled={reading}
                    onChange={({ target }) =>
                      edit({
                        dateFormat: (target.value ||
                          null) as CsvDraft["dateFormat"],
                      })
                    }
                  >
                    <option value="">{copy.pick}</option>
                    {options(copy.dateFormats).map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </Picker>
                </label>
              </Question>
              {zoned && (
                <Question {...ask("timeZone")}>
                  <label className={styles.field}>
                    <span>{copy.timeZone}</span>
                    <Picker
                      value={draft.timeZone ?? ""}
                      disabled={reading}
                      onChange={({ target }) =>
                        edit({ timeZone: target.value || null })
                      }
                    >
                      <option value="">{copy.pick}</option>
                      {zones.device !== "UTC" && (
                        <option value={zones.device}>
                          {`${zones.device} (${copy.thisDevice})`}
                        </option>
                      )}
                      <option value="UTC">UTC</option>
                      {zones.others.map((zone) => (
                        <option key={zone}>{zone}</option>
                      ))}
                    </Picker>
                  </label>
                  <Hint>{copy.timeZoneHelp}</Hint>
                </Question>
              )}
              {date !== undefined && (
                <Example
                  label={copy.example}
                  source={value("date")}
                  reading={
                    typeof date === "string" ? null : writtenDate(date, locale)
                  }
                  bad={copy.exampleBad}
                />
              )}
            </>
          )}
        </>
      )}

      <FileProblem state={state} copy={copy} />
      <div className={styles.actions}>
        <Button type="submit" disabled={reading}>
          {reading ? copy.reading : copy.review}
        </Button>
        <Button variant="secondary" onClick={controller.cancel}>
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}

function Question({
  question,
  also,
  error,
  errorOf = null,
  children,
}: {
  question: CsvQuestion;
  also?: CsvQuestion;
  error: string | null;
  errorOf?: string | null;
  children: ReactNode;
}) {
  const message = error ?? errorOf;
  return (
    <div
      className={styles.question}
      data-question={also ? `${question} ${also}` : question}
    >
      {children}
      {message && (
        <p className={styles.missing} role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p className={styles.muted}>{children}</p>
);

function Example({
  label,
  source,
  reading,
  bad,
}: {
  label: string;
  source: string;
  reading: string | null;
  bad: string;
}) {
  return (
    <p className={styles.example} data-bad={reading === null || undefined}>
      <span>{label}</span>
      <span>
        <code>{source}</code>{" "}
        {reading === null ? bad : <strong>= {reading}</strong>}
      </span>
    </p>
  );
}

function ColumnPicker({
  label,
  placeholder,
  cells,
  value,
  disabled,
  onChange,
}: {
  label: string;
  placeholder: string;
  cells: string[];
  value: number | null;
  disabled: boolean;
  onChange: (column: number | null) => void;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <Picker
        id={id}
        value={value ?? ""}
        disabled={disabled}
        onChange={({ target }) =>
          onChange(target.value === "" ? null : Number(target.value))
        }
      >
        <option value="">{placeholder}</option>
        {cells.map((cell, index) => (
          <option key={index} value={index}>
            {cell}
          </option>
        ))}
      </Picker>
    </div>
  );
}
