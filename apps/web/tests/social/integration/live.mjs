/* global document */
// WEB4-INT helpers for the real local stack: Next production server on a
// loopback origin, the BE4 local integration server and its control
// listener. Synthetic identities only. Nothing here logs cookies, grants,
// proofs, codes or content.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import process from "node:process";
import { setTimeout } from "node:timers/promises";

const require = createRequire(import.meta.url);

/** Resolve Playwright from the tools dir, then from the environment. */
export function playwright(toolsDir) {
  const paths = [toolsDir, process.cwd()].filter(Boolean);
  for (const base of paths) {
    try {
      return require(require.resolve("playwright", { paths: [base] }));
    } catch {
      // Try the next location.
    }
  }
  return require("playwright");
}

/** CUBECORE_TEST_BROWSER=chrome uses the installed Chrome. */
export function launch(toolsDir, options = {}) {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  const channel = process.env.CUBECORE_TEST_BROWSER;
  return playwright(toolsDir).chromium.launch({
    ...options,
    ...(channel ? { channel } : {}),
  });
}

export function loopback(value, name) {
  const url = new URL(value);
  assert.ok(
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.protocol === "http:" &&
      url.href === url.origin + "/",
    name + " must be a loopback http origin",
  );
  return url.origin;
}

export async function post(page, path, data) {
  const { status, body } = await page.evaluate(
    async ({ path, data }) => {
      const reply = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CubeCore-CSRF": "1" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(data),
      });
      return { status: reply.status, body: await reply.json() };
    },
    { path, data },
  );
  if (status !== 200 || body.errors?.length || !body.data)
    throw new Error(
      "Request to " +
        path +
        " failed with HTTP " +
        status +
        (body.errors?.[0]?.extensions?.code
          ? " " + body.errors[0].extensions.code
          : ""),
    );
  return body.data;
}

export function graphql(page, query, variables = {}) {
  return post(page, "/graphql", { query, variables });
}

/** Create and sign in a synthetic member in this page's cookie jar. */
export async function signup(page, control, label) {
  const handle =
    "int_" + label + "_" + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
  const email = handle + "@example.test";
  const minted = await fetch(control + "/proof", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subject: handle, email }),
  });
  assert.equal(minted.status, 200);
  const { proof } = await minted.json();
  await post(page, "/auth/login/start", { returnTo: "/feed" });
  const exchange = await post(page, "/auth/login/exchange", {
    method: "PASSWORD",
    proof,
  });
  assert.equal(exchange.step, "VERIFY_EMAIL");
  const mail = await fetch(control + "/mail?to=" + encodeURIComponent(email));
  const { Code } = await mail.json();
  const verified = await post(page, "/auth/signup/verify", {
    challengeId: exchange.challenge.id,
    code: Code,
  });
  assert.equal(verified.step, "CHOOSE_HANDLE");
  const complete = await post(page, "/auth/signup/complete", {
    handle,
    displayName: "Synthetic " + label.toUpperCase(),
    ageConfirmed: true,
  });
  assert.equal(complete.step, "SIGNED_IN");
  const { me } = await graphql(page, "query Me { me { id } }");
  return { id: me.id, handle, email, label };
}

/** Sign an existing synthetic member in again (account switch). */
export async function signin(page, control, member) {
  const minted = await fetch(control + "/proof", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subject: member.handle, email: member.email }),
  });
  const { proof } = await minted.json();
  await post(page, "/auth/login/start", { returnTo: "/feed" });
  const exchange = await post(page, "/auth/login/exchange", {
    method: "PASSWORD",
    proof,
  });
  if (exchange.step === "SIGNED_IN") return;
  assert.equal(exchange.step, "SIGN_IN_CODE");
  const mail = await fetch(
    control + "/mail?to=" + encodeURIComponent(member.email),
  );
  const { Code } = await mail.json();
  const verified = await post(page, "/auth/login/verify", {
    challengeId: exchange.challenge.id,
    code: Code,
  });
  assert.equal(verified.step, "SIGNED_IN");
}

export async function logout(page) {
  await post(page, "/auth/logout", {}).catch(() => {});
}

export async function waitScramble(page) {
  await page.waitForFunction(() =>
    /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u.test(
      document.querySelector(".training-scramble p")?.textContent ?? "",
    ),
  );
}

/** One keyboard solve on the real Timer, with or without inspection. */
export async function solve(page, { holdMs = 350, runMs = 900 } = {}) {
  await waitScramble(page);
  const pad = page.locator("[data-timer-pad]");
  await pad.focus();
  await page.keyboard.down("Space");
  await setTimeout(holdMs);
  await page.keyboard.up("Space");
  // With inspection on (the default), the first release starts inspection.
  if ((await pad.getAttribute("data-phase")) === "inspection") {
    await page.keyboard.down("Space");
    await setTimeout(holdMs);
    await page.keyboard.up("Space");
  }
  await page.locator('[data-timer-pad][data-phase="running"]').waitFor();
  await setTimeout(runMs);
  await page.keyboard.press("Space");
}

export async function setLocale(context, origin, locale) {
  await context.addCookies([{ name: "cc-locale", value: locale, url: origin }]);
}

export async function setTheme(context, origin, theme) {
  await context.addCookies([{ name: "cc-theme", value: theme, url: origin }]);
}

export function sleep(ms) {
  return setTimeout(ms);
}

/** Open the Timer tools and run one sync; resolves when it settles. */
export async function syncTimer(page) {
  const tools = page.locator(".training-tools");
  if ((await tools.getAttribute("open")) === null)
    await tools.locator(":scope > summary").click();
  await page.getByRole("button", { name: /^(Sync now|Sincronizar)$/u }).click();
  await page
    .getByText(/^(Sync complete|Sincronização concluída)/u)
    .first()
    .waitFor({ timeout: 20_000 });
}
