import Link from "next/link";
import { useCallback, useLayoutEffect, useRef } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import type { Locale } from "../../lib/i18n.ts";
import { wireLocale } from "./catalog-case.ts";
import type { LearnSession } from "./catalog-client.ts";
import { catalogCopy } from "./catalog-copy.ts";
import {
  CatalogLoading,
  CatalogState,
  useRevalidationLocation,
} from "./catalog-state.tsx";
import type { RestoreFocus } from "./catalog-state.tsx";
import type { PathCard } from "./generated/catalog.ts";
import { pathAddress, readPaths, readResume } from "./path-client.ts";
import { pathCopy } from "./path-copy.ts";
import { useLearnRead } from "./use-learn-read.ts";
import type { SessionFailure } from "./use-learn-read.ts";

export type NavigateLearn = (
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
  beforeNavigate?: () => void,
) => void;
export type PathAccess = {
  session: LearnSession | null;
  foreground: boolean;
  locale: Locale;
  onNavigate: NavigateLearn;
  onSessionFailure: SessionFailure;
  restore: RestoreFocus;
  refresh: number;
};

export function PathLink({
  to,
  onNavigate,
  beforeNavigate,
  className,
  children,
}: {
  to: string;
  onNavigate: NavigateLearn;
  beforeNavigate?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={to}
      className={className}
      onClick={(event) => onNavigate(event, to, beforeNavigate)}
    >
      {children}
    </Link>
  );
}

export function PathMeter({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total: number;
}) {
  return (
    <progress
      className="learn-path-meter"
      aria-label={label}
      value={value}
      max={Math.max(1, total)}
    />
  );
}

export function PathIndex({
  session,
  foreground,
  locale,
  onNavigate,
  onSessionFailure,
  restore,
  refresh,
  overview = false,
}: PathAccess & { overview?: boolean }) {
  const copy = pathCopy(locale);
  const read = useCallback(
    async (current: LearnSession, signal: AbortSignal) => {
      const language = wireLocale(locale);
      const paths = await readPaths(language, current, signal);
      const resume = overview
        ? null
        : await readResume(language, current, signal);
      return { paths, resume };
    },
    [locale, overview],
  );
  const [state, retry] = useLearnRead(
    session,
    foreground,
    read,
    onSessionFailure,
    refresh,
  );
  const region = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const ready = state.kind === "ready";
  useRevalidationLocation(region, state.kind === "rechecking", ready);
  useLayoutEffect(() => {
    if (ready && heading.current) restore(heading.current);
  }, [ready, restore]);
  if (!session && !foreground) return null;
  if (state.kind === "checking")
    return <CatalogLoading>{copy.loading}</CatalogLoading>;
  if (!("value" in state))
    return (
      <CatalogState
        title={copy.unavailable}
        detail={copy.failed}
        restore={restore}
        announce
        primary={overview}
        action={<Button onClick={retry}>{catalogCopy(locale).retry}</Button>}
      />
    );
  const { paths, resume } = state.value;
  const position = resume?.position;
  const canResume = position?.availability === "AVAILABLE";
  const Heading = overview ? "h1" : "h2";
  return (
    <section className="learn-path-stack" ref={region}>
      {overview && (
        <PathLink
          to="/learn"
          onNavigate={onNavigate}
          className="learn-text-link learn-path-link"
        >
          <Icon name="back" />
          {copy.back}
        </PathLink>
      )}
      {!overview && resume && position && (
        <section className="learn-path-resume" aria-label={copy.resumeTitle}>
          <div className="learn-path-resume-body">
            <span className="learn-path-symbol" aria-hidden="true">
              <Icon name="cube" />
            </span>
            <div>
              <p className="learn-category">{copy.resumeTitle}</p>
              <h2>{resume.lessonTitle ?? resume.stepTitle}</h2>
              <p className="learn-muted">{resume.path.title}</p>
            </div>
          </div>
          {canResume && resume.moveCount !== null && (
            <>
              <p className="learn-muted">
                {copy.savedStep(position.moveIndex, resume.moveCount)}
              </p>
              <PathMeter
                label={copy.savedStep(position.moveIndex, resume.moveCount)}
                value={position.moveIndex}
                total={resume.moveCount}
              />
            </>
          )}
          {position.contentChanged && canResume && <p>{copy.changed}</p>}
          {!canResume && <p>{copy.withdrawnDetail}</p>}
          <PathLink
            className="cc-button learn-path-cta"
            onNavigate={onNavigate}
            to={pathAddress(
              resume.path.id,
              canResume ? position.stepId : undefined,
            )}
          >
            {canResume ? copy.resume : copy.reviewPath}
          </PathLink>
        </section>
      )}
      <div>
        <Heading tabIndex={-1} ref={heading}>
          {overview ? copy.progress : copy.paths}
        </Heading>
        {overview && <p className="learn-muted">{copy.private}</p>}
      </div>
      {paths.length === 0 && <p className="learn-muted">{copy.empty}</p>}
      <ul className={overview ? "learn-path-cards" : "learn-path-rows"}>
        {paths.map((path) => (
          <li key={path.id}>
            <PathRow
              path={path}
              locale={locale}
              onNavigate={onNavigate}
              overview={overview}
            />
          </li>
        ))}
      </ul>
      {!overview && (
        <PathLink
          to="/learn/progress"
          onNavigate={onNavigate}
          className="learn-text-link learn-path-link"
        >
          <Icon name="performance" />
          {copy.progress}
        </PathLink>
      )}
    </section>
  );
}

function PathRow({
  path,
  locale,
  onNavigate,
  overview,
}: {
  path: PathCard;
  locale: Locale;
  onNavigate: NavigateLearn;
  overview: boolean;
}) {
  const label = pathCopy(locale).steps(path.doneSteps, path.totalSteps);
  return (
    <PathLink
      to={pathAddress(path.id)}
      onNavigate={onNavigate}
      className={overview ? "learn-path-card" : "learn-path-row"}
    >
      {!overview && (
        <span className="learn-path-symbol" aria-hidden="true">
          <Icon name="cube" />
        </span>
      )}
      <span className="learn-path-label">
        <strong>{path.title}</strong>
        <small>{label}</small>
        {!overview && <small>{path.summary}</small>}
      </span>
      {overview && (
        <PathMeter
          label={label}
          value={path.doneSteps}
          total={path.totalSteps}
        />
      )}
      {!overview && <Icon name="right" />}
    </PathLink>
  );
}
