import { LoginArtwork } from "../../components/login-artwork";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { Brand } from "../../components/brand";
import { Notice } from "@repo/ui/feedback";
import { TextField } from "@repo/ui/text-field";
import { messages, type Locale } from "../../lib/i18n";
import { web2Copy } from "./copy";

type Issue =
  | "accountExists"
  | "handleTaken"
  | "handleInvalid"
  | "invalidCredentials"
  | "codeExpired"
  | "codeInvalid"
  | "codeLocked"
  | "googleDenied"
  | "resetInvalid"
  | "unavailable"
  | "network"
  | "passwordMismatch"
  | "demoPasswordRequired";

type Challenge = {
  purpose: "verify" | "challenge";
  email: string;
  issuedAt: number;
  expiresAt: number;
};

type AuthActions = {
  now: () => number;
  register: (fields: {
    name: string;
    email: string;
    handle: string;
  }) => Challenge | Issue;
  login: (email: string, password: string) => Challenge | Issue;
  submitCode: (code: string) => Issue | undefined;
  resend: () => Challenge | Issue;
  cancelChallenge: () => void;
  recover: (email: string) => Issue | undefined;
  reset: (password: string) => Issue | undefined;
  canReset: () => boolean;
  google: (linked: boolean) => Issue | undefined;
};

type Phase =
  | "login"
  | "signup"
  | "handle"
  | "code"
  | "recovery"
  | "recoverySent"
  | "reset"
  | "resetInvalid"
  | "google";

type Mailbox = {
  code?: string;
  hasReset: boolean;
};

