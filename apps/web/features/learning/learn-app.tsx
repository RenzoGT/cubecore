"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, RefObject } from "react";
import { Button } from "@repo/ui/button";
import { Brand } from "../../components/brand";
import { SettingsPanel } from "../../components/settings-panel";
import { usePreferences } from "../../lib/device-preferences";
import { messages } from "../../lib/i18n";
import type { Locale, Preferences } from "../../lib/i18n";
import { UnsupportedBrowser } from "../social/integration/unsupported-browser.tsx";
import { isLessonSlug } from "./catalog-case.ts";
import type { CaseCard } from "./catalog-case.ts";
import { CatalogCaseScreen } from "./catalog-case-screen.tsx";
import { catalogCopy } from "./catalog-copy.ts";
import {
  caseAddress,
  CatalogLibrary,
  emptyFilters,
} from "./catalog-library.tsx";
import { CatalogLoading, CatalogState } from "./catalog-state.tsx";
import { PathIndex } from "./path-list.tsx";
import { PathRoute } from "./path-route.tsx";
import { pathCopy } from "./path-copy.ts";
import { ProgressFeedback } from "./path-controls.tsx";
import { useLearnProgress } from "./use-learn-progress.ts";
import { useLearnSession } from "./use-learn-session.ts";
import "./learning.css";
import "./catalog.css";
import "./paths.css";

type Tab = "paths" | "algorithms";
const tabs = ["paths", "algorithms"] as const;
type Access = ReturnType<typeof useLearnSession>;

export function LearnApp({
  initial,
  savePreferences,
}: {
  initial: Preferences;
  savePreferences: (data: FormData) => Promise<void>;
}) {
  const [preferences, changePreferences] = usePreferences(
    initial,
    savePreferences,
  );
  const access = useLearnSession();
  const pathname = usePathname();
  const parameters = useSearchParams();
  const parts = pathname.split("/").slice(2);
  const overview = parts.length === 1 && parts[0] === "progress";
  const pathRoute = parts.length > 1 && parts[0] === "paths";
  const pathId = pathRoute ? parts[1]! : undefined;
  const stepId = pathRoute ? (parts.length > 3 ? "" : parts[2]) : undefined;
  const slug = overview || pathRoute ? null : parts.join("/") || null;

  return (
    <div className="learn-screen learn-catalog" lang={preferences.locale}>
      <a className="cc-skip" href="#learn-content">
        {messages[preferences.locale].skip}
      </a>
      <header className="learn-app-header">
        <Brand />
        <SettingsPanel {...preferences} onChange={changePreferences} />
      </header>
      <LearnContent
        key={access.state.generation}
        locale={preferences.locale}
        access={access}
        slug={slug}
        pathId={pathId}
        stepId={stepId}
        overview={overview}
        requestedVariant={parameters.get("variant")}
        tab={parameters.get("tab") === "algorithms" ? "algorithms" : "paths"}
      />
    </div>
  );
}

