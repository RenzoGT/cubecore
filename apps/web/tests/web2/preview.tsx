import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { previewDestination } from "./destinations";
import { ProductPreview } from "./product-preview";
import { Notice } from "@repo/ui/feedback";
import { AuthScreen } from "../../features/web2/auth-screen";
import { ProfileScreen } from "../../features/web2/profile-screen";
import { web2Copy } from "../../features/web2/copy";
import {
  readViewer,
  type Viewer,
  type ViewerResult,
} from "../../features/web2/viewer";
import {
  isLocale,
  isTheme,
  messages,
  themes,
  type Locale,
  type Theme,
} from "../../lib/i18n";
import {
  AuthFixture,
  demoEmail,
  demoHandles,
  demoPassword,
  demoResetPassword,
  type Scenario,
} from "./auth-fixture";
import { ProfileFixture } from "./profile-fixture";
import "@repo/ui/styles.css";
import "../../app/globals.css";
import "./preview.css";

const scenarios = [
  "normal",
  "http401",
  "gql401",
  "renew",
  "offline",
  "service",
  "invalidViewer",
] as const;

function Preferences({
  locale,
  theme,
  setLocale,
  setTheme,
}: {
  locale: Locale;
  theme: Theme;
  setLocale: (value: Locale) => void;
  setTheme: (value: Theme) => void;
}) {
  const copy = messages[locale];
  const themeIcon = { system: "system", light: "sun", dark: "moon" } as const;
  return (
    <div className="preferences">
      <div className="preference">
        <Icon name="globe" />
        <select
          aria-label={copy.language}
          value={locale}
          onChange={({ currentTarget }) => {
            if (isLocale(currentTarget.value)) setLocale(currentTarget.value);
          }}
        >
          <option value="pt-BR" lang="pt-BR">
            Português (Brasil)
          </option>
          <option value="en" lang="en">
            English
          </option>
        </select>
      </div>
      <div className="preference">
        <Icon name={themeIcon[theme]} />
        <select
          aria-label={copy.appearance}
          value={theme}
          onChange={({ currentTarget }) => {
            if (isTheme(currentTarget.value)) setTheme(currentTarget.value);
          }}
        >
          {themes.map((value) => (
            <option key={value} value={value}>
              {copy[value]}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

type Navigation = "push" | "replace" | "pop" | "refresh";

function Preview() {
  const query = new URLSearchParams(location.search);
  const [fallback] = useState(() => query.get("cube") === "static");
  const requestedLocale = query.get("lang");
  const requestedTheme = query.get("theme");
  const [locale, setLocale] = useState<Locale>(
    isLocale(requestedLocale) ? requestedLocale : "pt-BR",
  );
  const [theme, setTheme] = useState<Theme>(
    isTheme(requestedTheme) ? requestedTheme : "system",
  );
  const [fixture] = useState(() => new AuthFixture());
  const [profiles] = useState(() => new ProfileFixture(fixture));
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [failure, setFailure] = useState<{
    message: "network" | "unavailable";
    requestId?: string;
  }>();
  const [notice, setNotice] = useState<"expired" | "signedOut">();
  const [demoAccount, setDemoAccount] = useState<string>("ada");
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [destination, setDestination] = useState(
    () =>
      previewDestination(location.pathname) ??
      previewDestination(query.get("returnTo")),
  );
  const historyEntry = useRef(0);
  const nextHistoryEntry = useRef(0);
  const scrollPositions = useRef(new Map<number, number>());
  const [viewport, setViewport] = useState<{ top: number }>();
  const copy = web2Copy[locale];
  const actions = useMemo(
    () => ({
      now: fixture.now,
      register: fixture.register.bind(fixture),
      login: fixture.login.bind(fixture),
      submitCode: fixture.submitCode.bind(fixture),
      resend: fixture.resend.bind(fixture),
      cancelChallenge: fixture.cancelChallenge.bind(fixture),
      recover: fixture.recover.bind(fixture),
      canReset: fixture.canReset.bind(fixture),
      reset: fixture.reset.bind(fixture),
      google: fixture.google.bind(fixture),
    }),
    [fixture],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = theme;
  }, [locale, theme]);

  useLayoutEffect(() => {
    const restoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    history.replaceState({ previewEntry: historyEntry.current }, "");
    return () => {
      history.scrollRestoration = restoration;
    };
  }, []);

  useLayoutEffect(() => {
    if (!viewport) return;
    document
      .querySelector<HTMLHeadingElement>("#app-content h1")
      ?.focus({ preventScroll: true });
    window.scrollTo(0, viewport.top);
  }, [viewport]);

  const checkViewer = useCallback(
    (target: string | null, mode: Navigation = "replace") => {
      setDestination(target);
      setFailure(undefined);
      try {
        let result: ViewerResult = readViewer(fixture.viewerResponse());
        if (result.kind === "expired" && fixture.renew()) {
          result = readViewer(fixture.viewerResponse());
        }
        if (result.kind === "ready") {
          const path = target ?? `/profile/${result.viewer.handle}`;
          setDestination(path);
          const address = new URL(path, location.origin);
          address.searchParams.set("lang", locale);
          address.searchParams.set("theme", theme);
          if (mode === "push" && location.pathname !== path) {
            scrollPositions.current.set(historyEntry.current, window.scrollY);
            historyEntry.current = ++nextHistoryEntry.current;
            history.pushState(
              { previewEntry: historyEntry.current },
              "",
              address,
            );
          } else {
            history.replaceState(
              { previewEntry: historyEntry.current },
              "",
              address,
            );
          }
          if (mode !== "refresh") {
            const top =
              mode === "pop"
                ? (scrollPositions.current.get(historyEntry.current) ?? 0)
                : 0;
            setViewport({ top });
          }
          setViewer(result.viewer);
          return;
        }
        if (result.kind === "expired") {
          setNotice("expired");
        } else {
          setFailure({ message: "unavailable", requestId: result.requestId });
        }
      } catch {
        setFailure({ message: "network" });
      }
      setViewer(null);
    },
    [fixture, locale, theme],
  );

  useEffect(() => {
    function restoreHistory(event: PopStateEvent) {
      scrollPositions.current.set(historyEntry.current, window.scrollY);
      historyEntry.current =
        typeof event.state?.previewEntry === "number"
          ? event.state.previewEntry
          : ++nextHistoryEntry.current;
      const target =
        previewDestination(location.pathname) ??
        previewDestination(
          new URLSearchParams(location.search).get("returnTo"),
        );
      if (viewer) checkViewer(target, "pop");
      else setDestination(target);
    }

    addEventListener("popstate", restoreHistory);
    return () => removeEventListener("popstate", restoreHistory);
  }, [checkViewer, viewer]);

  function navigate(path: string) {
    const target = previewDestination(path);
    if (target) checkViewer(target, "push");
  }

  function endSession(changeAccount: boolean) {
    fixture.logout();
    setViewer(null);
    setFailure(undefined);
    setScenario("normal");
    setDemoAccount(viewer?.handle === "ada" ? "lu" : "ada");
    setNotice(changeAccount ? undefined : "signedOut");
    setDestination(null);
    history.replaceState({ previewEntry: historyEntry.current }, "", "/login");
  }

  function controls(options?: {
    mail: { code?: string; hasReset: boolean };
    fillCredentials?: () => void;
    openReset: () => void;
  }) {
    return (
      <details className="web2-controls">
        <summary>{copy.demoControls}</summary>
        <div className="web2-stack">
          <label>
            {copy.demoLogin}
            <select
              value={demoAccount}
              onChange={({ currentTarget }) =>
                setDemoAccount(currentTarget.value)
              }
            >
              {demoHandles.map((handle) => (
                <option key={handle} value={handle}>
                  {demoEmail(handle)}
                </option>
              ))}
            </select>
          </label>
          <p>
            {copy.demoPassword} <code>{fixture.passwordFor(demoAccount)}</code>
          </p>
          {options?.fillCredentials && (
            <Button variant="secondary" onClick={options.fillCredentials}>
              {copy.demoCopy}
            </Button>
          )}
          {options?.mail.code && (
            <p>
              {copy.demoCode}{" "}
              <code data-testid="fixture-code">{options.mail.code}</code>
            </p>
          )}
          {options && (
            <>
              <p>{copy.pendingRecovery}</p>
              {options.mail.hasReset && (
                <>
                  <p>
                    {copy.demoResetPassword} <code>{demoResetPassword}</code>
                  </p>
                  <Button variant="secondary" onClick={options.openReset}>
                    {copy.openReset}
                  </Button>
                </>
              )}
            </>
          )}
          <label>
            {copy.demoScenario}
            <select
              value={scenario}
              onChange={({ currentTarget }) => {
                const selected =
                  scenarios.find((value) => value === currentTarget.value) ??
                  "normal";
                setScenario(selected);
                fixture.arm(selected);
                if (viewer) checkViewer(destination, "refresh");
              }}
            >
              {scenarios.map((value) => (
                <option key={value} value={value}>
                  {copy[value]}
                </option>
              ))}
            </select>
          </label>
          {options?.mail.code && (
            <div className="web2-stack">
              <p>{copy.demoClock}</p>
              <div className="web2-actions">
                {[60, 299, 300].map((seconds) => (
                  <Button
                    variant="secondary"
                    key={seconds}
                    onClick={() => fixture.advance(seconds)}
                  >
                    {seconds} s
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </details>
    );
  }

  const preferences = (
    <Preferences
      locale={locale}
      theme={theme}
      setLocale={setLocale}
      setTheme={setTheme}
    />
  );
  return (
    <div className="web2-root">
      {!viewer && (
        <a className="cc-skip" href="#web2-main">
          {copy.skip}
        </a>
      )}
      {failure ? (
        <>
          <main
            id="web2-main"
            tabIndex={-1}
            className="web2-failure web2-stack"
            aria-label={copy[failure.message]}
          >
            <Notice
              tone="error"
              title={copy[failure.message]}
              detail={
                failure.requestId && `${copy.support} ${failure.requestId}`
              }
              live
            />
            <Button onClick={() => checkViewer(destination)}>
              {copy.retry}
            </Button>
            <Button variant="quiet" onClick={() => endSession(true)}>
              {copy.backLogin}
            </Button>
          </main>
          {controls()}
        </>
      ) : viewer ? (
        <>
          <ProductPreview
            key={viewer.id}
            viewer={viewer}
            member={profiles.profile(viewer.handle)}
            feedPost={profiles.feedPost()}
            locale={locale}
            destination={destination ?? `/profile/${viewer.handle}`}
            navigate={navigate}
            logout={endSession}
            fallback={fallback}
          >
            <ProfileScreen
              key={destination}
              viewer={viewer}
              locale={locale}
              destination={destination ?? `/profile/${viewer.handle}`}
              navigate={navigate}
              actions={profiles}
            />
          </ProductPreview>
          {preferences}
          {controls()}
        </>
      ) : (
        <AuthScreen
          locale={locale}
          actions={actions}
          authenticated={() => checkViewer(destination)}
          demoEmail={demoEmail(demoAccount)}
          demoPassword={fixture.passwordFor(demoAccount)}
          signupPassword={demoPassword}
          notice={notice}
          preferences={preferences}
          mailbox={() => ({
            code: fixture.code,
            hasReset: fixture.hasResetMail,
          })}
          renderPreviewControls={controls}
        />
      )}
      <p className="web2-preview-label">{copy.fixture}</p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Preview />);
