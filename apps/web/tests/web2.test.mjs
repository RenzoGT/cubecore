/* global document, getComputedStyle, history, PopStateEvent, window */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { startPreview } from "./web2/server.mjs";
import { AuthFixture } from "./web2/auth-fixture.ts";
import { readViewer } from "../features/web2/viewer.ts";

const [, , toolsDirectory, captureDirectory] = process.argv;
if (!toolsDirectory)
  throw new Error("Pass the isolated tools directory. See apps/web/README.md.");
const requireTools = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { chromium, firefox, webkit, devices } = requireTools("playwright");
const axePath = requireTools.resolve("axe-core/axe.min.js");
const engines = { chromium, firefox, webkit };
// eslint-disable-next-line turbo/no-undeclared-env-vars -- This runner is invoked directly with Node.
const engine = process.env.WEB2_BROWSER ?? "chromium";
const desktop = { viewport: { width: 1440, height: 900 } };
const { defaultBrowserType: phoneEngine, ...phone } = devices["iPhone 13"];
const mobile =
  phoneEngine === engine || engine === "chromium"
    ? phone
    : {
        viewport: phone.viewport,
        hasTouch: true,
        deviceScaleFactor: phone.deviceScaleFactor,
      };
const password = "CubeCore-demo-24";
let preview;
let browser;

before(async () => {
  if (captureDirectory) await mkdir(captureDirectory, { recursive: true });
  preview = await startPreview(toolsDirectory);
  browser = await engines[engine].launch(
    engine === "chromium" ? { channel: "chrome" } : {},
  );
  console.log(`${engine} ${browser.version()} on ${process.platform}`);
});

after(async () => {
  await browser?.close();
  await preview?.close();
});

async function withPage(options, run) {
  const context = await browser.newContext(options);
  await context.addInitScript({ path: axePath });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

function open(page, path = "/", lang = "en", theme = "light") {
  const address = new URL(path, preview.url);
  address.searchParams.set("lang", lang);
  address.searchParams.set("theme", theme);
  return page.goto(address.href);
}

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

function heading(page, name) {
  return page.getByRole("heading", { name, exact: true }).waitFor();
}

async function controls(page, english = true) {
  const summary = page.locator(".web2-controls > summary");
  assert.equal(
    await summary.innerText(),
    english ? "Preview controls" : "Controles do preview",
  );
  if (await summary.evaluate((node) => !node.parentElement.open))
    await summary.click();
  return page.locator(".web2-controls");
}

async function confirmationCode(page, english) {
  await controls(page, english);
  return page.getByTestId("fixture-code").innerText();
}

async function beginPasswordLogin(
  page,
  handle = "ada",
  english = true,
  secret = password,
) {
  await page
    .getByLabel(english ? "Email address" : "Endereço de e-mail")
    .fill(`${handle}@cubecore.example`);
  await page
    .getByLabel(english ? "Password" : "Senha", { exact: true })
    .fill(secret);
  await button(page, english ? "Sign in" : "Entrar").click();
  await heading(page, english ? "Check your email" : "Confira seu e-mail");
}

async function login(page, handle = "ada", english = true, secret = password) {
  await beginPasswordLogin(page, handle, english, secret);
  const code = await confirmationCode(page, english);
  await page
    .getByLabel(english ? "Verification code" : "Código de verificação")
    .fill(code);
  await button(
    page,
    english ? "Confirm and sign in" : "Confirmar e entrar",
  ).click();
  await page.locator(".web2-account-bar").waitFor();
}

async function accountAction(page, name = "Switch account") {
  await page.locator(".web2-account-menu summary").click();
  await button(page, name).click();
  await heading(page, "Sign in to CubeCore");
}

async function internalPath(page, path) {
  await page.evaluate((value) => {
    history.pushState(null, "", value);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}

async function visitMember(page, name) {
  await page.getByRole("link", { name: "Members", exact: true }).click();
  await page.getByRole("link", { name, exact: true }).click();
  await heading(page, name);
}

async function capture(page, file) {
  if (!captureDirectory) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: join(captureDirectory, `${file}.png`),
    fullPage: true,
    animations: "disabled",
  });
}

async function noOverflow(page) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    page.url(),
  );
}

async function axe(page) {
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
    return result.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => ({
        target: node.target,
        detail: node.failureSummary,
      })),
    }));
  });
  assert.deepEqual(violations, []);
}