function LearnContent({
  locale,
  access,
  slug,
  requestedVariant,
  tab,
  pathId,
  stepId,
  overview,
}: {
  locale: Locale;
  access: Access;
  slug: string | null;
  requestedVariant: string | null;
  tab: Tab;
  pathId?: string;
  stepId?: string;
  overview: boolean;
}) {
  const { state, recheck, refuse } = access;
  const router = useRouter();
  const copy = catalogCopy(locale);
  const [catalog, setCatalog] = useState({ locale, filters: emptyFilters });
  const filters =
    catalog.locale === locale
      ? catalog.filters
      : { ...catalog.filters, cursors: [] };
  if (catalog.locale !== locale) setCatalog({ locale, filters });
  const lastFocused = useRef<EventTarget | null>(null);
  const focusNext = useRef(false);
  const source = useRef<CaseCard | null>(null);
  const paths = useRef<HTMLButtonElement>(null);
  const algorithms = useRef<HTMLButtonElement>(null);
  const session = state.kind === "ready" ? state.session : null;
  const foreground = state.foreground === true;
  const inPath = pathId !== undefined || overview;
  const secondary = Boolean(slug) || inPath;
  const restore = useCallback((heading: HTMLElement, allowCard = false) => {
    const active = document.activeElement;
    const previous = lastFocused.current;
    const replacedFocus =
      active === document.body &&
      previous instanceof HTMLElement &&
      !previous.isConnected;
    if ((focusNext.current && active === document.body) || replacedFocus) {
      const card =
        allowCard && source.current
          ? document.getElementById(`learn-case-${source.current.id}`)
          : null;
      (card ?? heading).focus();
    }
    focusNext.current = false;
    if (allowCard) source.current = null;
  }, []);

  function selectTab(next: Tab, focus: boolean) {
    if (tab !== next)
      router.replace(next === "paths" ? "/learn" : "/learn?tab=algorithms", {
        scroll: false,
      });
    if (focus) (next === "paths" ? paths : algorithms).current?.focus();
  }

  function tabKeys(event: KeyboardEvent<HTMLButtonElement>) {
    const next = {
      ArrowLeft: tab === "paths" ? "algorithms" : "paths",
      ArrowRight: tab === "paths" ? "algorithms" : "paths",
      Home: "paths",
      End: "algorithms",
    }[event.key] as Tab | undefined;
    if (
      !next ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    selectTab(next, true);
  }

  function openCase(event: MouseEvent<HTMLAnchorElement>, card: CaseCard) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    event.preventDefault();
    source.current = card;
    focusNext.current = true;
    router.push(caseAddress(card), { scroll: false });
    window.scrollTo(0, 0);
  }

  function returnToCatalog() {
    focusNext.current = true;
    if (source.current?.slug === slug) router.back();
    else router.replace("/learn?tab=algorithms", { scroll: false });
  }

  const onSessionFailure = useCallback(
    (kind: "locked" | "changed") => {
      if (kind === "changed") recheck.current(true);
      else refuse.current();
    },
    [recheck, refuse],
  );

  const progress = useLearnProgress(session, onSessionFailure);
  function goTo(href: string) {
    focusNext.current = true;
    router.push(href, { scroll: false });
    window.scrollTo(0, 0);
  }
  function navigatePath(
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
    beforeNavigate?: () => void,
  ) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    event.preventDefault();
    beforeNavigate?.();
    goTo(href);
  }
  const pathAccess = {
    session,
    foreground,
    locale,
    onNavigate: navigatePath,
    onSessionFailure,
    restore,
    refresh: progress.refresh,
  };

  const retry = (
    <div className="learn-pagination">
      <Button onClick={() => recheck.current()}>{copy.retry}</Button>
      {slug && (
        <Button variant="secondary" onClick={returnToCatalog}>
          {copy.backToCatalog}
        </Button>
      )}
      {inPath && (
        <Button variant="secondary" onClick={() => goTo("/learn")}>
          {pathCopy(locale).back}
        </Button>
      )}
    </div>
  );
  const pageAfterSignIn =
    slug && isLessonSlug(slug) ? `/learn/${slug}` : "/learn";
  const stale = progress.stalePosition;
  const reset =
    stale && stale.pathId === pathId && stale.stepId === stepId
      ? stale.operationId
      : "";

  return (
    <main
      id="learn-content"
      className={
        slug || stepId !== undefined
          ? "learn-main learn-route-case"
          : "learn-main"
      }
      tabIndex={-1}
      onFocusCapture={(event) => {
        lastFocused.current = event.target;
      }}
    >
      {!secondary && <h1>{copy.learn}</h1>}
      {(session || state.kind === "offline" || foreground) && (
        <ProgressFeedback
          progress={progress}
          locale={locale}
          online={!!session}
        />
      )}
      {state.kind === "checking" && !foreground && (
        <CatalogLoading>{copy.loading}</CatalogLoading>
      )}
      {state.kind === "offline" && (
        <CatalogState
          title={copy.offlineTitle}
          detail={copy.offline}
          action={retry}
          icon="offline"
          restore={restore}
          primary={secondary}
          announce
        />
      )}
      {state.kind === "failed" && (
        <CatalogState
          title={slug ? copy.failedTitle : copy.catalogFailedTitle}
          detail={slug ? copy.failed : copy.catalogFailed}
          action={retry}
          icon="error"
          restore={restore}
          primary={secondary}
          announce
        />
      )}
      {state.kind === "tabs" && (
        <CatalogState
          title={copy.tabsTitle}
          detail={copy.tabs}
          action={retry}
          restore={restore}
          primary={secondary}
          announce
        />
      )}
      {state.kind === "unsupported" && <UnsupportedBrowser locale={locale} />}
      {state.kind === "locked" && (
        <CatalogState
          title={copy.locked}
          detail={copy.lockedDetail}
          icon="lock"
          restore={restore}
          primary={secondary}
          announce
          action={
            <Link
              className="learn-text-link"
              href={`/login?returnTo=${encodeURIComponent(pageAfterSignIn)}`}
            >
              {copy.signIn}
            </Link>
          }
        />
      )}
      {pathId !== undefined ? (
        <PathRoute
          key={`${pathId}/${stepId ?? ""}/${reset}`}
          pathId={pathId}
          stepId={stepId}
          progress={progress}
          goTo={goTo}
          {...pathAccess}
        />
      ) : overview ? (
        <PathIndex overview {...pathAccess} />
      ) : slug ? (
        <CatalogCaseScreen
          key={slug}
          slug={slug}
          expectedId={
            source.current?.slug === slug ? source.current.id : undefined
          }
          requestedVariant={requestedVariant}
          progress={progress}
          session={session}
          foreground={foreground}
          locale={locale}
          onReturn={returnToCatalog}
          onOpenPaths={() => goTo("/learn")}
          onSessionFailure={onSessionFailure}
          restore={restore}
        />
      ) : (
        (session || foreground) && (
          <>
            <div className="learn-tabs" role="tablist" aria-label={copy.learn}>
              {tabs.map((item) => (
                <button
                  type="button"
                  key={item}
                  role="tab"
                  id={`learn-tab-${item}`}
                  aria-selected={tab === item}
                  aria-controls={`learn-panel-${item}`}
                  tabIndex={tab === item ? 0 : -1}
                  ref={item === "paths" ? paths : algorithms}
                  onClick={() => selectTab(item, false)}
                  onKeyDown={tabKeys}
                >
                  {copy[item]}
                </button>
              ))}
            </div>
            <TabPanel name="paths" active={tab} tabRef={paths}>
              {tab === "paths" && <PathIndex {...pathAccess} />}
            </TabPanel>
            <TabPanel name="algorithms" active={tab} tabRef={algorithms}>
              {tab === "algorithms" && (
                <CatalogLibrary
                  session={session}
                  foreground={foreground}
                  locale={locale}
                  filters={filters}
                  onFilter={(filters) => setCatalog({ locale, filters })}
                  onOpen={openCase}
                  onSessionFailure={onSessionFailure}
                  restore={restore}
                />
              )}
            </TabPanel>
          </>
        )
      )}
    </main>
  );
}

function TabPanel({
  name,
  active,
  tabRef,
  children,
}: {
  name: Tab;
  active: Tab;
  tabRef: RefObject<HTMLButtonElement | null>;
  children: React.ReactNode;
}) {
  return (
    <section
      className="learn-tab-panel"
      role="tabpanel"
      id={`learn-panel-${name}`}
      aria-labelledby={`learn-tab-${name}`}
      tabIndex={0}
      hidden={name !== active}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && event.key === "Escape")
          tabRef.current?.focus();
      }}
    >
      {children}
    </section>
  );
}
