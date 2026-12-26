"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@repo/ui/button";
import { TextField } from "@repo/ui/text-field";
import type { Locale } from "../../lib/i18n";
import { messages } from "../../lib/i18n";
import { web2Copy } from "./copy";
import {
  completeIdentity,
  recoverIdentity,
  resendIdentity,
  startIdentity,
  verifyIdentity,
} from "./identity-flow";
import type { Challenge, LoginReply, PrimaryProof } from "./identity-flow";
import { IdentityError } from "./session";
import { safeDestination } from "./viewer";

type PendingChallenge = {
  step: "SIGN_IN_CODE" | "VERIFY_EMAIL";
  challenge: Challenge;
};

export function LiveEntry({
  locale,
  provider,
}: {
  locale: Locale;
  provider?: PrimaryProof;
}) {
  const entry = messages[locale];
  const copy = web2Copy[locale];
  const [stage, setStage] = useState<
    "login" | "signup" | "code" | "handle" | "recovery" | "sent"
  >("login");
  const [pending, setPending] = useState<PendingChallenge>();
  const [issue, setIssue] = useState("");
  // The last attempt closed this device's offline access before it failed.
  const [retired, setRetired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState(() => Date.now());
  const [retryAt, setRetryAt] = useState(0);
  const active = useRef(false);
  const cancelled = useRef<AbortSignal>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const focusAfterResend = useRef(false);
  const first = useRef(true);

  // Leaving the page cancels a sign-in that is still waiting, for example for
  // the provider. Its late answer must not start a session.
  useEffect(() => {
    let lifetime: AbortController;
    const enter = () => {
      lifetime = new AbortController();
      cancelled.current = lifetime.signal;
    };
    const leave = () => lifetime.abort();
    enter();
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", enter);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", enter);
      leave();
    };
  }, []);

  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [stage]);

  useEffect(() => {
    if (stage !== "code" || busy || !focusAfterResend.current) return;
    focusAfterResend.current = false;
    code.current?.focus();
  }, [stage, busy, pending?.challenge.id]);

  useEffect(() => {
    if (stage !== "code") return;
    const timer = setInterval(() => setTime(Date.now()), 250);
    return () => clearInterval(timer);
  }, [stage]);

  function move(next: typeof stage) {
    setIssue("");
    setRetired(false);
    setStage(next);
  }

  function accept(result: LoginReply) {
    switch (result.step) {
      case "SIGN_IN_CODE":
      case "VERIFY_EMAIL":
        setTime(Date.now());
        setPending({ step: result.step, challenge: result.challenge });
        move("code");
        break;
      case "CHOOSE_HANDLE":
        setPending(undefined);
        move("handle");
        break;
      case "SIGNED_IN":
        location.assign(safeDestination(result.returnTo) ?? "/training");
        break;
      default:
        throw new IdentityError("UNAVAILABLE");
    }
  }

  async function run(operation: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setIssue("");
    setRetired(false);
    try {
      await operation();
    } catch (error) {
      const reason = error instanceof IdentityError ? error.code : "NETWORK";
      if (error instanceof IdentityError && error.retryAfter)
        setRetryAt(Date.now() + error.retryAfter * 1000);
      setIssue(reason);
      setRetired(error instanceof IdentityError && error.retired);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "");
    void run(async () => {
      if (stage === "recovery") {
        await recoverIdentity(field("email"));
        move("sent");
      } else if ((stage === "login" || stage === "signup") && provider) {
        const password = field("password");
        form.delete("password");
        accept(
          await startIdentity(
            provider,
            {
              method: "PASSWORD",
              email: field("email"),
              password,
              create: stage === "signup",
            },
            new URLSearchParams(location.search).get("returnTo") ?? undefined,
            cancelled.current,
          ),
        );
      } else if (stage === "code" && pending?.challenge.id) {
        accept(
          await verifyIdentity(
            pending.step,
            pending.challenge.id,
            field("code"),
            cancelled.current,
          ),
        );
      } else if (stage === "handle") {
        accept(
          await completeIdentity(
            {
              handle: field("handle"),
              displayName: field("displayName"),
              ageConfirmed: form.has("age"),
            },
            cancelled.current,
          ),
        );
      }
    });
  }

  // Resolved while rendering, so a visible error follows a language change.
  const issues: Record<string, string> = {
    ACCOUNT_EXISTS: copy.accountExists,
    HANDLE_TAKEN: copy.handleTaken,
    HANDLE_INVALID: copy.handleInvalid,
    PROOF_REJECTED: copy.invalidCredentials,
    CODE_REJECTED: copy.codeInvalid,
    LOGIN_EXPIRED: copy.codeExpired,
    NETWORK: copy.network,
    VIEWS_OPEN: copy.viewsOpen,
    SESSION_BUSY: copy.sessionBusy,
    SIGNED_OUT: copy.signedOutMeanwhile,
  };
  const challenge = pending?.challenge;
  const resendAt = Math.max(
    Date.parse(challenge?.resendAvailableAt ?? "") || 0,
    retryAt,
  );
  const remaining = Math.max(0, Math.ceil((resendAt - time) / 1000));
  const canVerify =
    !!challenge?.id && time < Date.parse(challenge.expiresAt ?? "");
  const title = {
    login: entry.heading,
    signup: copy.create,
    code: pending?.step === "VERIFY_EMAIL" ? copy.verify : copy.challenge,
    handle: copy.handleTitle,
    recovery: copy.recovery,
    sent: copy.recoverySent,
  }[stage];
  return (
    <>
      <div>
        <h1 id="sign-in-title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p className="entry-instruction">
          {stage === "sent"
            ? copy.recoveryNeutral
            : stage === "recovery"
              ? copy.recoveryIntro
              : stage === "login"
                ? entry.instruction
                : undefined}
        </p>
      </div>
      {stage !== "sent" && (
        <form
          onSubmit={submit}
          aria-labelledby="sign-in-title"
          aria-describedby={
            stage === "login" && !provider ? "sign-in-status" : undefined
          }
        >
          <fieldset disabled={busy || (!provider && stage === "login")}>
            {(stage === "login" ||
              stage === "signup" ||
              stage === "recovery") && (
              <TextField
                label={entry.email}
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            )}
            {(stage === "login" || stage === "signup") && (
              <TextField
                label={entry.password}
                name="password"
                type="password"
                autoComplete={
                  stage === "login" ? "current-password" : "new-password"
                }
                required
              />
            )}
            {stage === "code" && (
              <TextField
                key={challenge?.id}
                ref={code}
                label={copy.code}
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                disabled={!canVerify}
                required
              />
            )}
            {stage === "handle" && (
              <>
                <TextField
                  label={copy.displayName}
                  name="displayName"
                  required
                  maxLength={50}
                />
                <TextField
                  label={copy.handle}
                  name="handle"
                  required
                  pattern="[A-Za-z0-9_]{3,20}"
                />
                <label>
                  <input type="checkbox" name="age" required />{" "}
                  {locale === "pt-BR"
                    ? "Confirmo que tenho a idade mínima exigida."
                    : "I confirm that I meet the minimum age requirement."}
                </label>
              </>
            )}
            <Button type="submit" disabled={stage === "code" && !canVerify}>
              {stage === "login"
                ? entry.signIn
                : stage === "signup"
                  ? copy.create
                  : locale === "pt-BR"
                    ? "Continuar"
                    : "Continue"}
            </Button>
          </fieldset>
        </form>
      )}
      {stage === "login" && provider && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              accept(
                await startIdentity(
                  provider,
                  { method: "GOOGLE" },
                  new URLSearchParams(location.search).get("returnTo") ??
                    undefined,
                  cancelled.current,
                ),
              );
            })
          }
        >
          Google
        </Button>
      )}
      {stage === "code" && pending && (
        <Button
          variant="secondary"
          disabled={busy || remaining > 0}
          onClick={() =>
            void run(async () => {
              const reply = await resendIdentity(cancelled.current);
              if (
                reply.step === "SIGN_IN_CODE" ||
                reply.step === "VERIFY_EMAIL"
              ) {
                focusAfterResend.current = !!reply.challenge.id;
              }
              accept(reply);
            })
          }
        >
          {remaining ? copy.resendIn(remaining) : copy.resend}
        </Button>
      )}
      {stage === "login" ? (
        <div className="entry-actions">
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => move("recovery")}
          >
            {copy.recovery}
          </Button>
          {provider && (
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => move("signup")}
            >
              {copy.create}
            </Button>
          )}
        </div>
      ) : (
        <Button
          variant="quiet"
          disabled={busy}
          onClick={() => {
            setPending(undefined);
            move("login");
          }}
        >
          {copy.backLogin}
        </Button>
      )}
      {issue && (
        <div role="alert">
          <p>{issues[issue] ?? copy.unavailable}</p>
          {retired && <p>{copy.offlineRetired}</p>}
        </div>
      )}
    </>
  );
}