test("AUTH-01 to AUTH-03: fixture challenge at the exact expiry boundary and replay", () => {
  let time = Date.parse("2026-12-18T16:00:00Z");
  const registered = new AuthFixture();
  const separateBrowser = new AuthFixture();
  registered.now = () => time;
  const account = {
    name: "Bia Cuber",
    email: "bia@cubecore.example",
    handle: "bia",
  };

  assert.equal(registered.register(account).purpose, "verify");
  assert.equal(readViewer(registered.viewerResponse()).kind, "expired");
  const code = registered.code;
  assert.equal(separateBrowser.submitCode(code), "codeExpired");
  time += 299_000;
  assert.equal(registered.submitCode(code), undefined);
  assert.equal(readViewer(registered.viewerResponse()).kind, "ready");
  assert.equal(registered.submitCode(code), "codeExpired");
  assert.equal(
    registered.register({ ...account, handle: "BIA" }),
    "handleTaken",
  );

  registered.logout();
  assert.equal(registered.login(account.email, password).purpose, "challenge");
  const deadlineCode = registered.code;
  time += 300_000;
  assert.equal(registered.submitCode(deadlineCode), "codeExpired");
  assert.equal(readViewer(registered.viewerResponse()).kind, "expired");
});

test("AUTH-01 / PROFILE-01: normalized handle conflict and verification before session", async () => {
  await withPage(desktop, async (page) => {
    await open(page, "/", "pt-BR", "light");
    await button(page, "Criar conta").click();
    await page.getByLabel("Nome de exibição").fill("Bia Cubista");
    await page.getByLabel("Endereço de e-mail").fill("bia@cubecore.example");
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await capture(page, "signup-desktop-light-pt");
    await button(page, "Continuar").click();
    await page.getByLabel("Nome de usuário", { exact: true }).fill("ADA");
    await button(page, "Criar conta").click();
    await page.getByText("Esse nome de usuário já está em uso.").waitFor();
    assert.equal(
      await page.getByLabel("Nome de usuário", { exact: true }).inputValue(),
      "ADA",
    );
    await page.getByLabel("Nome de usuário", { exact: true }).fill("Bia");
    await page
      .getByText("Esse nome de usuário já está em uso.")
      .waitFor({ state: "hidden" });
    await capture(page, "username-desktop-light-pt");
    await button(page, "Criar conta").click();
    await heading(page, "Verifique seu e-mail");
    assert.equal(await page.locator(".web2-account-bar").count(), 0);
    await page
      .getByLabel("Código de verificação")
      .fill(await confirmationCode(page, false));
    await button(page, "Verificar e-mail").click();
    await heading(page, "Bia Cubista");
    assert.equal(new URL(page.url()).pathname, "/profile/bia");
    await page.getByText("Ainda não há estatísticas de treino.").waitFor();
    assert.equal(
      await page.evaluate(
        () => window.localStorage.length + window.sessionStorage.length,
      ),
      0,
    );
  });
});

test("AUTH-02 / AUTH-03: challenge gates, attempts, resend, mail outage and time boundary", async () => {
  await withPage(mobile, async (page) => {
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await open(page, "/", "en", "dark");
    await beginPasswordLogin(page);
    assert.equal(await button(page, "Continue with Google").count(), 0);
    assert.equal(await page.locator(".web2-account-bar").count(), 0);
    await capture(page, "challenge-mobile-dark-en");
    const oldCode = await confirmationCode(page, true);
    const input = page.getByLabel("Verification code");
    for (let attempt = 1; attempt <= 5; attempt++) {
      await input.fill("000000");
      await button(page, "Confirm and sign in").click();
      await page
        .getByText(
          attempt === 5 ? /Too many attempts/ : /This code doesn’t match/,
        )
        .waitFor();
    }
    assert.ok(await button(page, "Confirm and sign in").isDisabled());
    await button(page, "300 s").click();
    await page
      .getByText("This code expired. Request a new one to continue.")
      .waitFor();
    await page.getByLabel("Next request scenario").selectOption("service");
    await button(page, "Resend code").click();
    await page
      .getByText("Service temporarily unavailable", { exact: true })
      .waitFor();
    await button(page, "Resend code").click();
    await page.getByText("A new code was sent.").waitFor();
    const freshCode = await confirmationCode(page, true);
    assert.notEqual(freshCode, oldCode);
    await input.fill(oldCode);
    await button(page, "Confirm and sign in").click();
    await page.getByText(/This code doesn’t match/).waitFor();
    await button(page, "299 s").click();
    await page.getByText("0:01", { exact: true }).waitFor();
    await input.fill(freshCode);
    await button(page, "Confirm and sign in").click();
    await heading(page, "Ada Cuber");
  });
});

