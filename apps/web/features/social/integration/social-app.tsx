"use client";

import { AppShell } from "@repo/ui/navigation";
import { Button } from "@repo/ui/button";
import { Splash } from "@repo/ui/cube-loader";
import { Notice } from "@repo/ui/feedback";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Brand } from "../../../components/brand";
import { safeDestination } from "../../web2/viewer.ts";
import { shellCopy } from "./copy.ts";
import type { ShellCopy, ShellLocale } from "./copy.ts";
import { pathFor, sectionOf, parseRoute } from "./routes.ts";
import type { Destination, SocialRoute } from "./routes.ts";
import { useSocialScope } from "./scope.ts";
import type { SocialScope } from "./scope.ts";
import { UnsupportedBrowser } from "./unsupported-browser.tsx";
import "./integration.css";

export type ShellContext = {
  locale: ShellLocale;
  copy: ShellCopy;
  scope: SocialScope;
  navigate: (destination: Destination | SocialRoute) => void;
  back: (fallback: Destination) => void;
};

const Context = createContext<ShellContext | null>(null);

export function useShell() {
  return useContext(Context);
}

function signInHref(pathname: string) {
  const target = safeDestination(pathname);
  return target ? "/login?returnTo=" + encodeURIComponent(target) : "/login";
}

function GateFrame({ children }: { children: ReactNode }) {
  return (
    <main className="si-gate" id="app-content" tabIndex={-1}>
      <header className="entry-header">
        <Brand />
      </header>
      <div className="si-gate-body">{children}</div>
    </main>
  );
}

function Gate({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <GateFrame>
      <Notice tone="info" title={title} detail={detail} />
      {children && <div className="si-actions">{children}</div>}
    </GateFrame>
  );
}

/**
 * Authenticated social shell. Mounted once by the (social) route group
 * layout so the verified scope, change bus, server clock and interaction
 * state survive navigation between social routes.
 */
export function SocialApp({
  locale,
  children,
}: {
  locale: ShellLocale;
  children: ReactNode;
}) {
  const copy = shellCopy[locale];
  const { state, refresh } = useSocialScope();
  const router = useRouter();
  const pathname = usePathname();
  const depth = useRef(0);

  const navigate = useCallback(
    (destination: Destination | SocialRoute) => {
      const path = pathFor(destination);
      if (!path) return;
      if (destination.kind === "timer") {
        // The Timer opens in 0 ms with its own verified state.
        location.assign(path);
        return;
      }
      depth.current += 1;
      router.push(path);
    },
    [router],
  );
  const back = useCallback(
    (fallback: Destination) => {
      if (depth.current > 0) {
        depth.current -= 1;
        router.back();
      } else navigate(fallback);
    },
    [navigate, router],
  );

  const scope = state.kind === "ready" ? state.scope : null;
  const value = useMemo(
    () => (scope ? { locale, copy, scope, navigate, back } : null),
    [scope, locale, copy, navigate, back],
  );
  const route = parseRoute(pathname.split("/").filter(Boolean));
  const active = route ? sectionOf(route) : "home";

  let body: ReactNode;
  if (state.kind === "loading") body = null;
  else if (state.kind === "failed")
    body =
      state.reason === "unsupported" ? (
        <GateFrame>
          <UnsupportedBrowser locale={locale} />
        </GateFrame>
      ) : (
        <Gate
          title={copy.failedTitle}
          detail={
            {
              offline: copy.failedOfflineDetail,
              tabs: copy.failedTabsDetail,
              unknown: copy.failedDetail,
            }[state.reason]
          }
        >
          <Button onClick={refresh}>{copy.retry}</Button>
          {state.reason === "offline" && (
            <a className="si-link-button" href={"/training"}>
              {copy.openTimer}
            </a>
          )}
        </Gate>
      );
  else if (state.kind === "locked")
    body = (
      <Gate
        title={state.reason === "ended" ? copy.endedTitle : copy.signedOutTitle}
        detail={
          state.reason === "ended" ? copy.endedDetail : copy.signedOutDetail
        }
      >
        <a className="si-link-button" href={signInHref(pathname)}>
          {copy.signIn}
        </a>
      </Gate>
    );
  else if (value) {
    const viewer = value.scope.viewer;
    body = (
      <Context.Provider value={value}>
        <div
          className="si-shell"
          data-online=""
          // The composer is a focused task, and in a post (Atlas H15) the
          // comment field takes the place of the bottom navigation.
          data-task={
            route?.kind === "post" ||
            (active === "create" && route?.kind !== "drafts")
              ? ""
              : undefined
          }
        >
          <AppShell
            brand={<Brand />}
            navigationLabel={copy.navigation}
            skipLabel={copy.skip}
            // Each screen draws its own header (feed tabs, back buttons).
            toolbar={<span hidden />}
            active={active}
            onNavigate={(href) => {
              if (href === "/training") location.assign(href);
              else {
                depth.current += 1;
                router.push(href);
              }
            }}
            destinations={{
              home: { label: copy.home, href: "/feed" },
              timer: { label: copy.timer, href: "/training" },
              profile: {
                label: copy.profile,
                href: "/profile/" + viewer.handle,
              },
              create: { label: copy.create, href: "/drafts" },
            }}
          >
            <div key={value.scope.key} className="si-route">
              {children}
            </div>
          </AppShell>
        </div>
      </Context.Provider>
    );
  }

  return (
    <>
      <Splash
        ready={state.kind !== "loading"}
        label={copy.loading}
        target={() =>
          document.querySelector(
            ".sf-home-header .brand-mark, .cc-sidebar .brand-mark, .entry-header .brand-mark",
          )
        }
      />
      {body}
    </>
  );
}