function readField(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

export function AuthScreen({
  locale,
  actions,
  authenticated,
  notice,
  demoPassword,
  demoEmail,
  mailbox,
  renderPreviewControls,
  signupPassword,
  preferences,
}: {
  locale: Locale;
  actions: AuthActions;
  authenticated: () => void;
  notice?: "expired" | "signedOut";
  demoPassword: string;
  signupPassword: string;
  preferences: ReactNode;
  demoEmail: string;
  mailbox: () => Mailbox;
  renderPreviewControls: (options: {
    mail: Mailbox;
    fillCredentials?: () => void;
    openReset: () => void;
  }) => ReactNode;
}) {
  const copy = web2Copy[locale];
  const entry = messages[locale];
  const passwordToggle = { show: copy.showPassword, hide: copy.hidePassword };
  const [phase, setPhase] = useState<Phase>("login");
  const [registration, setRegistration] = useState({ name: "", email: "" });
  const [challenge, setChallenge] = useState<Challenge>();
  const [codeLocked, setCodeLocked] = useState(false);
  const [issue, setIssue] = useState<Issue>();
  const [feedback, setFeedback] = useState<
    "codeSent" | "resetDone" | "googleCancelled"
  >();
  const [pending, setPending] = useState(false);
  const [showNotice, setShowNotice] = useState(true);
  const [clock, setClock] = useState(actions.now);
  const heading = useRef<HTMLHeadingElement>(null);
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = useRef(false);

  useEffect(() => {
    heading.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (phase === "code" && feedback === "codeSent" && !pending) {
      codeInput.current?.focus();
    }
  }, [phase, feedback, pending]);

  useEffect(() => {
    const id = challenge
      ? setInterval(() => setClock(actions.now()), 250)
      : undefined;
    return () => {
      if (id) clearInterval(id);
    };
  }, [challenge, actions]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function go(phase: Phase) {
    setIssue(undefined);
    setFeedback(undefined);
    setShowNotice(false);
    setPhase(phase);
  }

  function enterCode(task: Challenge) {
    setClock(actions.now());
    setChallenge(task);
    setCodeLocked(false);
    go("code");
  }

  function run(work: () => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setIssue(undefined);
    setFeedback(undefined);
    setShowNotice(false);
    timer.current = setTimeout(() => {
      inFlight.current = false;
      setPending(false);
      work();
    }, 200);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "code" && (!remaining || codeLocked)) return;
    const form = new FormData(event.currentTarget);
    const address = readField(form, "email").trim().toLowerCase();

    if (phase === "signup") {
      const name = readField(form, "name").trim();
      if (!name) return;
      const input = event.currentTarget.elements.namedItem(
        "password",
      ) as HTMLInputElement;
      if (input.value !== signupPassword) {
        setIssue("demoPasswordRequired");
        return;
      }
      setRegistration({ name, email: address });
      go("handle");
      return;
    }

    run(() => {
      switch (phase) {
        case "login":
        case "handle": {
          const result =
            phase === "login"
              ? actions.login(address, readField(form, "password"))
              : actions.register({
                  ...registration,
                  handle: readField(form, "handle"),
                });
          if (typeof result === "string") {
            setIssue(result);
          } else {
            setRegistration({ name: "", email: "" });
            enterCode(result);
          }
          break;
        }
        case "code": {
          const result = actions.submitCode(readField(form, "code"));
          if (result === "codeLocked") setCodeLocked(true);
          else if (result) setIssue(result);
          else authenticated();
          break;
        }
        case "recovery": {
          const result = actions.recover(address);
          if (result) setIssue(result);
          else go("recoverySent");
          break;
        }
        case "reset": {
          const result =
            readField(form, "password") === readField(form, "confirmation")
              ? actions.reset(readField(form, "password"))
              : "passwordMismatch";
          if (result) setIssue(result);
          else {
            go("login");
            setFeedback("resetDone");
          }
          break;
        }
      }
    });
  }

  const verifying = challenge?.purpose === "verify";
  const remaining = challenge
    ? Math.max(0, Math.ceil((challenge.expiresAt - clock) / 1000))
    : 0;
  const cooldown = challenge
    ? Math.max(0, Math.ceil((challenge.issuedAt + 60_000 - clock) / 1000))
    : 0;
  const countdown = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
  const headingText = {
    login: entry.heading,
    signup: copy.create,
    handle: copy.handleTitle,
    code: verifying ? copy.verify : copy.challenge,
    recovery: copy.recovery,
    recoverySent: copy.recoverySent,
    reset: copy.reset,
    resetInvalid: copy.resetInvalid,
    google: copy.googleTitle,
  }[phase];
  const intro = {
    login: copy.signInIntro,
    signup: copy.signupIntro,
    handle: copy.handleIntro,
    recovery: copy.recoveryIntro,
    recoverySent: copy.recoveryNeutral,
    reset: copy.passwordHint,
    resetInvalid: undefined,
    google: copy.googleIntro,
    code: undefined,
  }[phase];

  const handleError = issue === "handleInvalid" || issue === "handleTaken";
  const codeError = issue === "codeInvalid";
  const passwordError = issue === "passwordMismatch";
  const generalIssue =
    issue &&
    !handleError &&
    !codeError &&
    !passwordError &&
    issue !== "codeExpired";
  const formPhase =
    phase !== "google" && phase !== "recoverySent" && phase !== "resetInvalid";

  function chooseGoogle(linked: boolean) {
    run(() => {
      const result = actions.google(linked);
      if (result) setIssue(result);
      else authenticated();
    });
  }

  return (
    <>
      <header className="entry-header" data-signed-out="">
        {phase === "login" ? (
          <Brand />
        ) : (
          <>
            <Button
              variant="quiet"
              aria-label={copy.back}
              disabled={pending}
              onClick={() => {
                if (phase === "code") {
                  actions.cancelChallenge();
                  setChallenge(undefined);
                }
                go(phase === "handle" ? "signup" : "login");
              }}
            >
              <Icon name="back" />
            </Button>
            <Brand />
          </>
        )}
        {preferences}
      </header>
      <main className="web2-auth entry-main" id="web2-main" tabIndex={-1}>
        <section
          className="entry-login web2-enter"
          key={phase}
          aria-labelledby="auth-heading"
        >
          {(phase === "login" || phase === "signup") && (
            <LoginArtwork />
          )}
          <div>
            {phase !== "signup" && phase !== "login" && (
              <div className="web2-auth-stamp" aria-hidden="true">
                <Icon
                  name={
                    phase === "handle" || phase === "google"
                      ? "profile"
                      : phase === "code" || phase === "recoverySent"
                        ? "mail"
                        : "lock"
                  }
                />
              </div>
            )}
            <h1 id="auth-heading" tabIndex={-1} ref={heading}>
              {headingText}
            </h1>
            {intro && <p className="entry-instruction">{intro}</p>}
            {phase === "code" && challenge && (
              <p className="entry-instruction">
                {verifying ? copy.verifyIntro : copy.challengeIntro}{" "}
                <strong>{challenge.email}</strong>.
              </p>
            )}
          </div>
          {showNotice && notice && <Notice tone="info" title={copy[notice]} />}
          {feedback && (
            <Notice
              tone={feedback === "googleCancelled" ? "info" : "success"}
              title={copy[feedback]}
              live
            />
          )}
          {generalIssue && <Notice tone="error" title={copy[issue]} live />}
          {phase === "code" && (!remaining || issue === "codeExpired") && (
            <Notice tone="error" title={copy.codeExpired} live />
          )}
          {formPhase && (
            <form
              onSubmit={onSubmit}
              aria-labelledby="auth-heading"
              aria-busy={pending || undefined}
            >
              <fieldset disabled={pending}>
                {phase === "signup" && (
                  <TextField
                    name="name"
                    label={copy.displayName}
                    autoComplete="name"
                    defaultValue={registration.name}
                    required
                    maxLength={60}
                    pattern=".*\S.*"
                  />
                )}
                {(phase === "login" ||
                  phase === "signup" ||
                  phase === "recovery") && (
                  <TextField
                    ref={email}
                    name="email"
                    label={entry.email}
                    type="email"
                    autoComplete="email"
                    defaultValue={
                      phase === "signup" ? registration.email : undefined
                    }
                    required
                    maxLength={120}
                  />
                )}
                {(phase === "login" || phase === "signup") && (
                  <TextField
                    ref={password}
                    name="password"
                    label={entry.password}
                    type="password"
                    passwordToggle={passwordToggle}
                    autoComplete={
                      phase === "login" ? "current-password" : "new-password"
                    }
                    required
                  />
                )}
                {phase === "handle" && (
                  <TextField
                    name="handle"
                    label={copy.handle}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    hint={copy.handleHint}
                    error={handleError ? copy[issue] : undefined}
                    onChange={() => {
                      if (handleError) setIssue(undefined);
                    }}
                    required
                    maxLength={24}
                  />
                )}
                {phase === "code" && (
                  <>
                    <TextField
                      className="web2-code"
                      ref={codeInput}
                      name="code"
                      label={copy.code}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      error={
                        codeLocked
                          ? copy.codeLocked
                          : codeError
                            ? copy.codeInvalid
                            : undefined
                      }
                    />
                    {remaining > 0 && (
                      <p className="web2-clock">
                        {copy.remaining} <span>{countdown}</span>
                      </p>
                    )}
                  </>
                )}
                {phase === "reset" && (
                  <>
                    <TextField
                      name="password"
                      label={copy.newPassword}
                      type="password"
                      passwordToggle={passwordToggle}
                      autoComplete="new-password"
                      required
                      minLength={15}
                    />
                    <TextField
                      name="confirmation"
                      label={copy.confirmPassword}
                      type="password"
                      passwordToggle={passwordToggle}
                      autoComplete="new-password"
                      required
                      error={passwordError ? copy[issue] : undefined}
                    />
                  </>
                )}
                {phase === "login" && (
                  <Button
                    className="web2-form-link"
                    variant="quiet"
                    onClick={() => go("recovery")}
                  >
                    {copy.forgot}
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={phase === "code" && (!remaining || codeLocked)}
                >
                  {pending
                    ? copy.working
                    : {
                        login: entry.signIn,
                        signup: copy.continue,
                        handle: copy.create,
                        code: verifying
                          ? copy.verifyAction
                          : copy.challengeAction,
                        recovery: copy.sendReset,
                        reset: copy.resetAction,
                      }[phase]}
                </Button>
              </fieldset>
            </form>
          )}
          {phase === "login" && (
            <>
              <div className="web2-divider">{copy.or}</div>
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => go("google")}
              >
                <span className="web2-google" aria-hidden="true">
                  G
                </span>
                {copy.google}
              </Button>
            </>
          )}
          {phase === "google" && (
            <div className="web2-stack">
              <Button disabled={pending} onClick={() => chooseGoogle(true)}>
                {copy.googleTrusted}
              </Button>
              <Button
                disabled={pending}
                variant="secondary"
                onClick={() => chooseGoogle(false)}
              >
                {copy.googleUnlinked}
              </Button>
              <Button
                disabled={pending}
                variant="quiet"
                onClick={() => {
                  go("login");
                  setFeedback("googleCancelled");
                }}
              >
                {copy.cancel}
              </Button>
            </div>
          )}
          {phase === "code" && (
            <Button
              variant="quiet"
              className="web2-resend"
              disabled={pending || cooldown > 0}
              onClick={() =>
                run(() => {
                  const result = actions.resend();
                  if (typeof result === "string") {
                    setIssue(result);
                  } else if (result.issuedAt !== challenge?.issuedAt) {
                    setChallenge(result);
                    setClock(actions.now());
                    setCodeLocked(false);
                    if (codeInput.current) codeInput.current.value = "";
                    setFeedback("codeSent");
                  }
                })
              }
            >
              {cooldown ? copy.resendIn(cooldown) : copy.resend}
            </Button>
          )}
          {(phase === "login" || phase === "signup") && (
            <p className="web2-auth-footer">
              {phase === "login" ? copy.newHere : copy.haveAccount}{" "}
              <Button
                variant="quiet"
                disabled={pending}
                onClick={() => go(phase === "login" ? "signup" : "login")}
              >
                {phase === "login" ? copy.create : entry.signIn}
              </Button>
            </p>
          )}
          {phase === "handle" && (
            <Button
              variant="quiet"
              disabled={pending}
              onClick={() => go("signup")}
            >
              {copy.back}
            </Button>
          )}
          {(phase === "code" ||
            phase === "recovery" ||
            phase === "recoverySent" ||
            phase === "reset" ||
            phase === "resetInvalid") && (
            <Button
              variant="quiet"
              disabled={pending}
              onClick={() => {
                actions.cancelChallenge();
                setChallenge(undefined);
                go("login");
              }}
            >
              {copy.backLogin}
            </Button>
          )}
        </section>
      </main>
      {renderPreviewControls({
        mail: mailbox(),
        openReset: () => go(actions.canReset() ? "reset" : "resetInvalid"),
        fillCredentials:
          !pending && (phase === "login" || phase === "signup")
            ? () => {
                if (email.current && phase === "login")
                  email.current.value = demoEmail;
                if (password.current) {
                  password.current.value =
                    phase === "signup" ? signupPassword : demoPassword;
                  (phase === "signup"
                    ? password.current
                    : email.current
                  )?.focus();
                }
              }
            : undefined,
      })}
    </>
  );
}