test("AUTH-03 review: a failed resend keeps an unexpired challenge locked", async () => {
  await withPage(mobile, async (page) => {
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await open(page);
    await beginPasswordLogin(page);
    const oldCode = await confirmationCode(page, true);
    const input = page.getByLabel("Verification code");
    const confirm = button(page, "Confirm and sign in");
    const resend = button(page, "Resend code");

    for (let attempt = 1; attempt <= 5; attempt++) {
      await input.fill("000000");
      await confirm.click();
      await page
        .getByText(
          attempt === 5 ? /Too many attempts/ : /This code doesn’t match/,
        )
        .waitFor();
    }
    assert.ok(await confirm.isDisabled());

    await button(page, "60 s").click();
    await page.getByText("4:00", { exact: true }).waitFor();
    await page.getByLabel("Next request scenario").selectOption("service");
    await resend.click();
    await page
      .getByText("Service temporarily unavailable", { exact: true })
      .waitFor();
    assert.equal(await confirmationCode(page, true), oldCode);
    assert.ok(
      await confirm.isDisabled(),
      "The still-active code must stay locked after a failed resend.",
    );
    await page.getByText(/Too many attempts/).waitFor();

    await resend.click();
    await page.getByText("A new code was sent.").waitFor();
    const replacementCode = await confirmationCode(page, true);
    assert.notEqual(replacementCode, oldCode);
    assert.ok(await confirm.isEnabled());
    await input.fill(replacementCode);
    await confirm.click();
    await heading(page, "Ada Cuber");
  });
});

test("AUTH-03 review: a keyboard resend returns focus to the empty code field", async () => {
  await withPage(desktop, async (page) => {
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await open(page);
    await beginPasswordLogin(page);
    const oldCode = await confirmationCode(page, true);
    const input = page.getByLabel("Verification code");
    await input.fill(oldCode);
    await button(page, "60 s").click();
    await button(page, "Resend code").press("Enter");
    await page.getByText("A new code was sent.").waitFor();
    assert.equal(await input.inputValue(), "");
    assert.ok(
      await input.evaluate((element) => element === document.activeElement),
      "The code field must receive keyboard focus after resend.",
    );
    const replacementCode = await confirmationCode(page, true);
    assert.notEqual(replacementCode, oldCode);
    await page.keyboard.type(replacementCode);
    assert.equal(await input.inputValue(), replacementCode);
    await page.keyboard.press("Enter");
    await heading(page, "Ada Cuber");
  });
});

test("AUTH-04 / AUTH-05: Google collision and cancellation, neutral recovery and fresh sign-in", async () => {
  await withPage(desktop, async (page) => {
    await open(page);
    await button(page, "Continue with Google").click();
    await button(page, "Same email · Unlinked identity").click();
    await page
      .getByText(
        "This Google identity needs to be linked by the account owner.",
      )
      .waitFor();
    await button(page, "Cancel").click();
    await page.getByText("Google sign-in was cancelled.").waitFor();
    await button(page, "Continue with Google").click();
    await button(page, "Ada Cuber · Linked identity").click();
    await heading(page, "Ada Cuber");
    await accountAction(page, "Sign out");
    await page.getByText("You signed out.").waitFor();

    const recover = async (email) => {
      await button(page, "Forgot your password?").click();
      await page.getByLabel("Email address").fill(email);
      await button(page, "Send reset link").click();
      await heading(page, "Check your inbox");
      return page.locator(".entry-instruction").innerText();
    };
    const unknown = await recover("unknown@cubecore.example");
    assert.equal(await button(page, "Open simulated reset link").count(), 0);
    await button(page, "Back to sign in").click();
    assert.equal(await recover("ada@cubecore.example"), unknown);
    await controls(page);
    await button(page, "Open simulated reset link").click();
    await heading(page, "Choose a new password");
    // Signed-out screens have no theme control, so the device supplies dark.
    assert.equal(await page.locator('[name="theme"]').count(), 0);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "system";
    });
    await page.locator(".web2-controls[open] > summary").click();
    await capture(page, "reset-desktop-dark-en");
    await page
      .getByLabel("New password", { exact: true })
      .fill("CubeCore-reset-24");
    await page.getByLabel("Confirm password").fill("CubeCore-reset-25");
    await button(page, "Reset password").click();
    await page.getByText("The passwords do not match.").waitFor();
    await page.getByLabel("Confirm password").fill("CubeCore-reset-24");
    await button(page, "Reset password").click();
    await page.getByText("Password reset. Sign in to continue.").waitFor();
    assert.equal(await button(page, "Open simulated reset link").count(), 0);
    await page.getByLabel("Email address").fill("ada@cubecore.example");
    await page.getByLabel("Password", { exact: true }).fill(password);
    await button(page, "Sign in").click();
    await page
      .getByText("We couldn’t sign you in. Check your email and password.")
      .waitFor();
    await login(page, "ada", true, "CubeCore-reset-24");
    await heading(page, "Ada Cuber");
  });
});

