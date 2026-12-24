import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { MouseEvent } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { Picker } from "@repo/ui/choice";
import { displayMoves } from "./case.ts";
import { categories, wireLocale } from "./catalog-case.ts";
import type { CaseCard } from "./catalog-case.ts";
import { readAlgorithms } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";
import { catalogCopy } from "./catalog-copy.ts";
import {
  CatalogLoading,
  CatalogState,
  useRevalidationLocation,
} from "./catalog-state.tsx";
import type { RestoreFocus } from "./catalog-state.tsx";
import type { LearnCategory } from "./generated/catalog.ts";
import type { LessonLocale } from "./contract.ts";
import { RecognitionDiagram } from "./recognition-diagram.tsx";
import { useLearnRead } from "./use-learn-read.ts";
import type { SessionFailure } from "./use-learn-read.ts";

export type Filters = {
  search: string;
  category: LearnCategory | "";
  cursors: string[];
};
export const emptyFilters: Filters = { search: "", category: "", cursors: [] };

export function caseAddress(card: CaseCard) {
  return `/learn/${card.slug}?${new URLSearchParams({ variant: card.variantKey })}`;
}

export function CatalogLibrary({
  session,
  foreground,
  locale,
  filters,
  onFilter,
  onOpen,
  onSessionFailure,
  restore,
}: {
  session: LearnSession | null;
  foreground: boolean;
  locale: LessonLocale;
  filters: Filters;
  onFilter: (filters: Filters) => void;
  onOpen: (event: MouseEvent<HTMLAnchorElement>, card: CaseCard) => void;
  onSessionFailure: SessionFailure;
  restore: RestoreFocus;
}) {
  const copy = catalogCopy(locale);
  const region = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const after = filters.cursors.at(-1);
  const read = useCallback(
    (current: LearnSession, signal: AbortSignal) =>
      readAlgorithms(
        {
          locale: wireLocale(locale),
          search: filters.search || undefined,
          category: filters.category || undefined,
          after,
        },
        current,
        signal,
      ),
    [locale, filters.search, filters.category, after],
  );
  const [state, retry] = useLearnRead(
    session,
    foreground,
    read,
    onSessionFailure,
  );
  useRevalidationLocation(
    region,
    state.kind === "rechecking",
    state.kind === "ready",
  );

  const resetCursor = state.kind === "invalid-cursor" && Boolean(after);
  useEffect(() => {
    if (resetCursor) onFilter({ ...filters, cursors: [] });
  }, [resetCursor, onFilter, filters]);

  useLayoutEffect(() => {
    if (state.kind === "ready" && title.current) restore(title.current, true);
  }, [state, restore]);

  return (
    <div className="learn-library-read" ref={region}>
      <form
        className="learn-filter"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const search = String(form.get("search") ?? "").trim();
          const value = form.get("category");
          const category = categories.find((item) => item === value) ?? "";
          if (
            search === filters.search &&
            category === filters.category &&
            !after
          ) {
            retry();
            return;
          }
          onFilter({ search, category, cursors: [] });
        }}
      >
        <label className="learn-input">
          <span>{copy.search}</span>
          <input
            name="search"
            type="search"
            maxLength={80}
            defaultValue={filters.search}
          />
        </label>
        <label className="learn-input">
          <span>{copy.category}</span>
          <Picker name="category" defaultValue={filters.category}>
            <option value="">{copy.all}</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {copy.categories[category]}
              </option>
            ))}
          </Picker>
        </label>
        <Button type="submit" variant="secondary">
          <Icon name="search" />
          {copy.searchAction}
        </Button>
      </form>
      {state.kind === "checking" || resetCursor ? (
        <CatalogLoading>{copy.catalogLoading}</CatalogLoading>
      ) : !("value" in state) ? (
        <CatalogState
          title={copy.catalogFailedTitle}
          detail={copy.catalogFailed}
          icon="error"
          restore={restore}
          announce
          action={<Button onClick={retry}>{copy.retry}</Button>}
        />
      ) : (
        <section
          className="learn-results"
          aria-labelledby="learn-results-title"
        >
          <h2
            id="learn-results-title"
            className="learn-results-title"
            tabIndex={-1}
            ref={title}
          >
            {state.value.nodes.length ? copy.results : copy.empty}
          </h2>
          {state.value.nodes.length ? (
            <ul className="learn-card-list">
              {state.value.nodes.map((card) => (
                <li key={card.id}>
                  <Link
                    className="learn-card"
                    id={`learn-case-${card.id}`}
                    href={caseAddress(card)}
                    prefetch={false}
                    onClick={(event) => onOpen(event, card)}
                  >
                    <RecognitionDiagram diagram={card.diagram} />
                    <span className="learn-card-copy">
                      <span className="learn-card-heading">
                        <strong>{card.title}</strong>
                        <small>
                          {copy.categories[card.category]}
                          {card.number !== null && ` ${card.number}`}
                        </small>
                      </span>
                      <span className="learn-card-notation">
                        {displayMoves(card.algorithm)}
                      </span>
                      {card.adjustment && (
                        <small>
                          {copy.adjust} · {displayMoves(card.adjustment)}
                        </small>
                      )}
                    </span>
                    <Icon name="right" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="learn-muted">{copy.emptyDetail}</p>
          )}
          {(after || state.value.pageInfo.hasNextPage) && (
            <div className="learn-pagination">
              {after && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    onFilter({
                      ...filters,
                      cursors: filters.cursors.slice(0, -1),
                    })
                  }
                >
                  {copy.previousPage}
                </Button>
              )}
              {state.value.pageInfo.hasNextPage &&
                state.value.pageInfo.endCursor && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      onFilter({
                        ...filters,
                        cursors: [
                          ...filters.cursors,
                          state.value.pageInfo.endCursor!,
                        ],
                      })
                    }
                  >
                    {copy.nextPage}
                  </Button>
                )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
