// WEB4-INT first clickable slice on the real local stack:
// Timer save -> private draft -> sync -> server preview -> explicit publish
// -> a second, authorized account sees the post in Following.
//
//   node apps/web/tests/social/integration/walkthrough.mjs \
//     <app origin> <control origin> [output dir] [locale] [tools dir]
//
// <app origin> is `next start` (production build with
// NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2), for example
// http://localhost:3000; <control origin> is the BE4 local integration
// server's control listener, for example http://127.0.0.1:3012. Synthetic
// accounts only. Screenshots carry no grants or cookies.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import * as live from "./live.mjs";

const [rawOrigin, rawControl, out = "", locale = "en", tools] =
  process.argv.slice(2);
const origin = live.loopback(rawOrigin ?? "", "app origin");
const control = live.loopback(rawControl ?? "", "control origin");
const en = locale === "en";
const t = (english, portuguese) => (en ? english : portuguese);
if (out) await mkdir(out, { recursive: true });
const shot = (page, name) =>
  out ? page.screenshot({ path: join(out, name + ".png") }) : null;

const { chromium } = live.playwright(tools);
const browser = await chromium.launch();
const errors = [];
async function open() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  await live.setLocale(context, origin, locale);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin + "/login");
  return page;
}

try {
  const author = await open();
  const reader = await open();
  const a = await live.signup(author, control, "a");
  await live.signup(reader, control, "b");
  // B follows A (A is public by the current database default).
  await live.graphql(
    reader,
    "mutation Follow($m: ID!) { requestFollow(memberId: $m) { viewerFollowState } }",
    { m: a.id },
  );

  await author.goto(origin + "/training");
  await live.solve(author);
  await author
    .getByText(t("Saved on this device", "Salvo neste dispositivo"))
    .waitFor();
  await shot(author, "1-timer-saved");
  await author
    .getByRole("button", { name: t("Share", "Compartilhar") })
    .click();
  await author.waitForURL(/\/compose\/attempt\//u);
  await author
    .getByText(
      t(
        "Sync this time in the Timer before review.",
        "Sincronize este tempo no Timer antes de revisar.",
      ),
    )
    .waitFor();
  await shot(author, "2-private-draft");

  await author.goto(origin + "/training");
  await live.syncTimer(author);
  await author.goto(origin + "/drafts");
  await author.getByText(t("Timer draft", "Rascunho do Timer")).click();
  await author.waitForURL(/\/compose\/draft\//u);
  const review = t("Review post", "Revisar post");
  await author.getByRole("button", { name: review }).click();
  const current = author.getByRole("button", {
    name: t("Use current time data", "Usar os dados atuais do tempo"),
  });
  const publish = author.getByRole("button", {
    name: t("Publish", "Publicar"),
  });
  await Promise.race([current.waitFor(), publish.waitFor()]);
  if (await current.isVisible()) {
    // Sync acknowledged a newer attempt revision: B asks to rebind it.
    await current.click();
    await author.getByRole("button", { name: review }).click();
  }
  await publish.waitFor();
  await shot(author, "3-server-preview");
  await publish.click();
  await author.waitForURL(/\/post\/[0-9a-f-]{36}$/u, { timeout: 20_000 });
  const postId = author.url().split("/").pop();
  await author.locator(".sf-detail, main").first().waitFor();
  await shot(author, "4-author-detail");

  await reader.goto(origin + "/feed");
  await reader
    .getByText(new RegExp(t("Synthetic A, 3×3", "Synthetic A, 3×3"), "u"))
    .first()
    .waitFor({ timeout: 20_000 });
  await shot(reader, "5-reader-following");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: "pass", postId, locale }));
} finally {
  await browser.close();
}