test("AUTH-06 to AUTH-08 / PROFILE-06: safe route, viewer failures, renewal, logout and account isolation", async () => {
  await withPage(desktop, async (page) => {
    const rejected = [
      "https://example.org",
      "//example.org",
      "/\\example.org",
      "/profile/../members",
      "/post/quiet-cross?skip=true",
    ];
    for (const destination of rejected) {
      await open(page, `/login?returnTo=${encodeURIComponent(destination)}`);
      await button(page, "Continue with Google").click();
      await button(page, "Ada Cuber · Linked identity").click();
      await heading(page, "Ada Cuber");
      assert.equal(new URL(page.url()).pathname, "/profile/ada");
    }
    const response = await open(page, "/post/quiet-cross");
    assert.equal(response.headers()["cache-control"], "no-store");
    assert.doesNotMatch(await response.text(), /A quieter cross|Lu Martins/);
    await heading(page, "Sign in to CubeCore");
    await login(page);
    await heading(page, "This page is unavailable");
    assert.equal(new URL(page.url()).pathname, "/post/quiet-cross");
    assert.equal(await page.getByText("A quieter cross").count(), 0);
    await page.getByRole("link", { name: "My profile", exact: true }).click();
    await heading(page, "Ada Cuber");
    await controls(page);
    const scenario = page.getByLabel("Next request scenario");
    for (const [error, notice] of [
      ["offline", "Couldn’t connect. Check your connection and try again."],
      ["service", "Service temporarily unavailable"],
      ["invalidViewer", "Service temporarily unavailable"],
    ]) {
      await scenario.selectOption(error);
      await page
        .getByRole("alert")
        .getByText(notice, { exact: true })
        .waitFor();
      assert.equal(
        await page.getByText("Ada Cuber", { exact: true }).count(),
        0,
      );
      await button(page, "Try again").click();
      await heading(page, "Ada Cuber");
      await controls(page);
    }
    await scenario.selectOption("renew");
    await heading(page, "Ada Cuber");
    for (const denied of ["http401", "gql401"]) {
      await scenario.selectOption(denied);
      await page
        .getByText("Your session expired. Sign in again to continue.")
        .waitFor();
      assert.equal(await page.locator(".web2-account-bar").count(), 0);
      await login(page);
      await controls(page);
    }
    await accountAction(page);
    await login(page, "mio");
    await heading(page, "Mio Santos");
    assert.equal(await page.getByText("8.42 s").count(), 0);
  });
});

test("PROFILE-02 to PROFILE-06: pending, decline, approval, removal and separate statistics visibility", async () => {
  await withPage(desktop, async (page) => {
    await open(page);
    await login(page);
    assert.equal(await button(page, "Follow").count(), 0);
    await visitMember(page, "Lu Martins");
    await heading(page, "This profile is private");
    await button(page, "Request to follow").click();
    await page.getByText("Request pending", { exact: true }).waitFor();
    assert.equal(await button(page, "Request to follow").count(), 0);
    assert.equal(await page.getByText("11.21 s").count(), 0);
    await capture(page, "private-profile-desktop-light-en");
    await accountAction(page);
    await login(page, "mio");
    await visitMember(page, "Lu Martins");
    assert.equal(
      await page.getByRole("button", { name: /^Approve/ }).count(),
      0,
    );
    await accountAction(page);
    await login(page, "lu");
    await page.getByRole("link", { name: /^Requests/ }).click();
    const requests = page.getByRole("region", { name: "Follower requests" });
    await capture(page, "requests-desktop-light-en");
    assert.equal(
      await requests
        .getByRole("button", { name: "Approve · Ada Cuber" })
        .count(),
      1,
    );
    await requests
      .getByRole("button", { name: "Decline · Mio Santos" })
      .click();
    await page.getByText("Request declined.").waitFor();
    await requests.getByRole("button", { name: "Approve · Ada Cuber" }).click();
    await page.getByText("Follower approved.").waitFor();
    await accountAction(page);
    await login(page);
    await visitMember(page, "Lu Martins");
    await page.getByText("11.21 s").waitFor();
    await page.getByRole("link", { name: "Open post" }).click();
    await heading(page, "A quieter cross");
    await accountAction(page);
    await login(page, "lu");
    await page.getByRole("link", { name: /^Requests/ }).click();
    await button(page, "Remove follower").click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await button(page, "Remove follower").click();
    await button(dialog, "Remove follower").click();
    await page.getByText("Follower removed.").waitFor();

    await accountAction(page);
    await login(page);
    await internalPath(page, "/post/quiet-cross");
    await heading(page, "This page is unavailable");
    await accountAction(page);
    await login(page, "lu");

    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Privacy" })
      .click();
    await page
      .getByRole("group", { name: "Profile audience" })
      .getByRole("radio", { name: "All signed-in members" })
      .check();
    await page
      .getByRole("group", { name: "Training statistics audience" })
      .getByRole("radio", { name: "Only me" })
      .check();
    await button(page, "Save changes").click();
    await page.getByText("Privacy settings saved.").waitFor();
    await accountAction(page);
    await login(page);
    await visitMember(page, "Lu Martins");
    await page
      .getByText("This member keeps these statistics private.")
      .waitFor();
    await accountAction(page);
    await login(page, "lu");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Privacy" })
      .click();
    await page
      .getByRole("group", { name: "Profile audience" })
      .getByRole("radio", { name: "Approved followers" })
      .check();
    await button(page, "Save changes").click();
    await page.getByText("Privacy settings saved.").waitFor();
    await accountAction(page);
    await login(page);
    await internalPath(page, "/post/quiet-cross");
    await heading(page, "This page is unavailable");
    await internalPath(page, "/post/nonexistent");
    await heading(page, "This page is unavailable");
  });
});

test("PROFILE-05 review: editing either audience clears the save confirmation", async () => {
  await withPage(mobile, async (page) => {
    await open(page);
    await login(page, "lu");
    const privacy = page
      .getByRole("navigation")
      .getByRole("link", { name: "Privacy" });
    const profileAudience = page.getByRole("group", {
      name: "Profile audience",
    });
    const statsAudience = page.getByRole("group", {
      name: "Training statistics audience",
    });
    const save = button(page, "Save changes");
    const confirmation = page.getByText("Privacy settings saved.", {
      exact: true,
    });

    await privacy.click();
    await profileAudience
      .getByRole("radio", { name: "All signed-in members" })
      .check();
    await statsAudience
      .getByRole("radio", { name: "All signed-in members" })
      .check();
    await save.click();
    await confirmation.waitFor();
    await statsAudience.getByRole("radio", { name: "Only me" }).check();
    assert.ok(await save.isEnabled());
    assert.equal(
      await confirmation.count(),
      0,
      "A statistics edit clears the prior save confirmation.",
    );

    await accountAction(page);
    await login(page);
    await visitMember(page, "Lu Martins");
    await page.getByText("9.64 s", { exact: true }).waitFor();
    await page.getByText("204", { exact: true }).waitFor();

    await accountAction(page);
    await login(page, "lu");
    await privacy.click();
    assert.ok(
      await statsAudience
        .getByRole("radio", { name: "All signed-in members" })
        .isChecked(),
    );
    await statsAudience.getByRole("radio", { name: "Only me" }).check();
    await save.click();
    await confirmation.waitFor();
    await profileAudience
      .getByRole("radio", { name: "Approved followers" })
      .check();
    assert.ok(await save.isEnabled());
    assert.equal(
      await confirmation.count(),
      0,
      "A profile edit clears the prior save confirmation.",
    );

    await accountAction(page);
    await login(page);
    await visitMember(page, "Lu Martins");
    await page.getByText("Public profile", { exact: true }).waitFor();
    await page
      .getByText("This member keeps these statistics private.")
      .waitFor();
    assert.equal(await page.getByText("9.64 s", { exact: true }).count(), 0);
    assert.equal(await page.getByText("204", { exact: true }).count(), 0);
  });
});

test(
  "both locales and themes across desktop and touch viewports, with axe",
  { timeout: 60_000 },
  async () => {
    for (const [device, options] of [
      ["desktop", desktop],
      ["mobile", mobile],
    ]) {
      for (const [lang, theme] of [
        ["pt-BR", "light"],
        ["en", "dark"],
        ["pt-BR", "dark"],
        ["en", "light"],
      ]) {
        await withPage(
          { ...options, reducedMotion: "reduce" },
          async (page) => {
            const english = lang === "en";
            await open(page, "/", lang, theme);
            await heading(
              page,
              english ? "Sign in to CubeCore" : "Entre no CubeCore",
            );
            assert.equal(await page.locator("html").getAttribute("lang"), lang);
            assert.equal(
              await page.locator("html").getAttribute("data-theme"),
              theme,
            );
            await noOverflow(page);
            await axe(page);
            if (device === "mobile" && english && theme === "dark")
              await capture(page, "login-mobile-dark-en");
            await login(page, "ada", english);
            await heading(page, "Ada Cuber");
            await noOverflow(page);
            await axe(page);
            if (device === "desktop" && english && theme === "dark")
              await capture(page, "own-profile-desktop-dark-en");
            if (device === "mobile" && !english && theme === "light") {
              await capture(page, "own-profile-mobile-light-pt");
              await page
                .getByRole("navigation")
                .getByRole("link", { name: "Privacidade" })
                .tap();
              await heading(page, "Quem pode ver?");
              await capture(page, "privacy-mobile-light-pt");
            }
          },
        );
      }
    }
  },
);

test("the flag keeps a filled sign-in, and appearance is offered only after sign-in", async () => {
  await withPage(mobile, async (page) => {
    await open(page, "/", "pt-BR", "light");
    const email = page.getByLabel("Endereço de e-mail");
    await email.fill("ada@cubecore.example");
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await button(page, "Mudar idioma para inglês").tap();
    await heading(page, "Sign in to CubeCore");
    assert.equal(
      await page.getByLabel("Email address").inputValue(),
      "ada@cubecore.example",
    );
    assert.equal(
      await page.getByLabel("Password", { exact: true }).inputValue(),
      password,
    );
    assert.equal(await page.locator('[name="theme"], select[name]').count(), 0);
    await login(page);
    assert.equal(await button(page, "Switch language to Portuguese").count(), 0);
    await button(page, "Settings").tap();
    const settings = page.getByRole("dialog", { name: "Settings" });
    const appearance = settings.getByRole("group", { name: "Appearance" });
    assert.deepEqual(await appearance.locator("label").allInnerTexts(), [
      "System",
      "Light",
      "Dark",
    ]);
    await appearance.getByText("Dark", { exact: true }).tap();
    assert.equal(
      await page.locator("html").getAttribute("data-theme"),
      "dark",
    );
    // The button fades between themes. Contrast applies to the settled colors.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map(({ finished }) => finished)),
    );
    await axe(page);
    await page.keyboard.press("Escape");
    assert.equal(await settings.isVisible(), false);
  });
});

test("320px, 200% text, keyboard focus and reduced motion in both themes", async () => {
  for (const theme of ["light", "dark"]) {
    await withPage(
      { viewport: { width: 320, height: 720 }, reducedMotion: "reduce" },
      async (page) => {
        await open(page, "/", "pt-BR", theme);
        await heading(page, "Entre no CubeCore");
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        assert.equal(
          await page
            .locator(".web2-enter")
            .evaluate((element) => getComputedStyle(element).animationName),
          "none",
        );
        await page.keyboard.press("Tab");
        assert.equal(
          await page
            .getByLabel("Endereço de e-mail")
            .evaluate((element) => element === document.activeElement),
          true,
        );
        assert.equal(
          await page.evaluate(
            () => getComputedStyle(document.activeElement).outlineStyle,
          ),
          "solid",
        );
        await noOverflow(page);
        await button(page, "Continuar com Google").press("Enter");
        await heading(page, "Entre com o Google");
        await button(page, "Ada Cuber · Identidade vinculada").press("Enter");
        await heading(page, "Ada Cuber");
        await noOverflow(page);
        await page
          .getByRole("navigation")
          .getByRole("link", { name: "Privacidade" })
          .press("Enter");
        await heading(page, "Quem pode ver?");
        await noOverflow(page);
        await capture(page, `privacy-320-text-200-${theme}-pt`);
      },
    );
  }
});
