/* global requestAnimationFrame, PageTransitionEvent, HTMLCanvasElement */
// WEB4-INT acceptance matrix on the real local stack (production Next build,
// BE4 local integration server, disposable PostgreSQL 17). Synthetic
// accounts A (author), B (approved follower) and C (third actor).
//
//   node --experimental-strip-types apps/web/tests/social/integration/matrix.mjs \
//     <app origin> <api origin> <control origin> <output dir> [scenario ...]
//
// Writes <output dir>/matrix.json and one screenshot per checkpoint. Each
// scenario records pass/fail with its observations; a failure does not stop
// the others. Server state is checked through the accepted DATA client.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import * as live from "./live.mjs";
import { plainChrome } from "./plain-chrome.mjs";
import * as seed from "./seed.mjs";

const [appUrl, apiUrl, controlUrl, out, ...only] = process.argv.slice(2);
const app = live.loopback(appUrl, "app");
const api = live.loopback(apiUrl, "api");
const control = live.loopback(controlUrl, "control");
seed.installWire({ app, api, control });
await mkdir(out, { recursive: true });
const clip = fileURLToPath(
  new URL(
    "../../../../../services/api/internal/testsupport/mediadata/blue.mp4",
    import.meta.url,
  ),
);

const web = fileURLToPath(new URL("../../../", import.meta.url));

const browser = await live.launch();
const results = [];
let source = 60;
const nextSource = () => "127.0.0." + source++;

async function open(member, { locale = "en", width = 390, height = 844 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  watchThrottling(context);
  await live.setLocale(context, app, locale);
  if (member) await context.addCookies(member.cookies());
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  return { context, page };
}

// BE2 limits sign-ins per address for 15 minutes. A run that reaches the limit
// says so, instead of ending in a navigation timeout.
const throttled = [];
function watchThrottling(context) {
  context.on("response", (response) => {
    if (response.status() === 429)
      throttled.push(new URL(response.url()).pathname);
  });
}

async function shot(page, name) {
  await page.screenshot({ path: join(out, name + ".png") });
}

async function settle(fn, { timeout = 15_000, every = 300 } = {}) {
  const end = Date.now() + timeout;
  let last;
  for (;;) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      if (Date.now() > end) throw last;
      await live.sleep(every);
    }
  }
}

/** Enroll the signed-in member and wait until the offline shell is ready. */
async function enableOffline(page) {
  await page.goto(app + "/training");
  await page.getByRole("button", { name: "Enable offline training" }).click();
  await page
    .getByText(/^Available offline/u)
    .first()
    .waitFor({ timeout: 20_000 });
}

/** Attempts in the Timer's own history. */
async function attempts(page) {
  const history = page.locator(".training-disclosure:not(.training-tools)");
  if ((await history.getAttribute("open")) === null)
    await history.locator(":scope > summary").click();
  return history.locator(".training-history > li").count();
}

const unavailable = /This post is not available|not available/u;

/**
 * `dependsOn` names a guarantee outside this application that the scenario
 * needs. Its failure is reported as "unmet", never as a pass, and the run
 * still ends with an error.
 */
async function scenario(name, fn, dependsOn) {
  if (only.length && !only.includes(name)) return;
  const record = { name, observations: {} };
  const started = Date.now();
  throttled.length = 0;
  try {
    await fn(record.observations);
    record.result = "pass";
  } catch (error) {
    let index = 0;
    for (const context of browser.contexts())
      for (const page of context.pages())
        await shot(page, "failure-" + name + "-" + index++).catch(() => {});
    record.result = dependsOn ? "unmet" : "fail";
    if (dependsOn) record.dependsOn = dependsOn;
    record.error = String(error?.message ?? error).slice(0, 500);
    if (throttled.length) {
      record.result = "fail";
      record.error =
        "HTTP 429 on " +
        throttled.join(", ") +
        ". Restart the Go server for a new database. " +
        record.error;
    }
  }
  await Promise.all(browser.contexts().map((context) => context.close()));
  record.seconds = Math.round((Date.now() - started) / 100) / 10;
  results.push(record);
  console.log(
    JSON.stringify({ name, result: record.result, error: record.error }),
  );
}

const postQuery = (member, id) => member.run((web) => web.post({ id }));
async function followingCaptions(member) {
  const page = await member.run((web) =>
    web.postFeed({ kind: "FOLLOWING", first: 50 }),
  );
  return page.nodes.map((node) => node.caption);
}

// SOCIAL-04: reaction change and clear, one-level reply, private save,
// cross-surface and cross-tab refresh.
await scenario("social-04-interactions", async (seen) => {
  const a = await seed.actor("ma", nextSource());
  const b = await seed.actor("mb", nextSource());
  await seed.follow(b, a);
  const { postId } = await seed.videoPost(
    a,
    "Interactions " + randomUUID().slice(0, 4),
  );
  const one = await open(b);
  const two = await one.context.newPage();
  await one.page.goto(app + "/post/" + postId);
  await two.goto(app + "/post/" + postId);
  const heart = one.page
    .locator(`.cm-actions[data-post="${postId}"] .cm-heart`)
    .first();
  await heart.click();
  await settle(async () =>
    assert.equal((await postQuery(a, postId)).reactionCount, 1),
  );
  seen.reactionAfterLike = (await postQuery(b, postId)).viewerReaction;
  await heart.click();
  await settle(async () =>
    assert.equal((await postQuery(a, postId)).reactionCount, 0),
  );
  seen.reactionCleared = (await postQuery(b, postId)).viewerReaction === null;

  const box = one.page.getByPlaceholder(/Comment as @/u);
  await box.fill("Synthetic comment");
  await one.page.getByRole("button", { name: "Send", exact: true }).click();
  await one.page.getByText("Synthetic comment").waitFor();
  await one.page
    .getByRole("button", { name: /^Reply/u })
    .first()
    .click();
  await one.page.getByPlaceholder("Write a reply").fill("Synthetic reply");
  await one.page.getByRole("button", { name: "Send", exact: true }).click();
  await settle(async () =>
    assert.equal((await postQuery(a, postId)).commentCount, 2),
  );
  const roots = await a.run((web) => web.postComments({ postId }));
  seen.rootComments = roots.nodes.length;
  seen.replyCount = roots.nodes[0]?.replyCount;

  await one.page
    .getByRole("button", { name: "Save", exact: true })
    .first()
    .click();
  await settle(async () =>
    assert.equal((await postQuery(b, postId)).viewerSaved, true),
  );
  // The other tab of the same member refreshes the projection.
  await settle(
    async () =>
      assert.equal(
        await two
          .locator(
            `.cm-actions[data-post="${postId}"] button[aria-pressed="true"][aria-label="Saved"]`,
          )
          .count(),
        1,
      ),
    { timeout: 10_000 },
  );
  seen.crossTabSaved = true;
  await shot(one.page, "s04-detail-after-actions");
  await one.page.goto(app + "/saved");
  await one.page
    .locator(`.cm-actions[data-post="${postId}"]`)
    .first()
    .waitFor();
  await shot(one.page, "s04-saved");
  await two.getByRole("button", { name: "Saved", exact: true }).first().click();
  await settle(async () =>
    assert.equal((await postQuery(b, postId)).viewerSaved, false),
  );
  await one.page.reload();
  await one.page.waitForTimeout(1500);
  seen.savedAfterUnsave = await one.page
    .locator(`.cm-actions[data-post="${postId}"]`)
    .count();
  assert.equal(seen.savedAfterUnsave, 0);
  seen.pageErrors = one.page.errors.length;
  await one.context.close();
});

// SOCIAL-05 / PROFILE: removal of a follower with a delayed acknowledgement,
// third actor, deep link, saved, feed, fresh and previous grants.
await scenario("social-05-follower-removal", async (seen) => {
  const a = await seed.actor("ra", nextSource());
  const b = await seed.actor("rb", nextSource());
  const c = await seed.actor("rc", nextSource());
  await a.run((web) => web.updateProfile({ input: { visibility: "PRIVATE" } }));
  await seed.follow(b, a);
  await a.run((web) => web.decideFollow({ requesterId: b.id, accept: true }));
  const caption = "Followers only " + randomUUID().slice(0, 4);
  const { postId } = await seed.videoPost(a, caption, "APPROVED_FOLLOWERS");
  await b.run((web) =>
    web.setPostSaved({ postId, saved: true, operationId: randomUUID() }),
  );

  const reader = await open(b);
  const grants = [];
  reader.page.on("response", async (response) => {
    const body = response.request().postDataJSON?.();
    if (body?.operationName !== "PostMediaGrant") return;
    const grant = (await response.json().catch(() => null))?.data
      ?.postMediaGrant;
    if (grant)
      grants.push({
        url: grant.url,
        at: Date.now(),
        expiresAt: Date.parse(grant.expiresAt),
      });
  });
  await reader.page.goto(app + "/post/" + postId);
  await reader.page.getByText(caption).waitFor();
  await settle(async () => assert.ok(grants.length > 0));
  const previous = grants[0];

  const third = await open(c);
  await third.page.goto(app + "/post/" + postId);
  await third.page.getByText(unavailable).first().waitFor();
  await shot(third.page, "s05-third-actor-unavailable");
  seen.thirdActorUnavailable = true;
  await third.context.close();

  const owner = await open(a);
  let delayed = 0;
  await owner.page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.operationName === "RemoveFollower") {
      const response = await route.fetch();
      delayed++;
      await live.sleep(2500);
      await route.fulfill({ response });
    } else await route.continue();
  });
  await owner.page.goto(app + "/profile/" + a.handle);
  const row = owner.page.locator(`.cm-member[data-member="${b.id}"]`);
  await row.getByRole("button", { name: /Remove/u }).click();
  await owner.page
    .getByRole("dialog")
    .getByRole("button", { name: /^Remove/u })
    .click();
  await owner.page
    .getByText(`@${b.handle} was removed from your followers`)
    .waitFor({ timeout: 15_000 });
  seen.removalAckDelayed = delayed === 1;
  await shot(owner.page, "s05-owner-removed");
  await owner.context.close();

  await reader.page.reload();
  await reader.page.getByText(unavailable).first().waitFor();
  await shot(reader.page, "s05-removed-follower-deep-link");
  await reader.page.goto(app + "/saved");
  await reader.page.waitForTimeout(1500);
  seen.savedOmits = (await reader.page.getByText(caption).count()) === 0;
  await reader.page.goto(app + "/feed");
  await reader.page.waitForTimeout(1500);
  seen.feedOmits = (await reader.page.getByText(caption).count()) === 0;
  assert.ok(seen.savedOmits && seen.feedOmits);
  await assert.rejects(
    b.run((web) => web.postMediaGrant({ postId, purpose: "POSTER" })),
    (error) => error.code === "UNAVAILABLE",
  );
  seen.freshGrantRefused = true;
  const status = async () =>
    reader.page.evaluate(async (url) => {
      const response = await fetch(url, {
        headers: { Range: "bytes=0-9" },
        cache: "no-store",
        credentials: "omit",
      });
      await response.arrayBuffer();
      return response.status;
    }, previous.url);
  seen.previousGrantBeforeExpiry =
    Date.now() < previous.expiresAt - 2000
      ? await status()
      : "skipped (already near expiry)";
  await live.sleep(Math.max(0, previous.expiresAt - Date.now() + 1500));
  seen.previousGrantAfterExpiry = await status();
  assert.equal(seen.previousGrantAfterExpiry, 404);
  seen.pageErrors = reader.page.errors.length;
  await reader.context.close();
});

// Block with a delayed acknowledgement, seen from both sides.
await scenario("block-across-accounts", async (seen) => {
  const a = await seed.actor("ka", nextSource());
  const b = await seed.actor("kb", nextSource());
  await seed.follow(b, a);
  const caption = "Before block " + randomUUID().slice(0, 4);
  await seed.textPost(a, caption);
  const owner = await open(a);
  let delayed = 0;
  await owner.page.route("**/graphql", async (route) => {
    if (route.request().postDataJSON()?.operationName === "SetMemberBlocked") {
      const response = await route.fetch();
      delayed++;
      await live.sleep(2500);
      await route.fulfill({ response });
    } else await route.continue();
  });
  await owner.page.goto(app + "/profile/" + b.handle);
  await owner.page.getByRole("button", { name: "More options" }).click();
  await owner.page
    .getByRole("button", { name: "Block", exact: true })
    .first()
    .click();
  const dialog = owner.page.getByRole("dialog");
  if (await dialog.count())
    await dialog.getByRole("button", { name: /^Block/u }).click();
  await owner.page
    .getByText(`You blocked @${b.handle}.`)
    .waitFor({ timeout: 15_000 });
  seen.blockAckDelayed = delayed === 1;
  await shot(owner.page, "s05-block-owner");
  await owner.context.close();
  const reader = await open(b);
  await reader.page.goto(app + "/feed");
  await reader.page.waitForTimeout(1500);
  seen.feedOmits = (await reader.page.getByText(caption).count()) === 0;
  await assert.rejects(
    b.run((web) => web.profile({ handle: a.handle })),
    (error) => ["NOT_FOUND", "UNAVAILABLE"].includes(error.code),
  );
  seen.blockedProfileRefused = true;
  assert.ok(seen.feedOmits);
  await reader.page.goto(app + "/profile/" + a.handle);
  await reader.page.waitForTimeout(1500);
  await reader.page.getByText("Profile unavailable").waitFor();
  await shot(reader.page, "s05-block-reader-profile");
  seen.pageErrors = reader.page.errors.length;
  await reader.context.close();
});

// Delayed edit acknowledgement; the receipt revision drives the detail.
await scenario("delayed-edit", async (seen) => {
  const a = await seed.actor("ea", nextSource());
  const b = await seed.actor("eb", nextSource());
  await seed.follow(b, a);
  const { postId } = await seed.textPost(a, "Original caption");
  const owner = await open(a);
  let delayed = 0;
  await owner.page.route("**/graphql", async (route) => {
    if (route.request().postDataJSON()?.operationName === "EditPost") {
      const response = await route.fetch();
      delayed++;
      await live.sleep(3000);
      await route.fulfill({ response });
    } else await route.continue();
  });
  await owner.page.goto(app + "/post/" + postId + "/edit");
  const caption = owner.page.getByRole("textbox", { name: "Caption" });
  await caption.fill("Edited caption");
  await owner.page.getByRole("button", { name: "Review post" }).click();
  await owner.page.getByRole("button", { name: "Save post edit" }).click();
  await owner.page.waitForURL(new RegExp("/post/" + postId + "$", "u"), {
    timeout: 20_000,
  });
  await owner.page.getByText("Edited caption").waitFor();
  seen.editAckDelayed = delayed === 1;
  seen.revision = (await postQuery(a, postId)).revision;
  await shot(owner.page, "edit-owner-detail");
  const reader = await open(b);
  await reader.page.goto(app + "/post/" + postId);
  await reader.page.getByText("Edited caption").waitFor();
  seen.readerSeesEdit = true;
  seen.pageErrors = owner.page.errors.length + reader.page.errors.length;
  await owner.context.close();
  await reader.context.close();
});

// SOCIAL-02/03: confirm once, drop the response, retry the same key, one post.
await scenario("lost-ack-publication", async (seen) => {
  const a = await seed.actor("la", nextSource());
  const b = await seed.actor("lb", nextSource());
  await seed.follow(b, a);
  const marker = "Lost ack " + randomUUID().slice(0, 6);
  const author = await open(a);
  const creates = [];
  let dropped = false;
  await author.page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.operationName === "CreatePost") {
      creates.push(body.variables.idempotencyKey);
      if (!dropped) {
        dropped = true;
        await route.fetch(); // committed on the server
        await route.abort("connectionreset");
        return;
      }
    }
    await route.continue();
  });
  await author.page.goto(app + "/compose");
  await author.page.getByRole("textbox", { name: "Caption" }).fill(marker);
  await author.page.getByRole("button", { name: "Review post" }).click();
  await author.page.getByRole("button", { name: "Publish" }).click();
  await author.page
    .getByText(/Publication is unconfirmed|could not confirm/u)
    .first()
    .waitFor({ timeout: 20_000 });
  await shot(author.page, "s03-unconfirmed");
  await author.page.getByRole("button", { name: "Check publication" }).click();
  await author.page.waitForURL(/\/post\/[0-9a-f-]{36}$/u, { timeout: 20_000 });
  seen.sameKey = creates.length === 2 && creates[0] === creates[1];
  const captions = await followingCaptions(b);
  seen.postsWithMarker = captions.filter(
    (caption) => caption === marker,
  ).length;
  assert.ok(seen.sameKey);
  assert.equal(seen.postsWithMarker, 1);
  seen.pageErrors = author.page.errors.length;
  await author.context.close();
});

// UI / session: account switch while an upload is held, session event
// before new props, no previous-account content afterwards.
await scenario("account-switch-during-upload", async (seen) => {
  const a = await seed.actor("sa", nextSource());
  const b = await seed.actor("sb", nextSource());
  const { context, page } = await open(a);
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  let puts = 0;
  await page.route("**/media/upload**", async (route) => {
    puts++;
    await held;
    await route.continue().catch(() => {});
  });
  await page.goto(app + "/compose");
  await page
    .getByRole("textbox", { name: "Caption" })
    .fill("Private draft of A");
  await page.locator('input[type="file"]').setInputFiles(clip);
  await settle(async () => assert.ok(puts >= 1));
  // Another tab signs in as B (cookie jar replaced, gate transitions).
  await context.clearCookies();
  await context.addCookies(b.cookies());
  const other = await context.newPage();
  await other.goto(app + "/feed");
  await other.locator(".sf-home-header").waitFor();
  await settle(
    async () =>
      assert.equal(await page.getByText("Private draft of A").count(), 0),
    { timeout: 10_000 },
  );
  seen.previousComposerClosed = true;
  release();
  await page.waitForTimeout(1500);
  await shot(page, "switch-first-tab-after");
  await other.goto(app + "/drafts");
  await other.waitForTimeout(1500);
  seen.bSeesADraft = (await other.getByText("Private draft of A").count()) > 0;
  assert.equal(seen.bSeesADraft, false);
  await shot(other, "switch-b-drafts");
  await context.clearCookies();
  await context.addCookies(a.cookies());
  await other.goto(app + "/drafts");
  await other.waitForTimeout(2000);
  seen.aDraftKept = (await other.locator("main").innerText()).includes(
    "Private draft of A",
  );
  await shot(other, "switch-a-drafts-again");
  seen.pageErrors = page.errors.length;
  await context.close();
});

// SOCIAL-01, from an enrolled Timer opened cold and offline with no earlier
// draft: solve, Share, close, cold offline reopen. The draft is saved and not
// shown: R7 hides drafts until the account is confirmed online. It opens on
// reconnecting without publication, stays closed for another member on the same
// device, and one explicit publication reaches B.
await scenario("social-01-offline-draft", async (seen) => {
  const a = await seed.actor("oa", nextSource());
  const b = await seed.actor("ob", nextSource());
  await seed.follow(b, a);
  const text = "Offline draft " + randomUUID().slice(0, 4);
  const { context, page } = await open(a);
  const errors = [];
  const operations = [];
  const tab = async (path) => {
    const next = await context.newPage();
    next.on("pageerror", (error) => errors.push(error.message));
    next.on("request", (request) => {
      if (!request.url().endsWith("/graphql")) return;
      operations.push(request.postDataJSON()?.operationName);
    });
    await next.goto(app + path);
    return next;
  };
  await page.goto(app + "/drafts");
  await page.getByText("No drafts yet").waitFor();
  seen.draftsBefore = 0;
  await enableOffline(page);
  await page.close();

  // Everything until reconnection is offline, in the cached shell.
  await context.setOffline(true);
  const timer = await tab("/training");
  // Share replaces the attempt's address as soon as the draft is saved.
  await timer.evaluate(() => {
    addEventListener("hashchange", () => (globalThis.hash ??= location.hash));
  });
  await live.solve(timer);
  await timer.getByText("Saved on this device").waitFor();
  const share = timer.getByRole("button", { name: "Share", exact: true });
  assert.equal(await share.count(), 1, "Share must be offered offline");
  await shot(timer, "s01-1-offline-timer-share");
  await share.click();
  await timer.getByText("Draft saved on this device").waitFor();
  // The address names the saved draft, so a reload does not share it again.
  await timer.waitForFunction(() => location.hash.startsWith("#draft/"));
  const draftId = new URL(timer.url()).hash.split("/").pop();
  const attemptId = (await timer.evaluate(() => globalThis.hash))
    .split("/")
    .pop();
  assert.equal(await timer.getByRole("textbox").count(), 0);
  await shot(timer, "s01-2-offline-draft-saved");
  const back = (page) =>
    page.getByRole("button", { name: "Back", exact: true }).click();
  await back(timer);
  await timer.locator("[data-timer-pad]").waitFor();
  seen.attemptsAfterDraft = await attempts(timer);
  assert.equal(seen.attemptsAfterDraft, 1);
  // Sharing the same solve again keeps the one draft.
  await timer.evaluate((id) => (location.hash = "#attempt/" + id), attemptId);
  await timer.getByText("Draft saved on this device").waitFor();
  await timer.waitForFunction(() => location.hash.startsWith("#draft/"));
  assert.equal(new URL(timer.url()).hash, "#draft/" + draftId);
  await timer.close();

  const cold = await tab("/training");
  await cold.getByRole("button", { name: "Drafts", exact: true }).click();
  await cold.getByText("Drafts are hidden for now").waitFor();
  assert.equal(await cold.locator(".si-local li").count(), 0);
  await shot(cold, "s01-3-cold-offline-drafts-hidden");
  await back(cold);
  await cold.locator("[data-timer-pad]").waitFor();
  assert.equal(await attempts(cold), 1, "Offline training stays available");
  await cold.close();
  const direct = await tab("/training#draft/" + draftId);
  await direct.getByText("Drafts are hidden for now").waitFor();
  assert.equal(await direct.getByRole("textbox").count(), 0);
  assert.deepEqual(operations, []);
  seen.offline = "saved once, hidden after a cold start and a direct address";

  // Reconnecting confirms A and opens the draft by itself. Nothing publishes.
  await context.setOffline(false);
  const field = direct.getByRole("textbox", { name: "Caption" });
  await field.waitFor({ timeout: 20_000 });
  // The solve is read after the caption field is there.
  const solve = direct.getByText("3×3 · Timer");
  await solve.first().waitFor();
  assert.equal(await solve.count(), 1);
  await field.fill(text);
  await direct.getByText("Draft saved on this device").waitFor();
  // Another drop hides it at once, and the text is kept.
  await context.setOffline(true);
  await direct.getByText("Drafts are hidden for now").waitFor();
  assert.equal(await direct.getByText(text).count(), 0);
  await context.setOffline(false);
  await field.waitFor({ timeout: 20_000 });
  assert.equal(await field.inputValue(), text);
  await field.fill(text + " v2");
  await direct.getByText("Draft saved on this device").waitFor();
  const list = await tab("/drafts");
  await list.getByText(text + " v2").waitFor();
  seen.draftsAfterReconnect = await list.locator(".si-drafts li").count();
  assert.equal(seen.draftsAfterReconnect, 1);
  await list.close();
  await direct.waitForTimeout(3000);
  seen.publicationCallsAfterReconnect = operations.filter((name) =>
    /Preview|Create|Edit|Upload/u.test(name ?? ""),
  ).length;
  assert.equal(seen.publicationCallsAfterReconnect, 0);
  assert.ok(!(await followingCaptions(b)).some((c) => c?.startsWith(text)));
  seen.followerSeesPostAfterReconnect = false;
  await shot(direct, "s01-4-back-online");
  await direct.close();

  // Another member on this device: online, then enrolled and offline.
  await context.clearCookies();
  await live.setLocale(context, app, "en");
  await context.addCookies(b.cookies());
  const other = await tab("/drafts");
  await other.getByText("No drafts yet").waitFor();
  await other.goto(app + "/compose/draft/" + draftId);
  await other.getByText("Draft unavailable").first().waitFor();
  await enableOffline(other);
  await other.close();
  await context.setOffline(true);
  const foreign = await tab("/training");
  await foreign.getByRole("button", { name: "Drafts", exact: true }).click();
  await foreign.getByText("Drafts are hidden for now").waitFor();
  await foreign.close();
  for (const hash of ["#draft/" + draftId, "#attempt/" + attemptId]) {
    const probe = await tab("/training" + hash);
    await probe
      .getByText(/Drafts are hidden for now|Could not save a draft/u)
      .waitFor();
    assert.equal(await probe.getByRole("textbox").count(), 0);
    assert.equal(await probe.getByText(text).count(), 0);
    // Confirmed online, B is told that the draft is not available.
    await context.setOffline(false);
    await probe.locator(".si-local [role='alert']").first().waitFor();
    assert.equal(await probe.getByText(text).count(), 0);
    await context.setOffline(true);
    await probe.close();
  }
  seen.otherMemberSeesDraft = false;
  await context.setOffline(false);

  // Back to A: sync, review and publish explicitly.
  await context.clearCookies();
  await live.setLocale(context, app, "en");
  await context.addCookies(a.cookies());
  const author = await tab("/training#draft/" + draftId);
  await author.getByText("You are back online").waitFor();
  await author.getByRole("button", { name: "Continue", exact: true }).click();
  await author.waitForURL(new RegExp("/compose/draft/" + draftId + "$", "u"));
  await author.getByRole("textbox", { name: "Caption" }).waitFor();
  await author.goto(app + "/training");
  await live.waitScramble(author);
  await live.syncTimer(author);
  await author.goto(app + "/compose/draft/" + draftId);
  const review = author.getByRole("button", { name: "Review post" });
  const current = author.getByRole("button", { name: "Use current time data" });
  const confirm = author.getByRole("button", { name: "Publish" });
  await review.click();
  await Promise.race([current.waitFor(), confirm.waitFor()]);
  if (await current.isVisible()) {
    await current.click();
    await current.waitFor({ state: "detached" });
    await review.click();
  }
  await confirm.waitFor();
  assert.ok(!(await followingCaptions(b)).some((c) => c?.startsWith(text)));
  seen.followerSeesPostBeforeConfirm = false;
  await confirm.click();
  await author.waitForURL(/\/post\/[0-9a-f-]{36}$/u, { timeout: 20_000 });
  const reader = await open(b);
  await reader.page.goto(app + "/feed");
  await reader.page.getByText(text + " v2").waitFor();
  await shot(reader.page, "s01-5-follower-feed");
  seen.followerPosts = (await followingCaptions(b)).filter(
    (c) => c === text + " v2",
  ).length;
  assert.equal(seen.followerPosts, 1);
  const post = await postQuery(b, author.url().split("/").pop());
  assert.equal(post.result?.source, "TIMER");
  seen.pageErrors = errors.length + reader.page.errors.length;
  assert.equal(seen.pageErrors, 0);
});

// SOCIAL-01: an open draft closes when access ends: grant expiry on the device
// clock, and sign-out in another tab (new generation). R7 opens drafts only
// online, so the draft is open online here. The same ends close the offline
// notice, and a cold offline start reaches neither.
await scenario("social-01-access-changes", async (seen) => {
  for (const ending of ["expiry", "generation"])
    for (const online of [true, false]) {
      const a = await seed.actor("x" + ending[0], nextSource());
      const text = "Closing " + ending;
      const { context, page } = await open(a);
      // Timers keep running; only the expiry case moves the device clock.
      if (ending === "expiry") await page.clock.install();
      await enableOffline(page);
      await context.setOffline(true);
      await live.solve(page);
      await page.getByText("Saved on this device").waitFor();
      const share = page.getByRole("button", { name: "Share", exact: true });
      assert.equal(await share.count(), 1, "Share must be offered offline");
      await share.click();
      await page.getByText("Draft saved on this device").waitFor();
      if (online) {
        await context.setOffline(false);
        await page.getByRole("textbox", { name: "Caption" }).fill(text);
        await page.getByText("Draft saved on this device").waitFor();
      }
      if (ending === "expiry")
        await page.clock.setSystemTime(Date.now() + 8 * 86_400_000);
      else {
        const other = await context.newPage();
        await other.goto(app + "/training");
        await other.getByRole("button", { name: "Sign out" }).click();
      }
      await page.getByText("Training locked").waitFor({ timeout: 10_000 });
      assert.equal(await page.getByRole("textbox").count(), 0);
      assert.equal(await page.getByText(text).count(), 0);
      await page.close();
      // Nor does a cold offline start reach it with the retired access.
      await context.setOffline(true);
      const cold = await context.newPage();
      await cold.goto(app + "/training#drafts");
      await cold.getByText("Training locked").waitFor();
      assert.equal(await cold.getByText(text).count(), 0);
      seen[ending + (online ? "Online" : "Offline")] =
        "closed, and locked after a cold start";
      seen.pageErrors = (seen.pageErrors ?? 0) + page.errors.length;
      await context.close();
    }
  assert.equal(seen.pageErrors, 0);
});

// SOCIAL-02/03: +2 and DNF from the Timer, time alone, video alone, time
// with video, excluded fields, no official label. The author's second
// device sees the same synced penalties; deleting the attempt there keeps
// the published snapshot.
await scenario("social-03-projections", async (seen) => {
  const a = await seed.actor("pa", nextSource());
  const b = await seed.actor("pb", nextSource());
  await seed.follow(b, a);
  const { context, page } = await open(a);
  // seconds: a manual time; null: a real Timer solve with its scramble.
  const record = async (seconds, penalty) => {
    await page.goto(app + "/training");
    await live.waitScramble(page);
    if (seconds === null) await live.solve(page);
    else {
      const tools = page.locator(".training-tools");
      if ((await tools.getAttribute("open")) === null)
        await tools.locator(":scope > summary").click();
      await tools.getByText("Manual time", { exact: true }).click();
      await tools.locator('input[name="seconds"]').fill(seconds);
      await tools.getByRole("button", { name: "Save manual time" }).click();
    }
    await page.getByText("Saved on this device").waitFor();
    const history = page.locator(".training-disclosure:not(.training-tools)");
    if ((await history.getAttribute("open")) === null)
      await history.locator(":scope > summary").click();
    const latest = history.locator(".training-history > li").first();
    await latest.getByRole("button", { name: "Edit penalties" }).click();
    await latest.getByText(penalty, { exact: true }).first().click();
    await latest.getByRole("button", { name: "Save penalties" }).click();
    await latest.locator("form").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await page.waitForURL(/\/compose\/attempt\//u);
    await page.getByText("Draft saved on this device").waitFor();
    return page.url().split("/").pop();
  };
  const plusTwo = await record(null, "+2");
  const dnf = await record("12.34", "DNF");
  await page.goto(app + "/training");
  await live.waitScramble(page);
  await live.syncTimer(page);

  const publish = async (attemptId, { video = false, share = [] } = {}) => {
    await page.goto(app + "/compose/attempt/" + attemptId);
    await page.getByRole("button", { name: "Review post" }).waitFor();
    if (video) {
      await page.locator('input[type="file"]').setInputFiles(clip);
      await page.getByText("Video ready").first().waitFor({ timeout: 30_000 });
    }
    if (share.length) {
      await page.getByText("What to share").click();
      for (const field of share) await page.getByLabel(field).check();
    }
    const review = page.getByRole("button", { name: "Review post" });
    const current = page.getByRole("button", { name: "Use current time data" });
    const confirm = page.getByRole("button", { name: "Publish" });
    await review.click();
    await Promise.race([current.waitFor(), confirm.waitFor()]);
    if (await current.isVisible()) {
      await current.click();
      await current.waitFor({ state: "detached" });
      await review.click();
    }
    await confirm.waitFor();
    await confirm.click();
    await page.waitForURL(/\/post\/[0-9a-f-]{36}$/u, { timeout: 20_000 });
    return page.url().split("/").pop();
  };
  const plusTwoPost = await publish(plusTwo, {
    video: true,
    share: ["Scramble"],
  });
  const dnfPost = await publish(dnf);
  const { postId: videoOnly } = await seed.videoPost(a, "Video alone");

  const first = await postQuery(b, plusTwoPost);
  const second = await postQuery(b, dnfPost);
  const third = await postQuery(b, videoOnly);
  const facts = (post) => ({
    source: post.result?.source ?? null,
    rawMs: post.result?.rawMs ?? null,
    penalty: post.result?.penalty ?? null,
    effectiveMs: post.result?.effectiveMs ?? null,
    scrambleShared: Boolean(post.result?.scramble),
    methodShared: Boolean(post.result?.method),
    video: Boolean(post.media),
    solve: post.solve,
  });
  seen.plusTwoWithVideo = facts(first);
  seen.dnfAlone = facts(second);
  seen.videoAlone = facts(third);
  const { rawMs } = first.result;
  assert.ok(rawMs > 0);
  // WCA 9f1: truncated to hundredths before the penalty.
  const effectiveMs = Math.floor(rawMs / 10) * 10 + 2000;
  assert.deepEqual(seen.plusTwoWithVideo, {
    source: "TIMER",
    rawMs,
    penalty: "PLUS_TWO",
    effectiveMs,
    scrambleShared: true,
    methodShared: false,
    video: true,
    solve: true,
  });
  assert.equal(seen.dnfAlone.source, "MANUAL");
  assert.equal(seen.dnfAlone.penalty, "DNF");
  assert.equal(seen.dnfAlone.effectiveMs, null);
  assert.equal(seen.dnfAlone.scrambleShared, false);
  assert.equal(third.result, null);
  assert.equal(third.solve, false);

  const reader = await open(b);
  for (const [id, name, text] of [
    [plusTwoPost, "s03-plus-two", "+2"],
    [dnfPost, "s03-dnf", "DNF"],
  ]) {
    await reader.page.goto(app + "/post/" + id);
    await reader.page.getByText(text).first().waitFor();
    assert.equal(await reader.page.getByText(/WCA/u).count(), 0);
    await shot(reader.page, name);
  }
  seen.noOfficialLabel = true;

  // Second device of A: pulls, deletes the attempt, pushes; the post stays.
  const device = await open(a);
  await device.page.goto(app + "/training");
  await device.page.locator(".training-tools").waitFor();
  await live.syncTimer(device.page);
  const list = device.page.locator(".training-disclosure:not(.training-tools)");
  if ((await list.getAttribute("open")) === null)
    await list.locator(":scope > summary").click();
  // Each device starts in a session of its own; pick the synced one.
  const session = device.page.getByRole("combobox", { name: "Session" });
  const empty = await session.inputValue();
  await settle(async () => {
    const values = await session
      .locator("option")
      .evaluateAll((options) => options.map((option) => option.value));
    const other = values.find((value) => value && value !== empty);
    assert.ok(other);
    await session.selectOption(other);
  });
  const items = device.page.locator(".training-history > li");
  await items.first().waitFor();
  seen.secondDeviceAttempts = await items.count();
  await items.last().getByRole("button", { name: "Delete" }).click();
  await items
    .last()
    .getByRole("button", { name: "Delete", exact: true })
    .last()
    .click();
  await settle(async () => assert.equal(await items.count(), 1));
  await live.syncTimer(device.page);
  await page.goto(app + "/training");
  await live.waitScramble(page);
  await live.syncTimer(page);
  const own = page.locator(".training-history > li");
  await settle(async () => assert.equal(await own.count(), 1));
  seen.firstDeviceAfterRemoteDelete = await own.count();
  seen.snapshotKept =
    (await postQuery(b, plusTwoPost)).result?.effectiveMs === effectiveMs;
  assert.ok(seen.snapshotKept);
  seen.pageErrors =
    page.errors.length + device.page.errors.length + reader.page.errors.length;
  await Promise.all([
    context.close(),
    reader.context.close(),
    device.context.close(),
  ]);
});

// Deletion through the UI with a delayed acknowledgement, plus removal of
// access against comments and an already issued feed cursor.
await scenario("deletion-and-stale-pages", async (seen) => {
  const a = await seed.actor("da", nextSource());
  const b = await seed.actor("db", nextSource());
  await seed.follow(b, a);
  const kept = await seed.textPost(a, "Older post");
  const { postId } = await seed.textPost(a, "Delete me");
  await b.run((web) =>
    web.setPostSaved({ postId, saved: true, operationId: randomUUID() }),
  );
  const cursor = (
    await b.run((web) => web.postFeed({ kind: "FOLLOWING", first: 1 }))
  ).pageInfo.endCursor;
  const reader = await open(b);
  await reader.page.goto(app + "/post/" + postId);
  await reader.page.getByText("Delete me").waitFor();
  const owner = await open(a);
  let deletes = 0;
  await owner.page.route("**/graphql", async (route) => {
    if (route.request().postDataJSON()?.operationName === "DeletePost") {
      deletes++;
      const response = await route.fetch();
      await live.sleep(2000);
      await route.fulfill({ response });
    } else await route.continue();
  });
  await owner.page.goto(app + "/post/" + postId);
  await owner.page.getByRole("button", { name: /^More options for/u }).click();
  await owner.page.getByText("Delete post", { exact: true }).click();
  const confirm = owner.page.getByRole("button", {
    name: "Delete",
    exact: true,
  });
  await confirm.dblclick();
  await settle(async () =>
    assert.equal(await owner.page.getByText("Delete me").count(), 0),
  );
  await owner.page.waitForTimeout(500);
  seen.deleteRequests = deletes;
  assert.equal(deletes, 1);
  await shot(owner.page, "delete-owner-after");
  await reader.page.reload();
  await reader.page.getByText(unavailable).first().waitFor();
  await reader.page.goto(app + "/saved");
  await reader.page.waitForTimeout(1200);
  seen.savedOmits = (await reader.page.getByText("Delete me").count()) === 0;
  assert.ok(seen.savedOmits);

  await a.run((web) => web.updateProfile({ input: { visibility: "PRIVATE" } }));
  const followersOnly = await seed.textPost(
    a,
    "Followers only",
    "APPROVED_FOLLOWERS",
  );
  await b.run((web) => web.postComments({ postId: followersOnly.postId }));
  await a.run((web) => web.removeFollower({ memberId: b.id }));
  for (const read of [
    (web) => web.postComments({ postId: followersOnly.postId }),
    (web) =>
      web.addPostComment({
        postId: followersOnly.postId,
        text: "Late",
        parentId: null,
        operationId: randomUUID(),
      }),
    (web) =>
      web.setPostReaction({
        postId: followersOnly.postId,
        reaction: "LIKE",
        operationId: randomUUID(),
      }),
  ])
    await assert.rejects(b.run(read), (error) => error.code === "UNAVAILABLE");
  seen.commentsAndWritesRefused = true;
  const stale = await b
    .run((web) => web.postFeed({ kind: "FOLLOWING", first: 10, after: cursor }))
    .then(
      (value) => value.nodes.map((node) => node.id),
      (error) => error.code,
    );
  seen.staleFeedPage = Array.isArray(stale) ? { nodes: stale.length } : stale;
  if (Array.isArray(stale)) assert.ok(!stale.includes(kept.postId));
  seen.pageErrors = owner.page.errors.length + reader.page.errors.length;
  await owner.context.close();
  await reader.context.close();
});

// PROFILE-06: a shared post opened without a session returns after another
// member signs in, and access is decided for that member.
await scenario("shared-link-sign-in", async (seen) => {
  const a = await seed.actor("ha", nextSource());
  const shared = await seed.textPost(a, "Shared with members");
  const closed = await seed.textPost(a, "Approved only", "APPROVED_FOLLOWERS");
  const { context, page } = await open(null);
  await page.goto(app + "/post/" + shared.postId);
  await page.waitForURL(/\/login\?returnTo=/u);
  const returnTo = new URL(page.url()).searchParams.get("returnTo");
  assert.equal(returnTo, "/post/" + shared.postId);
  assert.equal(await page.getByText("Shared with members").count(), 0);
  seen.destinationKept = true;
  const visitor = await seed.actor("hv", nextSource());
  await context.addCookies(visitor.cookies());
  await page.goto(app + returnTo);
  await page.getByText("Shared with members").waitFor();
  await page.goto(app + "/post/" + closed.postId);
  await page.getByText(unavailable).first().waitFor();
  assert.equal(await page.getByText("Approved only").count(), 0);
  seen.accessRechecked = true;
  seen.pageErrors = page.errors.length;
  await context.close();
});

/**
 * Serve the production LiveEntry component at /login with a synthetic
 * identity provider: the deployed page has none yet. Everything else is
 * real: the redirect, /auth/*, the emailed code and the destination.
 */
const loginDocument =
  '<!doctype html><div id="root"></div><script src="/synthetic-login.js"></script>';
async function loginScript() {
  const { build } = createRequire(join(web, "package.json"))("esbuild");
  const { outputFiles } = await build({
    stdin: {
      contents: [
        'import { createRoot } from "react-dom/client";',
        'import { LiveEntry } from "./features/web2/live-entry";',
        'createRoot(document.getElementById("root")).render(',
        '  <LiveEntry locale="en" provider={({ method, email }) => window.syntheticProof(method, email)} />',
        ");",
      ].join("\n"),
      resolveDir: web,
      loader: "tsx",
    },
    write: false,
    bundle: true,
    jsx: "automatic",
  });
  return outputFiles[0].text;
}
async function mintProof(member, provider) {
  const minted = await fetch(control + "/proof", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subject: member.handle,
      email: member.email,
      provider,
    }),
  });
  return (await minted.json()).proof;
}
async function loginWithSyntheticProvider(context, members) {
  const script = await loginScript();
  // The Google button carries no address: it picks the last Google member.
  const proof = async (method, email) => {
    const provider = method.toLowerCase();
    const member =
      provider === "google"
        ? members.findLast((item) => item.provider === provider)
        : members.find((item) => item.email === email);
    return mintProof(member, provider);
  };
  await context.exposeFunction("syntheticProof", proof);
  await context.route(
    (url) => url.origin === app && url.pathname === "/login",
    (route) => route.fulfill({ contentType: "text/html", body: loginDocument }),
  );
  await context.route(app + "/synthetic-login.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: script,
    }),
  );
}

async function signInAs(page, member) {
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill("synthetic-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const code = page.locator('input[name="code"]');
  const left = page.waitForURL((url) => url.pathname !== "/login");
  await Promise.race([code.waitFor(), left]).catch(() => {});
  if (new URL(page.url()).pathname === "/login") {
    const mail = await fetch(
      control + "/mail?to=" + encodeURIComponent(member.email),
    );
    await code.fill((await mail.json()).Code);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await left;
}

// PROFILE-06: canonical internal destinations survive the login form for
// whoever signs in; nothing that leaves the origin does.
await scenario("sign-in-destinations", async (seen) => {
  const a = await seed.actor("da", nextSource());
  const visitor = await seed.actor("dv", nextSource());
  const shared = await seed.textPost(a, "Destination post");
  const { context, page } = await open(null);
  await loginWithSyntheticProvider(context, [a, visitor]);
  const arrive = async (path, expected) => {
    await page.goto(app + path);
    const { pathname, searchParams, origin } = new URL(page.url());
    assert.equal(origin + pathname, app + "/login", path);
    assert.equal(searchParams.get("returnTo"), expected, path);
    // Playwright does not intercept the target of a redirect.
    await page.reload();
  };

  // A profile link, opened by another member, with a hostile extra query.
  const profile = "/profile/" + a.handle;
  await arrive(profile + "?returnTo=https://evil.example/", profile);
  await signInAs(page, visitor);
  assert.equal(page.url(), app + profile);
  // The name comes from the loaded profile; the header repeats the address.
  await page.getByText("Synthetic da").first().waitFor();
  seen.profileAfterSignIn = true;
  await shot(page, "sign-in-returns-to-profile");
  await live.logout(page);
  await context.clearCookies();

  const post = "/post/" + shared.postId;
  await arrive(post, post);
  await signInAs(page, visitor);
  assert.equal(page.url(), app + post);
  await page.getByText("Destination post").waitFor();
  seen.postAfterSignIn = true;
  await live.logout(page);
  await context.clearCookies();

  // Not canonical: no destination is carried over.
  for (const path of [
    "/profile/not-a-handle",
    "/post/not-a-uuid",
    "/post/" + shared.postId + "/edit",
    "/drafts",
  ])
    await arrive(path, null);

  // Hostile destinations: refused by the form and again by the API.
  const refused = [
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/%2F/evil.example",
    "javascript:alert(1)",
    "/profile/lu/../../..//evil.example",
    "/profile/lu?next=//evil.example",
    "/profile/lu#//evil.example",
    " //evil.example",
    // Next matches paths in any case; the form still wants the canonical one.
    "/profile/UPPER",
  ];
  const sent = [];
  page.on("request", (request) => {
    if (request.url() === app + "/auth/login/start")
      sent.push(request.postDataJSON().returnTo);
  });
  for (const value of refused) {
    await page.goto(app + "/feed?returnTo=" + encodeURIComponent(value));
    assert.equal(new URL(page.url()).origin, app, value);
    await page.reload();
    await page.route("**/auth/login/exchange", (route) => route.abort());
    await page.getByLabel("Email").fill(visitor.email);
    await page.getByLabel("Password").fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("alert").waitFor();
    await page.unroute("**/auth/login/exchange");
    const reply = await live.post(page, "/auth/login/start", {
      returnTo: value,
    });
    const resolved = new URL(reply.returnTo, app);
    assert.equal(resolved.origin, app, value);
  }
  assert.deepEqual(
    sent.filter((value) => !refused.includes(value)),
    refused.map(() => "/training"),
  );
  await page.goto(app + "/login?returnTo=//evil.example");
  await signInAs(page, visitor);
  assert.equal(page.url(), app + "/training");
  seen.destinationsRefused = refused.length;
  seen.pageErrors = page.errors.length;
  assert.equal(seen.pageErrors, 0);
});

// The draft list has an accessible way back, also when it is opened first.
await scenario("drafts-back", async (seen) => {
  const a = await seed.actor("ba", nextSource());
  const { context, page } = await open(a);
  const back = page.getByRole("button", { name: "Back", exact: true });
  await page.goto(app + "/drafts");
  await back.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(app + "/feed");
  seen.directEntry = "/feed";
  // From another screen it returns there. The sidebar links to Drafts.
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto(app + "/profile/" + a.handle);
  await page
    .getByText("@" + a.handle)
    .first()
    .waitFor();
  await page.locator('a[href="/drafts"]:visible').first().click();
  await page.waitForURL(app + "/drafts");
  await back.click();
  await page.waitForURL(app + "/profile/" + a.handle);
  seen.fromProfile = "/profile";
  await enableOffline(page);
  await page.goto(app + "/drafts");
  await page.getByText("No drafts yet").waitFor();
  await context.setOffline(true);
  await page.getByText("Could not verify access").waitFor();
  assert.equal(await back.count(), 0);
  const timerLink = page.getByRole("link", { name: "Open Timer" });
  await timerLink.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(app + "/training");
  await page.locator("[data-timer-pad]").waitFor();
  seen.directEntryOffline = "/training";
  seen.pageErrors = page.errors.length;
  assert.equal(seen.pageErrors, 0);
});

/**
 * Hold one viewer read of the initial access check (the first is the
 * Timer's, the second the social shell's) and log what the tab goes through.
 * The server answers before the hold, so `finish("answer")` delivers a real
 * late response and `finish("disconnect")` a network failure.
 */
async function holdViewer(page, nth, answerFor) {
  const reached = Promise.withResolvers();
  const decided = Promise.withResolvers();
  const finished = Promise.withResolvers();
  const seen = { viewerReads: 0, operations: [] };
  await page.addInitScript(() => {
    /* global document, MutationObserver */
    globalThis.connection = [];
    globalThis.titles = new Set();
    for (const type of ["offline", "online"])
      addEventListener(type, () => globalThis.connection.push(type));
    new MutationObserver(() => {
      for (const title of document.querySelectorAll(".si-gate-body strong"))
        globalThis.titles.add(title.textContent);
    }).observe(document, { childList: true, subtree: true });
  });
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (!body?.query?.startsWith("query Me ")) {
      seen.operations.push(body?.operationName);
      return route.continue().catch(() => {});
    }
    if (++seen.viewerReads !== nth) return route.continue().catch(() => {});
    // The request still carries the cookies it was sent with. `answerFor`
    // lets the API answer it for the member who took over the session.
    const cookie = answerFor
      ?.cookies()
      .map(({ name, value }) => name + "=" + value)
      .join("; ");
    const response = await route.fetch(
      cookie
        ? { headers: { ...(await route.request().allHeaders()), cookie } }
        : {},
    );
    reached.resolve();
    if ((await decided.promise) === "answer") await route.fulfill({ response });
    else await route.abort("internetdisconnected");
    finished.resolve();
  });
  return {
    seen,
    reached: reached.promise,
    finish: (how) => {
      decided.resolve(how);
      return finished.promise;
    },
    /** Switch the connection and wait until the page itself was told. */
    connection: async (online) => {
      const count = await page.evaluate(() => globalThis.connection.length);
      await page.context().setOffline(!online);
      await page.waitForFunction(
        (before) => globalThis.connection.length > before,
        count,
      );
    },
    gates: () => page.evaluate(() => [...globalThis.titles]),
  };
}

const publication = /Preview|Create|Edit|Upload/u;

/**
 * Count every time a text enters the page, from before its first script
 * runs. A node that is removed again before the next assertion still counts:
 * the observer receives the inserted nodes, not the resulting page.
 * Returns a reader for the current count. The text itself is never recorded.
 */
async function watchText(page, text, counter = "insertions") {
  await page.addInitScript(
    ([expected, counter]) => {
      globalThis[counter] = 0;
      new MutationObserver((records) => {
        for (const { type, target, addedNodes } of records)
          for (const node of type === "characterData" ? [target] : addedNodes)
            if (node.textContent?.includes(expected)) globalThis[counter]++;
      }).observe(document, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    },
    [text, counter],
  );
  return () => page.evaluate((counter) => globalThis[counter], counter);
}

/** Replace the browser's session without the product's sign-in. */
async function replaceSession(context, member) {
  await context.clearCookies();
  await live.setLocale(context, app, "en");
  await context.addCookies(member.cookies());
}

/** A private draft on this device, then offline training enabled. */
async function enrolledDraft(member, text) {
  const { context, page } = await open(member);
  await page.goto(app + "/compose");
  await page.getByRole("textbox", { name: "Caption" }).fill(text);
  await page.getByText("Draft saved on this device").waitFor();
  await enableOffline(page);
  await page.close();
  return context;
}

// Drafts when the connection drops during the initial access check: the
// Timer's viewer read is answered, the social shell's is still open.
await scenario("drafts-lost-connection", async (seen) => {
  const a = await seed.actor("da", nextSource());
  const text = "Kept draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const insertions = await watchText(page, text);
  const held = await holdViewer(page, 2);
  await page.goto(app + "/drafts");
  await held.reached;
  await held.connection(false);
  await held.finish("disconnect");
  // R7: no answer names the member, so nothing opens. The way to the Timer is
  // offered, where training stays available and drafts are hidden too.
  await page.getByText("Could not verify access").waitFor();
  await page.waitForTimeout(1000);
  assert.equal(await insertions(), 0);
  seen.viewerReads = held.seen.viewerReads;
  assert.equal(seen.viewerReads, 2);
  await shot(page, "drafts-lost-connection");
  await page.getByRole("link", { name: "Open Timer" }).click();
  await page.waitForURL(app + "/training");
  await page.locator("[data-timer-pad]").waitFor();
  await page.getByRole("button", { name: "Drafts", exact: true }).click();
  await page.getByText("Drafts are hidden for now").waitFor();
  assert.equal(await insertions(), 0);
  seen.offline = "closed, training open";
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  // Without a click, the confirmed account brings the list back.
  await context.setOffline(false);
  await page.getByText(text).waitFor();
  seen.afterReconnect = "list open";
  assert.deepEqual(errors, []);
});

/**
 * An enrolled member's page with an expired access cookie. The connection
 * drops during the renewal, which is left to finish: dropping its answer
 * would lose the new session secret and sign the member out.
 */
async function renewalDuringDrop(context, text) {
  const page = await context.newPage();
  const insertions = await watchText(page, text);
  const held = await holdViewer(page, 0);
  const reached = Promise.withResolvers();
  const release = Promise.withResolvers();
  const renewals = [];
  page.on("requestfinished", (request) => {
    if (request.url().endsWith("/auth/refresh")) renewals.push("finished");
  });
  page.on("requestfailed", (request) => {
    if (request.url().endsWith("/auth/refresh")) renewals.push("failed");
  });
  await page.route("**/auth/refresh", async (route) => {
    const response = await route.fetch();
    reached.resolve();
    await release.promise;
    await route.fulfill({ response });
  });
  await context.clearCookies({ name: "__Host-cubecore_access" });
  await page.goto(app + "/drafts");
  await reached.promise;
  await held.connection(false);
  // Nobody is named yet, so the list waits.
  await page.waitForTimeout(1000);
  assert.equal(await page.getByText(text).count(), 0);
  release.resolve();
  await settle(async () => assert.deepEqual(renewals, ["finished"]));
  return { page, held, renewals, insertions };
}

// The same held read when its answer comes late, and when the connection
// comes back or flaps before it does.
await scenario("drafts-late-answers", async (seen) => {
  const a = await seed.actor("la", nextSource());
  const text = "Late draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  const errors = [];
  const start = async (nth) => {
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    const held = await holdViewer(page, nth);
    const insertions = await watchText(page, text);
    await page.goto(app + "/drafts");
    await held.reached;
    return { page, held, insertions, draft: page.getByText(text) };
  };
  const shell = (page) => page.locator(".si-shell[data-online]").count();

  // A late answer never puts the online shell in an offline tab.
  for (const nth of [1, 2]) {
    const { page, held, draft, insertions } = await start(nth);
    await held.connection(false);
    // The page says so without waiting for the held read.
    await page.getByText("Could not verify access").waitFor({ timeout: 5000 });
    // R7: an answer to a request sent before the drop confirms nobody now.
    await held.finish("answer");
    await page.waitForTimeout(1000);
    assert.equal(await shell(page), 0);
    assert.equal(await insertions(), 0);
    assert.equal(held.seen.viewerReads, nth);
    assert.deepEqual(held.seen.operations, []);

    // The next connection verifies once and opens the online shell.
    await held.connection(true);
    await settle(async () => assert.equal(await shell(page), 1));
    await draft.waitFor();
    await page.waitForTimeout(1000);
    assert.equal(held.seen.viewerReads, nth + 2);
    assert.deepEqual(await held.gates(), ["Could not verify access"]);
    seen["lateAnswer" + nth] = "closed, open after reconnecting";
    await page.close();
  }

  // Flapping while the read is held leaves one check, for the last state.
  for (const online of [true, false]) {
    const { page, held, draft, insertions } = await start(2);
    for (let turn = 0; turn < 4; turn++) {
      await held.connection(false);
      await held.connection(true);
    }
    if (!online) await held.connection(false);
    await page.waitForTimeout(500);
    assert.equal(held.seen.viewerReads, 2);
    await held.finish("disconnect");
    if (online) await draft.waitFor();
    await settle(async () => assert.equal(await shell(page), online ? 1 : 0));
    await page.waitForTimeout(3000);
    seen["readsAfterFlaps" + (online ? "Online" : "Offline")] =
      held.seen.viewerReads;
    assert.equal(held.seen.viewerReads, online ? 4 : 2);
    assert.equal(await draft.count(), online ? 1 : 0);
    if (!online) assert.equal(await insertions(), 0);
    assert.ok(!held.seen.operations.some((name) => publication.test(name)));
    await context.setOffline(false);
    await page.close();
  }

  // Reconnecting without an answer still confirms nobody.
  const { page, held, draft, insertions } = await start(2);
  await held.connection(false);
  await page.getByText("Could not verify access").waitFor();
  await page.route("**/graphql", (route) => route.abort("connectionreset"));
  await held.finish("disconnect");
  await held.connection(true);
  await page.waitForTimeout(1500);
  assert.equal(await insertions(), 0);
  assert.equal(await shell(page), 0);
  await page.unroute("**/graphql");
  await page.getByRole("button", { name: "Try again" }).click();
  await draft.waitFor();
  seen.reconnectWithoutAnswer = "closed until an answer names the member";
  await page.close();

  // A renewal in progress is left to finish. Dropping its answer would lose
  // the new session secret and sign the member out.
  {
    const { page, held, renewals } = await renewalDuringDrop(context, text);
    // A renewal names nobody. The list stays closed here and in the Timer,
    // training stays open, and reconnecting opens the list without a click.
    await page.getByText("Could not verify access").waitFor();
    assert.equal(await page.getByText(text).count(), 0);
    const timer = await context.newPage();
    const inTimer = await watchText(timer, text);
    await timer.goto(app + "/training#drafts");
    await timer.getByText("Drafts are hidden for now").waitFor();
    await timer.getByRole("button", { name: "Back", exact: true }).click();
    await timer.locator("[data-timer-pad]").waitFor();
    assert.equal(await inTimer(), 0);
    await timer.close();
    await held.connection(true);
    await settle(async () => assert.equal(await shell(page), 1));
    await page.getByText(text).waitFor();
    assert.deepEqual(renewals, ["finished"]);
    assert.deepEqual(await held.gates(), ["Could not verify access"]);
    seen.renewalDuringDrop =
      "finished once, closed until reconnecting, also in the Timer";
  }
  assert.deepEqual(errors, []);
});

// R3 to R5 asked for A's list to open offline right after the renewal. Renzo
// decided the opposite for R7. This is the stronger check in its place: nothing
// enters the page after the renewal, and the confirmed account restores it.
await scenario("drafts-renewal-stays-closed", async (seen) => {
  const a = await seed.actor("lr", nextSource());
  const text = "Renewed draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  const { page, held, insertions } = await renewalDuringDrop(context, text);
  await page.waitForTimeout(3000);
  seen.gates = await held.gates();
  seen.insertionsAfterRenewal = await insertions();
  assert.equal(seen.insertionsAfterRenewal, 0);
  await held.connection(true);
  await page.getByText(text).waitFor();
  seen.afterReconnect = "list open";
});

// What must stay closed when the connection drops during the check.
await scenario("drafts-access-fences", async (seen) => {
  const a = await seed.actor("fa", nextSource());
  const b = await seed.actor("fb", nextSource());
  const text = "Fenced draft " + randomUUID().slice(0, 4);
  const begin = async (context, nth, prepare, answerFor) => {
    const page = await context.newPage();
    await prepare?.(page);
    const held = await holdViewer(page, nth, answerFor);
    await page.goto(app + "/drafts");
    await held.reached;
    return { page, held };
  };
  const gate = (page, title) =>
    page.locator(".si-gate-body").getByText(title).waitFor();
  const closed = async (page) => {
    assert.equal(await page.getByText(text).count(), 0);
    assert.equal(await page.locator(".si-shell").count(), 0);
  };

  // Never enrolled: no local list, and the next connection opens it.
  {
    const { context } = await open(b);
    const { page, held } = await begin(context, 2);
    await held.connection(false);
    await held.finish("disconnect");
    await gate(page, "Sign in to see the community");
    await closed(page);
    await held.connection(true);
    await page.getByText("No drafts yet").waitFor();
    seen.notEnrolled = "closed offline, open after reconnecting";
    await context.close();
  }

  // Control for the observation below: it does see A's caption for A.
  {
    const context = await enrolledDraft(a, text);
    const insertions = {};
    const { page, held } = await begin(context, 1, async (page) => {
      insertions.read = await watchText(page, text);
    });
    await held.connection(false);
    await held.finish("disconnect");
    await gate(page, "Could not verify access");
    await page.waitForTimeout(1000);
    seen.ownerInsertionsOffline = await insertions.read();
    assert.equal(seen.ownerInsertionsOffline, 0);
    await held.connection(true);
    await page.getByText(text).waitFor();
    seen.ownerInsertions = await insertions.read();
    assert.ok(seen.ownerInsertions > 0, "The observer must see an open draft");
    await context.close();
  }

  // Synthetic control: the cookies are B's while the device gate is still
  // A's. The product's sign-in closes that gate first, see
  // drafts-product-switch. A's caption must never enter B's page, not even
  // for one render, from before the page mounts until B's list has settled.
  seen.mixedInsertions = {};
  for (const [name, nth, ending] of [
    ["firstReadAnswered", 1, "answer"],
    ["firstReadLost", 1, "disconnect"],
    ["secondReadAnswered", 2, "answer"],
    ["secondReadLost", 2, "disconnect"],
  ]) {
    const context = await enrolledDraft(a, text);
    await replaceSession(context, b);
    let insertions;
    const { page, held } = await begin(context, nth, async (page) => {
      insertions = await watchText(page, text);
    });
    await held.connection(false);
    // Long enough for an offline check to open a list.
    await page.waitForTimeout(1000);
    const whileHeld = await insertions();
    await held.finish(ending);
    await page.waitForTimeout(1000);
    await held.connection(true);
    const settled = await page
      .getByText("No drafts yet")
      .waitFor({ timeout: 10_000 })
      .then(
        () => true,
        () => false,
      );
    await page.waitForTimeout(1000);
    const total = await insertions();
    seen.mixedInsertions[name] = { whileHeld, total, settled };
    assert.ok(!held.seen.operations.some((name) => publication.test(name)));

    // A's data is kept: it opens for A again, online and after a cold start.
    await replaceSession(context, a);
    await page.unroute("**/graphql");
    await page.reload();
    await page.getByText(text).waitFor();
    assert.ok((await insertions()) > 0);
    if (name === "firstReadLost") {
      await enableOffline(page);
      await page.close();
      await context.setOffline(true);
      const cold = await context.newPage();
      await cold.goto(app + "/training#drafts");
      await cold.getByText("Drafts are hidden for now").waitFor();
      assert.equal(await cold.getByText(text).count(), 0);
      await context.setOffline(false);
      await cold.getByText(text).waitFor();
      seen.returnOfA = "draft kept, hidden offline and open once confirmed";
    }
    await context.close();
  }
  assert.ok(
    Object.values(seen.mixedInsertions).every(
      ({ total, settled }) => total === 0 && settled,
    ),
    "A's caption entered B's page, or B's list did not open",
  );

  // The session changes hands between the two reads of a later check. The
  // first one answered for A, whose list is open. The second one closes it.
  {
    const context = await enrolledDraft(a, text);
    const page = await context.newPage();
    const held = await holdViewer(page, 4, b);
    await page.goto(app + "/drafts");
    await page.getByText(text).waitFor();
    await recheck(page);
    await held.reached;
    assert.equal(await page.getByText(text).count(), 1);
    await replaceSession(context, b);
    await held.finish("answer");
    await gate(page, "Your session ended");
    await closed(page);
    await recheck(page);
    await page.getByText("No drafts yet").waitFor();
    assert.equal(await page.getByText(text).count(), 0);
    seen.switchBetweenReads = "closed by the late answer";
    await context.close();
  }

  // B's access cookie has expired, so nobody is named until a renewal and a
  // viewer read are answered. Nothing opens while the renewal is pending.
  {
    const context = await enrolledDraft(a, text);
    await replaceSession(context, b);
    await context.clearCookies({ name: "__Host-cubecore_access" });
    const page = await context.newPage();
    const insertions = await watchText(page, text);
    const held = await holdViewer(page, 0);
    const reached = Promise.withResolvers();
    const lost = Promise.withResolvers();
    await page.route("**/auth/refresh", async (route) => {
      reached.resolve();
      await lost.promise;
      await route.abort("internetdisconnected");
    });
    // What happens once it is lost: drafts-unresolved-owner.
    await page.goto(app + "/drafts");
    await reached.promise;
    await held.connection(false);
    await page.waitForTimeout(1000);
    seen.unnamedWhilePending = await insertions();
    assert.equal(seen.unnamedWhilePending, 0);
    lost.resolve();
    await context.close();
  }

  // The permission ends before the drop, then while the list is open online.
  for (const before of [true, false]) {
    const context = await enrolledDraft(a, text);
    const { page, held } = await begin(context, 2, (page) =>
      page.clock.install(),
    );
    const expire = () => page.clock.setSystemTime(Date.now() + 8 * 86_400_000);
    if (before) {
      await expire();
      await held.connection(false);
      await gate(page, "Sign in to see the community");
      await held.finish("answer");
    } else {
      await held.finish("answer");
      await page.getByText(text).waitFor();
      await expire();
      await settle(async () =>
        assert.ok((await held.gates()).includes("Your session ended")),
      );
    }
    await page.waitForTimeout(1000);
    await closed(page);
    seen[before ? "expiredBefore" : "expiredAfter"] = "closed";
    await context.close();
  }

  // Sign-out in another offline tab while the read is still held.
  {
    const context = await enrolledDraft(a, text);
    const { page, held } = await begin(context, 2);
    await held.connection(false);
    const other = await context.newPage();
    await other.goto(app + "/training");
    await other.getByRole("button", { name: "Sign out" }).click();
    await other.getByText("Training is locked on this device").waitFor();
    await held.finish("answer");
    await page.waitForTimeout(1000);
    await closed(page);
    // Reconnecting finishes the sign-out and opens nothing.
    await held.connection(true);
    await gate(page, "Sign in to see the community");
    await closed(page);
    assert.deepEqual(held.seen.operations, []);
    seen.signOut = "closed in both tabs, still closed after reconnecting";
    await context.close();
  }
});

// The same switch through the product's own sign-in, which closes the
// previous gate before it starts.
await scenario("drafts-product-switch", async (seen) => {
  const a = await seed.actor("pa", nextSource());
  const b = await seed.actor("pb", nextSource());
  const text = "Switched draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  await loginWithSyntheticProvider(context, [a, b]);
  const before = await context.newPage();
  await before.goto(app + "/drafts");
  await before.getByText(text).waitFor();
  const signIn = async (member) => {
    const page = await context.newPage();
    await page.goto(app + "/login");
    await signInAs(page, member);
    await page.close();
  };

  await signIn(b);
  await before.getByText("Your session ended").waitFor();
  assert.equal(await before.getByText(text).count(), 0);
  seen.previousTab = "closed";
  await before.close();

  const page = await context.newPage();
  const insertions = await watchText(page, text);
  const held = await holdViewer(page, 1);
  await page.goto(app + "/drafts");
  await held.reached;
  await held.connection(false);
  await page.waitForTimeout(1000);
  await held.finish("answer");
  await page.waitForTimeout(1000);
  await held.connection(true);
  await page.getByText("No drafts yet").waitFor();
  await page.waitForTimeout(1000);
  seen.insertionsForB = await insertions();
  assert.equal(seen.insertionsForB, 0);
  await page.close();

  await signIn(a);
  const again = await context.newPage();
  await again.goto(app + "/drafts");
  await again.getByText(text).waitFor();
  seen.returnOfA = "draft kept";
});

/**
 * Whose the device permission is right now: "a", "b", "none". Members are
 * never recorded by identifier.
 */
async function deviceOwner(page, a, b) {
  const member = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open("cubecore-training-v1");
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const db = opening.result;
          const read = db
            .transaction("gate")
            .objectStore("gate")
            .get("current");
          read.onsuccess = () => {
            db.close();
            resolve(read.result?.member ?? null);
          };
        };
      }),
  );
  return member === null
    ? "none"
    : member === a?.id
      ? "a"
      : member === b?.id
        ? "b"
        : "other";
}

/** A's Drafts, open and observed. The positive control of every switch. */
async function observedTab(context, text) {
  const page = await context.newPage();
  const insertions = await watchText(page, text);
  await page.goto(app + "/drafts");
  await page.getByText(text).waitFor();
  assert.ok((await insertions()) > 0, "The observer must see A's own draft");
  return { page, insertions };
}

/** Ask an open tab to check access again, as a new connection does. */
function recheck(page) {
  return page.evaluate(() => globalThis.dispatchEvent(new Event("online")));
}

/**
 * At the request that will issue the next member's session, read the device
 * permission and whether A's tab had already closed. Nothing waits here.
 */
async function guardIssue(context, path, tab, text, a) {
  const issued = {};
  await context.route("**" + path, async (route) => {
    issued.deviceOwner = await deviceOwner(route.request().frame().page(), a);
    issued.tabClosedFirst = (await tab.getByText(text).count()) === 0;
    await route.continue();
  });
  return issued;
}

/**
 * After B took over: the open tab, then a new one that is told nobody's name
 * and loses every answer, then a cold offline start of the Timer's Drafts.
 * None may show A's caption, and B's own list opens on reconnecting.
 */
async function assertTakenOver(context, text, tab) {
  if (tab) {
    const before = await tab.insertions();
    await recheck(tab.page);
    await tab.page.getByText("No drafts yet").waitFor();
    assert.equal((await tab.insertions()) - before, 0, "The open tab");
  }
  await context.clearCookies({ name: "__Host-cubecore_access" });
  const page = await context.newPage();
  const insertions = await watchText(page, text);
  const held = await holdViewer(page, 0);
  const reached = Promise.withResolvers();
  const lost = Promise.withResolvers();
  await page.route("**/auth/refresh", async (route) => {
    reached.resolve();
    await lost.promise;
    await route.abort("internetdisconnected");
  });
  await page.goto(app + "/drafts");
  await reached.promise;
  await held.connection(false);
  await page.waitForTimeout(500);
  lost.resolve();
  await page.waitForTimeout(1500);
  const afterLoss = await insertions();
  const cold = await context.newPage();
  const coldInsertions = await watchText(cold, text);
  await cold.goto(app + "/training#drafts");
  await cold.getByText("Training locked").waitFor();
  await cold.waitForTimeout(500);
  const afterColdStart = await coldInsertions();
  await cold.close();
  await page.unroute("**/auth/refresh");
  await held.connection(true);
  await page.getByText("No drafts yet").waitFor();
  await page.waitForTimeout(500);
  const total = await insertions();
  assert.ok(!held.seen.operations.some((name) => publication.test(name)));
  await page.close();
  assert.deepEqual(
    { afterLoss, afterColdStart, total },
    {
      afterLoss: 0,
      afterColdStart: 0,
      total: 0,
    },
  );
  return { afterLoss, afterColdStart, total };
}

async function submitPassword(page, member) {
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill("synthetic-password");
}
async function enterCode(page, member) {
  const code = page.locator('input[name="code"]');
  await code.waitFor();
  const mail = await fetch(
    control + "/mail?to=" + encodeURIComponent(member.email),
  );
  await code.fill((await mail.json()).Code);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}
const googleSignIn = async (page) => {
  const left = page.waitForURL((url) => url.pathname !== "/login");
  await page.getByRole("button", { name: "Google", exact: true }).click();
  await left;
};

// AUTH-08: the three requests that can issue another member's session, with
// A's Drafts open in another tab. During a sign-in with several steps A is
// still signed in and stays open; the last step has to close A first.
await scenario("account-switch-sign-in", async (seen) => {
  const known = await seed.actor("wb", nextSource());
  const google = {
    ...(await seed.actor("wg", nextSource(), "google")),
    provider: "google",
  };
  const fresh = { handle: "int_wn_" + randomUUID().slice(0, 8) };
  fresh.email = fresh.handle + "@example.test";
  const text = "Switch draft " + randomUUID().slice(0, 4);

  for (const [name, path, steps] of [
    ["googleExchange", "/auth/login/exchange", googleSignIn],
    [
      "passwordCode",
      "/auth/login/verify",
      async (page, reopen) => {
        await submitPassword(page, known);
        await page
          .getByRole("button", { name: "Sign in", exact: true })
          .click();
        await page.locator('input[name="code"]').waitFor();
        await reopen();
        const left = page.waitForURL((url) => url.pathname !== "/login");
        await enterCode(page, known);
        await left;
      },
    ],
    [
      "signup",
      "/auth/signup/complete",
      async (page, reopen) => {
        await page.getByRole("button", { name: "Create account" }).click();
        await submitPassword(page, fresh);
        await page.locator('button[type="submit"]').click();
        await enterCode(page, fresh);
        await page.locator('input[name="handle"]').waitFor();
        await reopen();
        await page.locator('input[name="displayName"]').fill("Synthetic new");
        await page.locator('input[name="handle"]').fill(fresh.handle);
        await page.locator('input[name="age"]').check();
        const left = page.waitForURL((url) => url.pathname !== "/login");
        await page.locator('button[type="submit"]').click();
        await left;
      },
    ],
  ]) {
    // Issuing B's session revokes A's, so every case starts with its own A.
    const a = await seed.actor("wa", nextSource());
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [a, known, google, fresh]);
    const tab = await observedTab(context, text);
    const issued = await guardIssue(context, path, tab.page, text, a);
    const login = await context.newPage();
    await login.goto(app + "/login");
    let keptUntilLastStep;
    let atLastStep = await tab.insertions();
    await steps(login, async () => {
      // I1a: the steps before the last one leave A as it was. R5 closed A at
      // the first of them.
      await tab.page.waitForTimeout(1000);
      keptUntilLastStep =
        (await tab.page.getByText(text).count()) === 1 &&
        (await deviceOwner(login, a)) === "a" &&
        issued.deviceOwner === undefined;
      assert.ok(keptUntilLastStep, "A must stay open while B still types");
      atLastStep = await tab.insertions();
    });
    await login.close();
    const inOpenTab = (await tab.insertions()) - atLastStep;
    seen[name] = { ...issued, keptUntilLastStep, inOpenTab };
    assert.deepEqual(issued, { deviceOwner: "none", tabClosedFirst: true });
    assert.equal(inOpenTab, 0);
    Object.assign(seen[name], await assertTakenOver(context, text, tab));
    await context.close();
  }
});

// The same switch with nothing held or routed: A's caption leaves the open tab
// before the browser sends the request that issues B's session.
await scenario("account-switch-unheld", async (seen) => {
  const google = async (label) => ({
    ...(await seed.actor(label, nextSource(), "google")),
    provider: "google",
  });
  const a = await google("ta");
  const b = await google("tb");
  const text = "Timed draft " + randomUUID().slice(0, 4);
  const members = [b];
  const context = await enrolledDraft(a, text);
  await loginWithSyntheticProvider(context, members);
  const tab = await observedTab(context, text);
  await tab.page.evaluate((caption) => {
    new MutationObserver(() => {
      if (document.body.textContent.includes(caption)) globalThis.left = null;
      else globalThis.left ??= Date.now();
    }).observe(document.body, { childList: true, subtree: true });
  }, text);
  const signIn = async (member) => {
    members.splice(0, 1, member);
    const login = await context.newPage();
    await login.goto(app + "/login");
    await login.evaluate(() => {
      const send = globalThis.fetch;
      globalThis.fetch = async (...request) => {
        if (String(request[0]).endsWith("/auth/login/exchange"))
          globalThis.sessionStorage.setItem("sent", String(Date.now()));
        return send(...request);
      };
    });
    await googleSignIn(login);
    const sent = await login.evaluate(() =>
      Number(globalThis.sessionStorage.getItem("sent")),
    );
    await login.close();
    assert.ok(sent > 0);
    return sent;
  };
  seen.closedBeforeRequestMs = [];
  for (let round = 0; round < 8; round++) {
    const sent = await signIn(b);
    await settle(async () =>
      assert.equal(await tab.page.getByText(text).count(), 0),
    );
    const left = await tab.page.evaluate(() => globalThis.left);
    seen.closedBeforeRequestMs.push(sent - left);
    await signIn(a);
    await recheck(tab.page);
    await tab.page.getByText(text).waitFor();
  }
  assert.ok(seen.closedBeforeRequestMs.every((margin) => margin >= 0));
  await context.close();
});

// A's access ends first, in each way the client supports, and then B signs
// in. The Google button issues the session in one request.
await scenario("account-switch-after-close", async (seen) => {
  const b = {
    ...(await seed.actor("vb", nextSource(), "google")),
    provider: "google",
  };
  const text = "Closed draft " + randomUUID().slice(0, 4);
  const closed = async (tab) =>
    settle(async () => assert.equal(await tab.page.getByText(text).count(), 0));
  const signOut = async (context) => {
    const timer = await context.newPage();
    await timer.goto(app + "/training");
    await timer.getByRole("button", { name: "Sign out" }).click();
    return timer;
  };
  const endings = {
    signOut: async (context, tab) => {
      const timer = await signOut(context);
      await timer.waitForURL(app + "/login");
      await closed(tab);
      await timer.close();
    },
    offlineSignOut: async (context, tab) => {
      const timer = await context.newPage();
      await timer.goto(app + "/training");
      const out = timer.getByRole("button", { name: "Sign out" });
      await out.waitFor();
      await context.setOffline(true);
      await closed(tab);
      await out.click();
      await timer.getByText("Training is locked on this device").waitFor();
      await closed(tab);
      await timer.close();
      await context.setOffline(false);
    },
    permissionExpired: async (_context, tab) => {
      await tab.page.clock.setSystemTime(Date.now() + 8 * 86_400_000);
      await closed(tab);
    },
    // Ended by the server, as after a revocation. No tab was told.
    sessionEnded: async (context, tab) => {
      const other = await context.newPage();
      await other.goto(app + "/login");
      await live.post(other, "/auth/logout", {});
      await other.close();
      await recheck(tab.page);
      await closed(tab);
    },
  };
  for (const [name, end] of Object.entries(endings)) {
    const a = await seed.actor("va", nextSource());
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [b]);
    const page = await context.newPage();
    if (name === "permissionExpired") await page.clock.install();
    const insertions = await watchText(page, text);
    await page.goto(app + "/drafts");
    await page.getByText(text).waitFor();
    const tab = { page, insertions };
    assert.ok((await insertions()) > 0);
    await end(context, tab);
    const login = await context.newPage();
    await login.goto(app + "/login");
    const owner = await deviceOwner(login, a, b);
    assert.equal(owner, "none");
    const issued = await guardIssue(
      context,
      "/auth/login/exchange",
      page,
      text,
      a,
    );
    await googleSignIn(login);
    await login.close();
    assert.deepEqual(issued, { deviceOwner: "none", tabClosedFirst: true });
    if (name === "permissionExpired") await page.close();
    seen[name] = await assertTakenOver(
      context,
      text,
      name === "permissionExpired" ? null : tab,
    );
    await context.close();
  }
});

// Sign-in while A's tab holds the session lock, and between its two reads.
await scenario("account-switch-race", async (seen) => {
  const b = {
    ...(await seed.actor("xb", nextSource(), "google")),
    provider: "google",
  };
  const code = await seed.actor("xc", nextSource());
  const text = "Raced draft " + randomUUID().slice(0, 4);
  const queued = (page) =>
    settle(async () => {
      const { pending } = await page.evaluate(() => navigator.locks.query());
      assert.ok(
        pending.some(({ name }) => name === "cubecore-identity-session"),
      );
    });

  // B's sign-in waits for A's renewal and then closes A's access.
  {
    const a = await seed.actor("xa", nextSource());
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [b]);
    const tab = await observedTab(context, text);
    const reached = Promise.withResolvers();
    const release = Promise.withResolvers();
    await tab.page.route("**/auth/refresh", async (route) => {
      reached.resolve();
      await release.promise;
      await route.continue();
    });
    const login = await context.newPage();
    await login.goto(app + "/login");
    await context.clearCookies({ name: "__Host-cubecore_access" });
    await recheck(tab.page);
    await reached.promise;
    const issued = await guardIssue(
      context,
      "/auth/login/exchange",
      tab.page,
      text,
      a,
    );
    const entered = googleSignIn(login);
    await queued(login);
    assert.equal(issued.deviceOwner, undefined);
    release.resolve();
    await entered;
    await login.close();
    assert.deepEqual(issued, { deviceOwner: "none", tabClosedFirst: true });
    seen.renewalPending = {
      ...issued,
      ...(await assertTakenOver(context, text, tab)),
    };
    await context.close();
  }

  // B's session is issued and its cookies are stored, but the page never
  // sees the answer. A's open tab checks again right away.
  {
    const a = await seed.actor("xa", nextSource());
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [b]);
    const tab = await observedTab(context, text);
    const before = await tab.insertions();
    const login = await context.newPage();
    await login.goto(app + "/login");
    let owner;
    await context.route("**/auth/login/exchange", async (route) => {
      owner = await deviceOwner(login, a, b);
      await route.fetch();
      await route.abort("connectionreset");
    });
    await login.getByRole("button", { name: "Google", exact: true }).click();
    await login.getByRole("alert").waitFor();
    assert.equal(owner, "none");
    seen.issueAnswerLost = {
      deviceOwner: owner,
      ...(await assertTakenOver(context, text, tab)),
      inOpenTab: (await tab.insertions()) - before,
    };
    assert.equal(seen.issueAnswerLost.inOpenTab, 0);
    await context.close();
  }

  // A's tab is between its two viewer reads when B sends the password. R5 asked
  // for A to close here. I1a keeps A until the request that can issue B's
  // session, and asks for a confirmed closure before that one instead.
  {
    const a = await seed.actor("xa", nextSource());
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [code]);
    const login = await context.newPage();
    await login.goto(app + "/login");
    await submitPassword(login, code);
    const page = await context.newPage();
    const insertions = await watchText(page, text);
    const held = await holdViewer(page, 1);
    await page.goto(app + "/drafts");
    await held.reached;
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await queued(login);
    await held.finish("answer");
    await login.locator('input[name="code"]').waitFor();
    await page.getByText(text).waitFor();
    seen.betweenReads = {
      whileTyping: await deviceOwner(login, a, b),
      session: await sessionOwner(login, a, b),
    };
    assert.deepEqual(seen.betweenReads, { whileTyping: "a", session: "a" });
    const issued = await guardIssue(
      context,
      "/auth/login/verify",
      page,
      text,
      a,
    );
    const atCode = await insertions();
    const left = login.waitForURL((url) => url.pathname !== "/login");
    await enterCode(login, code);
    await left;
    await login.close();
    assert.deepEqual(issued, { deviceOwner: "none", tabClosedFirst: true });
    seen.betweenReads.atCode = issued;
    seen.betweenReads.insertionsAfterCode = (await insertions()) - atCode;
    assert.equal(seen.betweenReads.insertionsAfterCode, 0);
    await assertTakenOver(context, text, { page, insertions });
    await context.close();
  }
});

/** A page's private content, as a string to find or an element to match. */
const visible = (page, sentinel) => page.evaluate(contains, sentinel);
const contains = ({ text, selector }) =>
  text
    ? document.body.textContent.includes(text)
    : document.querySelector(selector) !== null;

/**
 * Stop a tab's JavaScript in the debugger, as a suspended tab is stopped.
 * `resume` returns what its document held in the task that continued and in
 * the first animation callback after it.
 */
async function pauseTab(page, sentinel, { idle = false } = {}) {
  await page.bringToFront();
  const debug = await page.context().newCDPSession(page);
  await debug.send("Debugger.enable");
  const paused = new Promise((resolve) =>
    debug.once("Debugger.paused", resolve),
  );
  const samples = page.evaluate(
    async ([sentinel, source, idle]) => {
      const contains = new Function("return " + source)();
      // Stopped during its own check, the tab also keeps the session lock. The
      // sign-in then gives up at that lock, which has a scenario of its own.
      const checking = async () => {
        const { held, pending } = await navigator.locks.query();
        return [...held, ...pending].some(
          ({ name }) => name === "cubecore-identity-session",
        );
      };
      while (idle && (await checking()))
        await new Promise((resolve) => setTimeout(resolve, 20));
      // eslint-disable-next-line no-debugger
      debugger;
      const task = contains(sentinel);
      return new Promise((resolve) =>
        requestAnimationFrame(() =>
          resolve({ task, frame: contains(sentinel) }),
        ),
      );
    },
    [sentinel, contains.toString(), idle],
  );
  // A failed scenario closes the page while it is still stopped.
  samples.catch(() => {});
  await paused;
  return {
    resume: async () => {
      await debug.send("Debugger.resume");
      await page.bringToFront();
      const result = await samples;
      await debug.detach();
      return result;
    },
  };
}

/** How many private views the browser still counts as open. */
function openViews(page) {
  return page.evaluate(async () => {
    const { held } = await navigator.locks.query();
    return held.filter(({ name }) => name.startsWith("cubecore-open-view-v1:"))
      .length;
  });
}

/** Whose session the browser has, asked from a page that opens nothing. */
async function sessionOwner(page, a, b) {
  const { me } = await live.graphql(page, "query Me { me { id } }");
  return me.id === a.id ? "a" : me.id === b.id ? "b" : "other";
}

const refusal = /Another CubeCore tab is still open with the previous account/u;
const retired = /Offline training is now off on this device/u;

// AUTH-08: a tab that cannot run cannot close. B's sign-in is refused within
// a fixed time and sends nothing, so A's content is never kept under B's
// session. Once the tab runs, it closes, and the same sign-in succeeds. The
// tab is then stopped again during the switch and resumes with nothing of A.
const pausedText = "Paused draft " + randomUUID().slice(0, 4);
const pausedViews = {
  drafts: { path: "/drafts", sentinel: { text: pausedText } },
  timerDrafts: { path: "/training#drafts", sentinel: { text: pausedText } },
  timerHistory: {
    path: "/training",
    sentinel: { selector: ".training-history > li" },
    prepare: async (page) => assert.equal(await attempts(page), 1),
  },
  attachment: {
    path: "/compose",
    sentinel: { selector: 'video[src^="blob:"]' },
    prepare: async (page) =>
      page.locator('input[type="file"]').setInputFiles(clip),
  },
};
for (const [name, { path, sentinel, prepare }] of Object.entries(pausedViews))
  await scenario("account-switch-paused-" + name, async (seen) => {
    const google = async (label) => ({
      ...(await seed.actor(label, nextSource(), "google")),
      provider: "google",
    });
    const b = await google("pq");
    const a = await google("pp");
    const members = [b];
    const context = await enrolledDraft(a, pausedText);
    await loginWithSyntheticProvider(context, members);
    const solving = await context.newPage();
    await solving.goto(app + "/training");
    await live.solve(solving);
    assert.equal(await attempts(solving), 1);
    await solving.close();
    const tab = await context.newPage();
    await tab.goto(app + path);
    if (path.startsWith("/training"))
      await tab.locator("[data-timer-pad], .si-local").first().waitFor();
    await prepare?.(tab);
    await settle(async () => assert.ok(await visible(tab, sentinel)));

    const login = await context.newPage();
    await login.goto(app + "/login");
    let issuing = 0;
    context.on("request", (request) => {
      if (request.url().endsWith("/auth/login/exchange")) issuing++;
    });
    const stopped = await pauseTab(tab, sentinel, { idle: true });
    const started = Date.now();
    await login.getByRole("button", { name: "Google", exact: true }).click();
    await login.getByText(refusal).waitFor({ timeout: 10_000 });
    const refusedAfterMs = Date.now() - started;
    await login.getByText(retired).waitFor();
    Object.assign(seen, {
      refusedAfterMs,
      issuingRequests: issuing,
      session: await sessionOwner(login, a, b),
      deviceOwner: await deviceOwner(login, a, b),
    });
    // The product's limit is two seconds. The rest is the sign-in itself.
    assert.ok(refusedAfterMs >= 1900 && refusedAfterMs < 4000);
    assert.equal(seen.issuingRequests, 0);
    assert.equal(seen.session, "a");
    assert.equal(seen.deviceOwner, "none");
    // Still A's session, so the retained content is not a prior account's.
    await stopped.resume();
    await settle(async () => assert.equal(await visible(tab, sentinel), false));

    // It confirms with its next frame. Stopped before that, it would still
    // count as open, and the retry would be refused again.
    await settle(async () => assert.equal(await openViews(login), 0));

    // Closed and stopped again. This time the switch completes meanwhile.
    const again = await pauseTab(tab, sentinel, { idle: true });
    await googleSignIn(login);
    seen.sessionAfterRetry = await sessionOwner(login, a, b);
    assert.equal(seen.sessionAfterRetry, "b");
    seen.resumedUnderB = await again.resume();
    assert.deepEqual(seen.resumedUnderB, { task: false, frame: false });
    await login.waitForTimeout(1500);
    seen.afterResume = await visible(tab, sentinel);
    assert.equal(seen.afterResume, false);
    // Nothing A had in progress was written for B.
    await login.goto(app + "/training");
    await login.locator("[data-timer-pad]").waitFor();
    seen.solvesOfB = await attempts(login);
    assert.equal(seen.solvesOfB, 0);
    await login.goto(app + "/drafts");
    await login.getByText("No drafts yet").waitFor();

    // A's draft and unsynced solve are kept for A.
    members.push(a);
    await login.goto(app + "/login");
    await googleSignIn(login);
    await login.goto(app + "/training");
    await login.locator("[data-timer-pad]").waitFor();
    seen.solvesOfA = await attempts(login);
    assert.equal(seen.solvesOfA, 1);
    await login.goto(app + "/drafts");
    await login.getByText(pausedText).waitFor();
    await context.close();
  });

// The stopped tab may also own the session lock, as during its own request.
// The sign-in gives up before it changed anything, so A keeps offline training.
await scenario("account-switch-paused-session-lock", async (seen) => {
  const google = async (label) => ({
    ...(await seed.actor(label, nextSource(), "google")),
    provider: "google",
  });
  const a = await google("pa");
  const b = await google("pb");
  const text = "Locked draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  await loginWithSyntheticProvider(context, [b]);
  const tab = await observedTab(context, text);
  await tab.page.evaluate(
    () =>
      new Promise((resolve) => {
        void navigator.locks.request("cubecore-identity-session", () => {
          resolve();
          return new Promise((release) => (globalThis.freeLock = release));
        });
      }),
  );
  const login = await context.newPage();
  await login.goto(app + "/login");
  let issuing = 0;
  context.on("request", (request) => {
    if (request.url().endsWith("/auth/login/exchange")) issuing++;
  });
  const stopped = await pauseTab(tab.page, { text });
  const started = Date.now();
  await login.getByRole("button", { name: "Google", exact: true }).click();
  await login
    .getByText(/Another CubeCore tab is still using your session/u)
    .waitFor({ timeout: 10_000 });
  seen.refusedAfterMs = Date.now() - started;
  assert.ok(seen.refusedAfterMs >= 4900 && seen.refusedAfterMs < 7000);
  assert.equal(await login.getByText(retired).count(), 0);
  seen.issuingRequests = issuing;
  assert.equal(seen.issuingRequests, 0);
  seen.deviceOwner = await deviceOwner(login, a, b);
  assert.equal(seen.deviceOwner, "a");
  await stopped.resume();
  assert.equal(await tab.page.getByText(text).count(), 1);
  // The lock is free again: the same button signs B in, after A closed.
  await tab.page.evaluate(() => globalThis.freeLock());
  await googleSignIn(login);
  seen.sessionAfterRetry = await sessionOwner(login, a, b);
  assert.equal(seen.sessionAfterRetry, "b");
  assert.equal(await tab.page.getByText(text).count(), 0);
  await context.close();
});

// A tab that is busy, not stopped, delays the switch until it has closed.
// A page restored by Back holds nothing of the previous member either.
await scenario("account-switch-busy-and-restored", async (seen) => {
  const google = async (label) => ({
    ...(await seed.actor(label, nextSource(), "google")),
    provider: "google",
  });
  const b = await google("qb");
  const text = "Restored draft " + randomUUID().slice(0, 4);
  const sentinel = { text };

  // Busy for one second from the moment the sign-in starts.
  {
    const a = await google("qa");
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [b]);
    const tab = await observedTab(context, text);
    await tab.page.evaluate((caption) => {
      new MutationObserver(() => {
        if (!document.body.textContent.includes(caption))
          globalThis.left ??= Date.now();
      }).observe(document.body, { childList: true, subtree: true });
    }, text);
    const login = await context.newPage();
    await login.goto(app + "/login");
    let sent;
    login.on("request", (request) => {
      if (request.url().endsWith("/auth/login/exchange")) sent = Date.now();
    });
    const busy = tab.page.evaluate(() => {
      const end = Date.now() + 1000;
      while (Date.now() < end);
      return end;
    });
    await googleSignIn(login);
    const freeAt = await busy;
    const left = await tab.page.evaluate(() => globalThis.left);
    seen.busy = {
      closedAfterBusy: left >= freeAt,
      closedBeforeMs: sent - left,
    };
    assert.ok(left >= freeAt, "The tab must have been busy during the switch");
    assert.ok(sent >= left);
    await context.close();
  }

  // The browser's own history, with its page cache enabled.
  const cached = await live.launch(undefined, {
    ignoreDefaultArgs: ["--disable-back-forward-cache"],
  });
  try {
    for (const path of ["/drafts", "/training#drafts"]) {
      const a = await google("qc");
      const source = await enrolledDraft(a, text);
      // The device state moves to a browser that keeps pages for Back.
      await source.close();
      const context = await cached.newContext();
      watchThrottling(context);
      await live.setLocale(context, app, "en");
      await context.addCookies(a.cookies());
      const write = await context.newPage();
      await write.goto(app + "/compose");
      await write.getByRole("textbox", { name: "Caption" }).fill(text);
      await write.getByText("Draft saved on this device").waitFor();
      await write.close();
      await loginWithSyntheticProvider(context, [b]);
      const tab = await context.newPage();
      // Registered before the app's own listeners.
      await tab.addInitScript((caption) => {
        addEventListener("pageshow", ({ persisted }) => {
          const has = () => document.body.textContent.includes(caption);
          const shown = { persisted, atShow: has() };
          requestAnimationFrame(() => (shown.frame = has()));
          globalThis.shown = shown;
        });
      }, text);
      await tab.goto(app + path);
      await tab.getByText(text).waitFor();
      await tab.goto(app + "/login");
      const login = await context.newPage();
      await login.goto(app + "/login");
      await googleSignIn(login);
      await tab.goBack({ waitUntil: "commit" });
      await tab.getByText("No drafts yet").waitFor();
      const shown = await tab.evaluate(() => ({
        ...globalThis.shown,
        notRestored: performance
          .getEntriesByType("navigation")[0]
          .notRestoredReasons?.reasons.map(({ reason }) => reason),
      }));
      seen["back " + path] = shown;
      assert.equal(shown.atShow, false);
      assert.equal(shown.frame, false);
      await context.close();
    }
  } finally {
    await cached.close();
  }

  // Control for browsers that do keep such a page: the same events, sent by
  // the test. The content and the claim are gone before the page is stored.
  for (const path of ["/drafts", "/training#drafts"]) {
    const a = await google("qd");
    const context = await enrolledDraft(a, text);
    const page = await context.newPage();
    await page.goto(app + path);
    await page.getByText(text).waitFor();
    const claims = () =>
      page.evaluate(async () => {
        const { held } = await navigator.locks.query();
        return held.filter(({ name }) =>
          name.startsWith("cubecore-open-view-v1:"),
        ).length;
      });
    assert.equal(await claims(), 1);
    const stored = await page.evaluate((caption) => {
      dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      return document.body.textContent.includes(caption);
    }, text);
    // R7 gives the claim up after the next frame. Until then it also keeps the
    // browser from storing the page.
    await settle(async () => assert.equal(await claims(), 0));
    const claimsStored = await claims();
    await page.evaluate(() =>
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
    );
    await page.getByText(text).waitFor();
    seen["stored " + path] = { content: stored, claims: claimsStored };
    assert.deepEqual(seen["stored " + path], { content: false, claims: 0 });
    assert.ok(await visible(page, sentinel));
    await context.close();
  }
});

// The accepted rule closes A before the request that can issue a session, after
// the person has typed the code. A's tab checks again while B types.
await scenario("account-switch-at-code", async (seen) => {
  const b = await seed.actor("cb", nextSource());
  const a = await seed.actor("ca", nextSource());
  const text = "Code draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  await loginWithSyntheticProvider(context, [b]);
  const login = await context.newPage();
  await login.goto(app + "/login");
  await submitPassword(login, b);
  const page = await context.newPage();
  const insertions = await watchText(page, text);
  const held = await holdViewer(page, 1);
  await page.goto(app + "/drafts");
  await held.reached;
  await login.getByRole("button", { name: "Sign in", exact: true }).click();
  await held.finish("answer");
  await login.locator('input[name="code"]').waitFor();
  await settle(async () => assert.equal(held.seen.viewerReads, 2));
  await page.waitForTimeout(2000);
  seen.whileTyping = {
    session: await sessionOwner(login, a, b),
    deviceOwner: await deviceOwner(login, a, b),
  };
  assert.equal(seen.whileTyping.session, "a");
  // A's own page again, so there is something to close at the code.
  await recheck(page);
  await page.getByText(text).waitFor();
  assert.ok((await insertions()) > 0);
  const issued = await guardIssue(context, "/auth/login/verify", page, text, a);
  const before = await insertions();
  const left = login.waitForURL((url) => url.pathname !== "/login");
  await enterCode(login, b);
  await left;
  seen.atCode = issued;
  assert.deepEqual(issued, { deviceOwner: "none", tabClosedFirst: true });
  assert.equal(await sessionOwner(login, a, b), "b");
  await login.close();
  await page.waitForTimeout(1000);
  seen.insertionsAfterCode = (await insertions()) - before;
  assert.equal(seen.insertionsAfterCode, 0);
  seen.afterSwitch = await assertTakenOver(context, text, { page, insertions });
});

// AUTH-07: the Timer hides its records at once, and says it is locked only
// when the closed gate is stored. A failed write is reported as such.
await scenario("sign-out-confirmation", async (seen) => {
  const a = await seed.actor("oa", nextSource());
  const text = "Signed out draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  const timer = await context.newPage();
  await timer.goto(app + "/training");
  const pad = timer.locator("[data-timer-pad]");
  await pad.waitFor();
  const signOut = timer.getByRole("button", { name: "Sign out" });

  // The device cannot store the closed gate.
  await timer.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    globalThis.restore = () => (IDBObjectStore.prototype.put = put);
    IDBObjectStore.prototype.put = function (value, ...rest) {
      if (value?.logoutPending) throw new Error("synthetic storage failure");
      return put.call(this, value, ...rest);
    };
  });
  await signOut.click();
  await timer.getByText("Could not sign out on this device").waitFor();
  assert.equal(await pad.count(), 0);
  assert.equal(await timer.getByText(/locked/u).count(), 0);
  seen.failedWrite = { deviceOwner: await deviceOwner(timer, a) };
  assert.equal(seen.failedWrite.deviceOwner, "a");
  await timer.evaluate(() => globalThis.restore());

  // Another tab holds the session lock while the person tries again.
  const peer = await context.newPage();
  const held = await holdViewer(peer, 1);
  await peer.goto(app + "/drafts");
  await held.reached;
  await timer.evaluate(() => {
    globalThis.claims = [];
    const stored = () =>
      new Promise((resolve) => {
        const opening = indexedDB.open("cubecore-training-v1");
        opening.onsuccess = () => {
          const read = opening.result
            .transaction("gate")
            .objectStore("gate")
            .get("current");
          read.onsuccess = () => {
            opening.result.close();
            resolve(read.result.member === null);
          };
        };
      });
    new MutationObserver(() => {
      if (/locked/u.test(document.body.textContent))
        globalThis.claims.push(stored());
    }).observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await context.route("**/auth/logout", (route) =>
    route.abort("internetdisconnected"),
  );
  await timer.getByRole("button", { name: "Try again" }).click();
  await timer.waitForTimeout(1000);
  assert.equal(await pad.count(), 0);
  seen.whileWaiting = {
    deviceOwner: await deviceOwner(timer, a),
    saysLocked: (await timer.getByText(/locked/u).count()) > 0,
  };
  // Never the message without the stored gate.
  assert.ok(
    !seen.whileWaiting.saysLocked || seen.whileWaiting.deviceOwner === "none",
  );
  await held.finish("answer");
  await timer.getByText("Training is locked on this device").waitFor();
  const claims = await timer.evaluate(() => Promise.all(globalThis.claims));
  seen.lockedOnlyWhenStored = claims.length > 0 && claims.every(Boolean);
  assert.ok(seen.lockedOnlyWhenStored);
  assert.equal(await deviceOwner(timer, a), "none");
  await settle(async () => assert.equal(await peer.getByText(text).count(), 0));
});

// The server ends A's session between the two reads of one check: the first
// still names A, the second is refused. That refusal is an answer, not a lost
// connection, so the open list closes and stays closed without a connection.
// Tabs already open for A close on that notice, without a check of their own.
await scenario("session-ended-between-reads", async (seen) => {
  for (const refusalKind of ["expired", "invalid"]) {
    const a = {
      ...(await seed.actor("za", nextSource(), "google")),
      provider: "google",
    };
    const text = "Refused draft " + randomUUID().slice(0, 4);
    const context = await enrolledDraft(a, text);
    await loginWithSyntheticProvider(context, [a]);
    const tab = await observedTab(context, text);
    const peers = {};
    for (const [name, path] of [
      ["social", "/drafts"],
      ["timer", "/training#drafts"],
    ]) {
      const page = await context.newPage();
      const insertions = await watchText(page, text);
      await page.goto(app + path);
      await page.getByText(text).waitFor();
      await page.evaluate((caption) => {
        new MutationObserver(() => {
          if (!document.body.textContent.includes(caption))
            globalThis.left ??= Date.now();
        }).observe(document.body, { childList: true, subtree: true });
      }, text);
      // From here on a peer that asks the server would be told by it instead.
      let reads = 0;
      page.on("request", (request) => {
        if (request.url().endsWith("/graphql")) reads++;
      });
      peers[name] = { page, insertions, reads: () => reads };
    }
    const other = await context.newPage();
    await other.goto(app + "/login");
    let reads = 0;
    let refusedAt;
    await tab.page.route("**/graphql", async (route) => {
      if (
        route.request().postDataJSON()?.query?.startsWith("query Me ") &&
        ++reads === 2
      ) {
        refusedAt = Date.now();
        if (refusalKind === "invalid")
          return route.fulfill({ json: { data: { me: null } } });
        await live.post(other, "/auth/logout", {});
      }
      await route.continue();
    });
    await recheck(tab.page);
    await settle(
      async () => assert.equal(await tab.page.getByText(text).count(), 0),
      { timeout: 3000 },
    );
    const record = { peers: {} };
    for (const [name, peer] of Object.entries(peers)) {
      await settle(async () =>
        assert.equal(await peer.page.getByText(text).count(), 0),
      );
      const left = await peer.page.evaluate(() => globalThis.left);
      record.peers[name] = {
        closedAfterMs: left - refusedAt,
        ownReads: peer.reads(),
      };
      assert.equal(peer.reads(), 0);
      // Told at once. Their own check would take up to a second.
      assert.ok(left - refusedAt < 500);
    }
    await tab.page.waitForTimeout(1500);
    record.shownAfterRefusal = await tab.page.getByText(text).count();
    record.deviceOwner = await deviceOwner(other, a);
    const opened = [tab, ...Object.values(peers)];
    const before = await Promise.all(opened.map((item) => item.insertions()));
    await context.setOffline(true);
    await recheck(tab.page);
    const cold = await context.newPage();
    const insertions = await watchText(cold, text);
    await cold.goto(app + "/training#drafts");
    await cold.waitForTimeout(2000);
    const after = await Promise.all(opened.map((item) => item.insertions()));
    record.afterLoss = after.map((count, index) => count - before[index]);
    record.afterColdStart = await insertions();
    seen[refusalKind] = record;
    await cold.close();
    for (const { page } of opened) await page.close();
    await context.setOffline(false);
    await other.close();
    assert.equal(record.shownAfterRefusal, 0);
    assert.equal(record.deviceOwner, "none");
    assert.deepEqual(record.afterLoss, [0, 0, 0]);
    assert.equal(record.afterColdStart, 0);

    // The refusal keeps the draft for A, who signs in again.
    const again = await context.newPage();
    await again.goto(app + "/login");
    await googleSignIn(again);
    await again.goto(app + "/drafts");
    await again.getByText(text).waitFor();
    record.returnOfA = "draft kept";
    await context.close();
  }
});

// The way back: the same tab's history, B's own private draft, and A's
// return with the draft and the unsynced solve intact.
await scenario("account-switch-return", async (seen) => {
  const google = async (label) => ({
    ...(await seed.actor(label, nextSource(), "google")),
    provider: "google",
  });
  const a = await google("ya");
  const b = await google("yb");
  const text = "Returning draft " + randomUUID().slice(0, 4);
  const textB = "Private to B " + randomUUID().slice(0, 4);
  const members = [b];
  const context = await enrolledDraft(a, text);
  await loginWithSyntheticProvider(context, members);
  const operations = [];
  context.on("request", (request) => {
    if (request.url().endsWith("/graphql"))
      operations.push(request.postDataJSON()?.operationName);
  });

  const page = await context.newPage();
  const forA = await watchText(page, text);
  await page.goto(app + "/training");
  await live.solve(page);
  assert.equal(await attempts(page), 1);
  await page.goto(app + "/drafts");
  await page.getByText(text).waitFor();
  assert.ok((await forA()) > 0);
  await page.goto(app + "/login");
  await googleSignIn(page);
  // Back over the sign-in page, to the address where A's list was open.
  // The router replaces its own history entry while a page starts. Playwright
  // would take that for the end of a Back sent at the same moment.
  await page.locator("[data-timer-pad]").waitFor();
  await page.goBack();
  await page.waitForURL(app + "/login");
  await page.getByLabel("Email").waitFor();
  await page.goBack();
  await page.waitForURL(app + "/drafts");
  await page.getByText("No drafts yet").waitFor();
  await page.waitForTimeout(1000);
  seen.historyBack = await forA();
  assert.equal(seen.historyBack, 0);
  await page.close();

  const own = await context.newPage();
  await own.goto(app + "/compose");
  await own.getByRole("textbox", { name: "Caption" }).fill(textB);
  await own.getByText("Draft saved on this device").waitFor();
  await own.close();
  const tabB = await observedTab(context, textB);
  const issued = await guardIssue(
    context,
    "/auth/login/exchange",
    tabB.page,
    textB,
    b,
  );
  members.push(a);
  const login = await context.newPage();
  await login.goto(app + "/login");
  await googleSignIn(login);
  await login.close();
  assert.deepEqual(issued, { deviceOwner: "none", tabClosedFirst: true });
  const before = await tabB.insertions();
  await recheck(tabB.page);
  await tabB.page.getByText(text).waitFor();
  await tabB.page.waitForTimeout(1000);
  seen.insertionsOfBForA = (await tabB.insertions()) - before;
  assert.equal(seen.insertionsOfBForA, 0);
  await tabB.page.close();

  const timer = await context.newPage();
  await enableOffline(timer);
  seen.unsyncedSolves = await attempts(timer);
  assert.equal(seen.unsyncedSolves, 1);
  await timer.goto(app + "/drafts");
  await timer.getByText(text).waitFor();
  await context.setOffline(true);
  await timer.getByText("Could not verify access").waitFor();
  assert.equal(await timer.getByText(text).count(), 0);
  await timer.getByRole("link", { name: "Open Timer" }).focus();
  await timer.keyboard.press("Enter");
  await timer.waitForURL(app + "/training");
  await timer.locator("[data-timer-pad]").waitFor();
  await timer.close();
  const cold = await context.newPage();
  const coldB = await watchText(cold, textB);
  const coldA = await watchText(cold, text, "ownInsertions");
  await cold.goto(app + "/training#drafts");
  await cold.getByText("Drafts are hidden for now").waitFor();
  await cold.waitForTimeout(500);
  assert.equal(await coldA(), 0);
  await context.setOffline(false);
  await cold.getByText(text).waitFor();
  assert.equal(await coldB(), 0);
  seen.coldStartOfA = "hidden offline, open once confirmed, B's draft absent";
  seen.publicationCalls = operations.filter((name) =>
    publication.test(name ?? ""),
  ).length;
  assert.equal(seen.publicationCalls, 0);
});

// S5a: the server refuses the last step after this device closed A's offline
// access. The page says why and what to do. Training stays locked offline until
// A is confirmed online and enables it again, with everything A had.
await scenario("account-switch-refused-after-retirement", async (seen) => {
  const b = await seed.actor("rb", nextSource());
  for (const kind of ["wrongCode", "takenHandle"]) {
    const a = await seed.actor("ra", nextSource());
    const text = "Refused step " + randomUUID().slice(0, 4);
    const context = await enrolledDraft(a, text);
    const fresh = { handle: "int_rf_" + randomUUID().slice(0, 8) };
    fresh.email = fresh.handle + "@example.test";
    await loginWithSyntheticProvider(context, [a, b, fresh]);
    const solving = await context.newPage();
    await solving.goto(app + "/training");
    await live.solve(solving);
    assert.equal(await attempts(solving), 1);
    await solving.close();
    const login = await context.newPage();
    await login.goto(app + "/login");
    if (kind === "wrongCode") {
      await submitPassword(login, b);
      await login.getByRole("button", { name: "Sign in", exact: true }).click();
      await login.locator('input[name="code"]').fill("000000");
      await login
        .getByRole("button", { name: "Continue", exact: true })
        .click();
      await login.getByText(/doesn’t match/u).waitFor();
    } else {
      await login.getByRole("button", { name: "Create account" }).click();
      await submitPassword(login, fresh);
      await login.locator('button[type="submit"]').click();
      await enterCode(login, fresh);
      await login.locator('input[name="displayName"]').fill("Synthetic new");
      await login.locator('input[name="handle"]').fill(b.handle);
      await login.locator('input[name="age"]').check();
      await login.locator('button[type="submit"]').click();
      await login.getByRole("alert").getByText(/taken/iu).waitFor();
    }
    await login.getByText(retired).waitFor();
    await shot(login, "refused-" + kind);
    const record = {
      session: await sessionOwner(login, a, b),
      deviceOwner: await deviceOwner(login, a, b),
    };
    seen[kind] = record;
    assert.deepEqual(record, { session: "a", deviceOwner: "none" });
    const cold = async (expected) => {
      await context.setOffline(true);
      const page = await context.newPage();
      await page.goto(app + "/training");
      await expected(page);
      await page.close();
      await context.setOffline(false);
    };
    const locked = (page) => page.getByText("Training locked").waitFor();
    await cold(locked);
    // Confirmed online A trains again. Offline still needs a new permission.
    const timer = await context.newPage();
    await timer.goto(app + "/training");
    await timer.locator("[data-timer-pad]").waitFor();
    record.solvesOnline = await attempts(timer);
    assert.equal(record.solvesOnline, 1);
    await timer.close();
    await cold(locked);
    const again = await context.newPage();
    await enableOffline(again);
    await again.goto(app + "/drafts");
    await again.getByText(text).waitFor();
    await again.close();
    await cold(async (page) => {
      await page.locator("[data-timer-pad]").waitFor();
      record.solvesOffline = await attempts(page);
      assert.equal(record.solvesOffline, 1);
    });
    await context.close();
  }
});

/**
 * The state that no client entry produced: B's cookies placed beside A's
 * device permission, nobody named for the page, and every answer lost.
 */
async function unresolvedOwner(seen, path) {
  const a = await seed.actor("ua", nextSource());
  const b = await seed.actor("ub", nextSource());
  const text = "Unresolved draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  await replaceSession(context, b);
  await context.clearCookies({ name: "__Host-cubecore_access" });
  const page = await context.newPage();
  const insertions = await watchText(page, text);
  const held = await holdViewer(page, 0);
  const reached = Promise.withResolvers();
  const lost = Promise.withResolvers();
  await page.route("**/auth/refresh", async (route) => {
    reached.resolve();
    await lost.promise;
    await route.abort("internetdisconnected");
  });
  await page.goto(app + path);
  await reached.promise;
  seen.deviceOwner = await deviceOwner(page, a, b);
  await held.connection(false);
  await page.waitForTimeout(1000);
  seen.unnamedWhilePending = await insertions();
  lost.resolve();
  await page.waitForTimeout(1500);
  // A second look, as returning to the tab does.
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await page.waitForTimeout(500);
  seen.unnamedAfterLoss = await insertions();
  assert.equal(seen.deviceOwner, "a");
  assert.equal(seen.unnamedWhilePending, 0);
  assert.equal(
    seen.unnamedAfterLoss,
    0,
    "A's caption entered a page whose session is B's",
  );
  return { page, held, insertions };
}

await scenario("drafts-unresolved-owner", async (seen) => {
  const { page, held, insertions } = await unresolvedOwner(seen, "/drafts");
  await page.getByText("Could not verify access").waitFor();
  await page.getByRole("link", { name: "Open Timer" }).waitFor();
  // B's own list opens by itself on reconnecting.
  await page.unroute("**/auth/refresh");
  await held.connection(true);
  await page.getByText("No drafts yet").waitFor();
  await page.waitForTimeout(500);
  seen.total = await insertions();
  assert.equal(seen.total, 0);
});

// The same control on the Timer, unmet until R7. Training that this device was
// authorized for stays open, and the drafts beside it are not shown.
await scenario("timer-unresolved-owner", async (seen) => {
  const { page, held, insertions } = await unresolvedOwner(
    seen,
    "/training#drafts",
  );
  await page.getByText("Drafts are hidden for now").waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.locator("[data-timer-pad]").waitFor();
  seen.training = "open for the enrolled member";
  // Reconnecting names B. The Timer closes A before it opens B.
  await page.unroute("**/auth/refresh");
  await held.connection(true);
  await settle(async () => {
    await recheck(page);
    assert.equal(await deviceOwner(page, null, null), "other");
  });
  await page.goto(app + "/training#drafts");
  await page.getByText("No drafts yet").waitFor();
  seen.total = await insertions();
  assert.equal(seen.total, 0);
});

// S2, S3: what the browser presents first when a background tab with A's
// content returns after B signed in. The page paints itself magenta while A's
// content is in its document, and another process reads the window. "busy" keeps
// the returning page from drawing for 600 ms, which shows for that long
// whatever the browser itself had kept for the tab.
const paint = (selector) => `{
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(${JSON.stringify(
    "html:has(" +
      selector +
      ')::after{content:"";position:fixed;inset:0;z-index:2147483647;background:#ff00ff}',
  )});
  document.adoptedStyleSheets = [sheet];
}`;
const busyReturn = `document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const end = Date.now() + 600;
  while (Date.now() < end);
});`;
const magenta = "ff00ff";

const sample = async (chrome, action) => {
  const { colours, samples, longestGapMs } = await chrome.presented(action);
  return { colours, samples, longestGapMs };
};
const shows = ({ colours }) => colours.some(({ colour }) => colour === magenta);

/**
 * One solve, with inspection, through real key events. Another window that
 * opens meanwhile takes the focus, and the Timer then drops the solve. So it is
 * repeated from a new page until one is saved.
 */
const solveIn = async (tab, attempt = 1) => {
  const pad = "document.querySelector('[data-timer-pad]')";
  const phase = () => tab.evaluate(pad + ".dataset.phase");
  const space = (type) =>
    tab.call("Input.dispatchKeyEvent", {
      type,
      key: " ",
      code: "Space",
      windowsVirtualKeyCode: 32,
      ...(type === "keyDown" ? { text: " " } : {}),
    });
  await tab.until("!!" + pad);
  // Only until the solve is saved. It must not change what the tab reports later.
  const keepFocus = (enabled) =>
    tab.call("Emulation.setFocusEmulationEnabled", { enabled });
  await keepFocus(true);
  await tab.evaluate(pad + ".focus()");
  try {
    await settle(
      async () => {
        await space("keyDown");
        await live.sleep(350);
        await space("keyUp");
        await live.sleep(100);
        assert.equal(await phase(), "running");
      },
      { timeout: 5000 },
    );
    await live.sleep(500);
    await space("keyDown");
    await space("keyUp");
    await tab.until("!!document.querySelector('.training-history > li')", 5000);
    await keepFocus(false);
  } catch (error) {
    await keepFocus(false);
    if (attempt === 4) throw error;
    await tab.call("Page.reload");
    await live.sleep(1000);
    await solveIn(tab, attempt + 1);
  }
};

const hasText = (text) =>
  `document.body.innerText.includes(${JSON.stringify(text)})`;

async function sessionInPlainChrome(chrome, member) {
  await chrome.send("Storage.setCookies", {
    cookies: [
      { name: "cc-locale", value: "en", url: app },
      ...member
        .cookies()
        .map(({ name, value, httpOnly, secure, sameSite }) => ({
          name,
          value,
          httpOnly,
          secure,
          sameSite,
          url: app,
          path: "/",
        })),
    ],
  });
}

/** One of `member`'s views, with a private draft stored, in a painted tab. */
async function openInPlainChrome(
  chrome,
  member,
  { path, selector, init = [], prepare },
) {
  await sessionInPlainChrome(chrome, member);
  const peer = await chrome.tab({ init: [paint(selector), ...init] });
  await peer.goto(app + "/compose");
  await peer.until("!!document.querySelector('textarea')");
  await peer.evaluate("document.querySelector('textarea').focus()");
  await peer.call("Input.insertText", { text: "Presented draft" });
  await peer.until(hasText("Draft saved on this device"));
  await peer.goto(app + path);
  const open = `!!document.querySelector(${JSON.stringify(selector)})`;
  await prepare?.(peer);
  await peer.until(open);
  return { peer, open };
}
await scenario("account-switch-first-presentation", async (seen) => {
  const google = async (label) => ({
    ...(await seed.actor(label, nextSource(), "google")),
    provider: "google",
  });
  const b = await google("fb");
  const script = await loginScript();
  /** A's view in a hidden tab, with B's sign-in ready in the one in front. */
  const prepare = async (path, selector, init) => {
    const chrome = await plainChrome(out);
    try {
      return await prepareIn(chrome, path, selector, init);
    } catch (error) {
      await chrome.close();
      throw error;
    }
  };
  const prepareIn = async (chrome, path, selector, init) => {
    const { peer, open } = await openInPlainChrome(chrome, await google("fa"), {
      path,
      selector,
      init,
      prepare: path === "/training" ? solveIn : undefined,
    });
    const proof = await mintProof(b, "google");
    const login = await chrome.tab({
      init: [
        "window.syntheticProof = async () => " + JSON.stringify(proof) + ";",
        `{ const send = window.fetch; window.fetch = (...request) => {
            if (String(request[0]).endsWith("/auth/login/exchange"))
              sessionStorage.setItem("sent", Date.now());
            return send(...request); }; }`,
      ],
      route: ({ origin, pathname }) =>
        origin !== app
          ? null
          : pathname === "/login"
            ? { type: "text/html", body: loginDocument }
            : pathname === "/synthetic-login.js"
              ? { type: "text/javascript", body: script }
              : null,
    });
    await login.goto(app + "/login");
    const button = `[...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "Google")`;
    await login.until("!!" + button);
    const hidden = async () =>
      assert.equal(
        await peer.evaluate("document.visibilityState"),
        "hidden",
        "The tab must be really in the background",
      );
    await login.front();
    await hidden();
    return {
      chrome,
      peer,
      login,
      open,
      hidden,
      /** The first frame of the peer is told apart from the page in front. */
      mark: async () => {
        await login.evaluate(
          "document.adoptedStyleSheets = []; " +
            paint("body").replaceAll(magenta, "0000ff"),
        );
        await live.sleep(200);
      },
      press: () => login.evaluate(button + ".click()"),
      signedIn: () => login.until("location.pathname !== '/login'"),
    };
  };

  // What the method can see: a view that is open and allowed again, and,
  // without the product's cover, the frame that Chrome keeps after the same
  // content left the document of a hidden tab.
  {
    const { chrome, peer, login, hidden } = await prepare(
      "/drafts",
      ".si-drafts li",
      [busyReturn],
    );
    try {
      const openView = await sample(chrome, () => peer.front());
      await peer.evaluate(
        "document.querySelector('.presentation-cover')?.remove()",
      );
      await live.sleep(200);
      await login.front();
      await hidden();
      await peer.evaluate("document.querySelector('.si-drafts').remove()");
      const removedOnly = await sample(chrome, () => peer.front());
      seen.controls = { openView, removedOnly };
      assert.ok(shows(openView), "An open view must be seen");
      assert.ok(shows(removedOnly), "A kept frame must be seen");
    } finally {
      await chrome.close();
    }
  }

  for (const [name, path, selector] of [
    ["drafts", "/drafts", ".si-drafts li"],
    ["timer", "/training", ".training-history > li"],
  ])
    for (const [state, init] of [
      ["responsive", []],
      ["busy", [busyReturn]],
    ]) {
      const { chrome, peer, login, open, hidden, press, signedIn, mark } =
        await prepare(path, selector, init);
      try {
        const started = Date.now();
        await press();
        await signedIn();
        const sent = Number(
          await login.evaluate("sessionStorage.getItem('sent')"),
        );
        // The hidden tab confirmed without being shown.
        await hidden();
        await mark();
        const first = await sample(chrome, () => peer.front());
        seen[name + " " + state] = { sentAfterMs: sent - started, ...first };
        assert.ok(sent - started < 2500);
        assert.equal(shows(first), false, "A's frame was presented");
        assert.ok(first.colours.length > 1, "The tab must have been shown");
        if (name === "drafts") {
          await peer.until(hasText("No drafts yet"));
          assert.equal(await peer.evaluate(open), false);
        }
      } finally {
        await chrome.close();
      }
    }

  // A hidden tab that cannot run confirms nothing, and B is refused. Then it
  // runs, and the retry succeeds before the tab is shown.
  {
    const { chrome, peer, login, hidden, press, signedIn, mark } =
      await prepare("/drafts", ".si-drafts li", [busyReturn]);
    try {
      await peer.call("Debugger.enable");
      await peer.call("Debugger.pause");
      void peer.evaluate("1").catch(() => {});
      await press();
      await login.until(hasText("Another CubeCore tab is still open"), 6000);
      const sent = await login.evaluate("sessionStorage.getItem('sent')");
      assert.equal(sent, null);
      await peer.call("Debugger.disable");
      await hidden();
      await press();
      await signedIn();
      await mark();
      const first = await sample(chrome, () => peer.front());
      seen["drafts paused"] = { refused: true, ...first };
      assert.equal(shows(first), false, "A's frame was presented");
    } finally {
      await chrome.close();
    }
  }

  // Back to A's page after B signed in elsewhere, with Chrome's page cache.
  for (const path of ["/drafts", "/training"]) {
    const selector =
      path === "/drafts" ? ".si-drafts li" : ".training-history > li";
    const { chrome, peer, login, press, signedIn } = await prepare(
      path,
      selector,
      [
        `addEventListener("pageshow", ({ persisted }) => (globalThis.restored = persisted));`,
      ],
    );
    try {
      await peer.goto(app + "/login");
      await peer.until("location.pathname === '/login'");
      await login.front();
      await press();
      await signedIn();
      await peer.front();
      await live.sleep(500);
      const first = await sample(chrome, () => peer.evaluate("history.back()"));
      await peer.until(`location.pathname === ${JSON.stringify(path)}`);
      seen["back " + path] = {
        fromPageCache: await peer.evaluate("globalThis.restored"),
        ...first,
      };
      assert.equal(shows(first), false, "A's frame was presented");
    } finally {
      await chrome.close();
    }
  }
});

// S9: a real older build stays open while this one is deployed on the same
// origin. "locks" is the last build before this one: its views hold locks, its
// documents do not take part. "none" has no locks at all. Neither can be told
// apart from a page that still shows A, so the sign-in is refused until the old
// document is gone, even when the old page has closed its content by itself.
for (const old of ["none", "locks"])
  await scenario("mixed-versions-" + old, async (seen) => {
    // eslint-disable-next-line turbo/no-undeclared-env-vars
    const deployment = process.env.CUBECORE_TEST_DEPLOY;
    assert.ok(deployment, "Needs CUBECORE_TEST_DEPLOY (deploy-proxy.mjs)");
    const deploy = async (name) => {
      const reply = await fetch(new URL(name, deployment).href, {
        method: "POST",
      });
      assert.equal(reply.status, 204);
    };
    const google = async (label) => ({
      ...(await seed.actor(label, nextSource(), "google")),
      provider: "google",
    });
    const b = await google("mb");
    const text = "Older draft " + randomUUID().slice(0, 4);
    for (const state of ["running", "stopped", "history"]) {
      await deploy(old);
      const a = await google("ma");
      const context = await enrolledDraft(a, text);
      const tab = await observedTab(context, text);
      const locks = await tab.page.evaluate(async () =>
        (await navigator.locks.query()).held.map(
          ({ name }) => name.split(":")[0],
        ),
      );
      assert.equal(locks.includes("cubecore-document-v1"), false);
      assert.equal(locks.includes("cubecore-open-view-v1"), old === "locks");
      await deploy("new");
      await loginWithSyntheticProvider(context, [b]);
      let issuing = 0;
      context.on("request", (request) => {
        if (request.url().endsWith("/auth/login/exchange")) issuing++;
      });
      const login = await context.newPage();
      await login.goto(app + "/login");
      const press = () =>
        login.getByRole("button", { name: "Google", exact: true }).click();
      const record = (seen[state] = {});

      if (state === "history") {
        // The old page is only an entry in the tab's history. Going back
        // loads the new version, which shows A's session or B's, never both.
        await tab.page.goto(app + "/login");
        const before = await googleSignIn(login).then(() =>
          sessionOwner(login, a, b),
        );
        assert.equal(before, "b");
        await tab.page.goBack({ waitUntil: "commit" });
        await tab.page.getByText("No drafts yet").waitFor();
        record.insertionsAfterBack = await tab.insertions();
        assert.equal(record.insertionsAfterBack, 0);
        await context.close();
        continue;
      }

      const stopped =
        state === "stopped"
          ? await pauseTab(tab.page, { text }, { idle: true })
          : null;
      const started = Date.now();
      await press();
      await login.getByText(refusal).waitFor({ timeout: 10_000 });
      record.refusedAfterMs = Date.now() - started;
      await login.getByText(retired).waitFor();
      await stopped?.resume();
      // The old page saw the gate close. It is still not proof.
      await settle(async () =>
        assert.equal(await tab.page.getByText(text).count(), 0),
      );
      record.oldPageClosedItself = true;
      await press();
      await login.waitForTimeout(3000);
      await login.getByText(refusal).waitFor();
      record.issuingRequests = issuing;
      record.session = await sessionOwner(login, a, b);
      record.deviceOwner = await deviceOwner(login, a, b);
      assert.deepEqual(
        [issuing, record.session, record.deviceOwner],
        [0, "a", "none"],
      );
      // Reloaded, the tab runs the new version, and the switch succeeds.
      await tab.page.goto(app + "/login");
      await googleSignIn(login);
      assert.equal(await sessionOwner(login, a, b), "b");
      record.afterReload = "b";
      // An older offline copy of the Timer opens nothing of A either.
      await login.goto(app + "/training");
      await login.locator("[data-timer-pad]").waitFor();
      record.solvesOfB = await attempts(login);
      assert.equal(record.solvesOfB, 0);
      const cold = await context.newPage();
      const insertions = await watchText(cold, text);
      await context.setOffline(true);
      await cold.goto(app + "/training#drafts");
      await cold.getByText("Training locked").waitFor();
      record.coldOffline = await insertions();
      assert.equal(record.coldOffline, 0);
      await context.close();
    }
  });

const deployOf = async (name) => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  const deployment = process.env.CUBECORE_TEST_DEPLOY;
  assert.ok(deployment, "Needs CUBECORE_TEST_DEPLOY (deploy-proxy.mjs)");
  const reply = await fetch(new URL(name, deployment).href, { method: "POST" });
  assert.equal(reply.status, 204);
};

/** The private views that a background tab can keep a frame of. */
const privateViews = {
  drafts: { path: "/drafts", selector: ".si-drafts li" },
  timerHistory: {
    path: "/training",
    selector: ".training-history > li",
    prepare: solveIn,
  },
  timerDrafts: { path: "/training#drafts", selector: ".si-drafts li" },
  attachment: {
    path: "/compose",
    selector: 'video[src^="blob:"]',
    prepare: async (tab) => {
      await tab.until(`!!document.querySelector('input[type="file"]')`);
      await tab.files('input[type="file"]', [clip]);
    },
  },
};
const button = (name) =>
  `[...document.querySelectorAll("button")].find((item) => item.textContent.trim() === ${JSON.stringify(name)})`;
const openClaims = `navigator.locks.query().then(({ held }) =>
  held.filter(({ name }) => name.startsWith("cubecore-open-view-v1:")).length)`;
/** The page in front, told apart from what the returning tab shows first. */
const markBlue = async (tab) => {
  await tab.evaluate(
    "document.adoptedStyleSheets = []; " +
      paint("body").replaceAll(magenta, "0000ff"),
  );
  await live.sleep(200);
};
const isHidden = async (tab) =>
  assert.equal(
    await tab.evaluate("document.visibilityState"),
    "hidden",
    "The tab must be really in the background",
  );
const gateIn = (tab) =>
  tab.evaluate(`new Promise((resolve) => {
    const opening = indexedDB.open("cubecore-training-v1");
    opening.onsuccess = () => {
      const read = opening.result.transaction("gate").objectStore("gate").get("current");
      read.onsuccess = () => { opening.result.close();
        resolve({ member: read.result?.member ?? null, pending: !!read.result?.logoutPending }); };
    };
  })`);
/** Stop a tab that stays in the background. */
const stopTab = async (tab) => {
  await tab.call("Debugger.enable");
  await tab.call("Debugger.pause");
  void tab.evaluate("1").catch(() => {});
};

/** A private view of A in the background, and A's Timer in front. */
async function signingOut(view, run, init = [busyReturn]) {
  const a = await seed.actor("oa", nextSource());
  const chrome = await plainChrome(out);
  try {
    const { peer, open } = await openInPlainChrome(chrome, a, {
      ...view,
      init,
    });
    const neutral = await chrome.tab();
    await neutral.goto(app + "/login");
    const timer = await chrome.tab();
    await timer.goto(app + "/training");
    await timer.until("!!document.querySelector('[data-timer-pad]')");
    await isHidden(peer);
    assert.equal(await peer.evaluate(open), true);
    await run({
      chrome,
      peer,
      neutral,
      timer,
      a,
      press: () => timer.evaluate(button("Sign out") + ".click()"),
      // The page after a sign-out, reached only when every tab has confirmed.
      complete: () => timer.until("location.pathname === '/login'"),
    });
  } finally {
    await chrome.close();
  }
}

// AUTH-07: signing out alone, with no sign-in after it. The tab in front says
// it is complete only once no other tab can present A's content.
for (const [name, view] of Object.entries(privateViews))
  await scenario("sign-out-presentation-" + name, async (seen) => {
    await signingOut(view, async ({ chrome, peer, timer, press, complete }) => {
      const started = Date.now();
      await press();
      await complete();
      seen.completeAfterMs = Date.now() - started;
      assert.deepEqual(await gateIn(timer), { member: null, pending: false });
      await isHidden(peer);
      await markBlue(timer);
      const first = await sample(chrome, () => peer.front());
      Object.assign(seen, first);
      assert.equal(shows(first), false, "A's frame was presented");
      assert.ok(first.colours.length > 1, "The tab must have been shown");
      seen.returnedTo = await peer.evaluate("location.pathname");
    });
  });

// The person closes the tab as soon as it says that this device is locked, or
// looks at the other tab at once.
await scenario("sign-out-presentation-interrupted", async (seen) => {
  await signingOut(
    privateViews.drafts,
    async ({ chrome, peer, neutral, timer, press }) => {
      await press();
      await timer.until(
        hasText("Training locked") + "|| location.pathname === '/login'",
      );
      await timer.close();
      await neutral.front();
      await isHidden(peer);
      await neutral.until(openClaims + ".then((count) => count === 0)");
      await markBlue(neutral);
      const first = await sample(chrome, () => peer.front());
      seen.closedInitiator = first;
      assert.equal(shows(first), false, "A's frame was presented");
      assert.ok(first.colours.length > 1, "The tab must have been shown");
      // The sign-out that the closed tab stored is finished by the others.
      await settle(async () =>
        assert.deepEqual(await gateIn(neutral), {
          member: null,
          pending: false,
        }),
      );
    },
  );
  await signingOut(
    privateViews.drafts,
    async ({ chrome, peer, timer, press }) => {
      // The peer comes to the front before it could close. The tab in front is
      // now in the background itself, and replaces its own document too.
      await markBlue(timer);
      let completeAtMs;
      const first = await sample(chrome, async () => {
        const started = Date.now();
        await press();
        const complete = timer
          .until(
            "location.pathname === '/login' || " +
              openClaims +
              ".then((count) => count === 0)",
          )
          .then(() => (completeAtMs = Date.now() - started));
        await peer.front();
        await complete;
      });
      seen.shownAtOnce = { ...first, completeAtMs };
      assert.equal(shows(first), false, "A's frame was presented");
      assert.ok(first.colours.length > 1, "The tab must have been shown");
      await settle(async () =>
        assert.deepEqual(await gateIn(peer), { member: null, pending: false }),
      );
    },
  );
});

// A tab that cannot run cannot close. This device is signed out at once and the
// server is told, and the page says which part is missing until it is done.
await scenario("sign-out-presentation-stopped", async (seen) => {
  await signingOut(
    privateViews.timerHistory,
    async ({ chrome, peer, neutral, timer, press, complete }) => {
      await stopTab(peer);
      const started = Date.now();
      await press();
      await timer.until(hasText("Training locked"));
      seen.lockedAfterMs = Date.now() - started;
      await timer.until(hasText("has not confirmed that it closed"), 6000);
      seen.saidAfterMs = Date.now() - started;
      assert.ok(seen.saidAfterMs < 4000);
      assert.equal(await timer.evaluate("location.pathname"), "/training");
      // Only the closure is missing: device and server know the sign-out.
      await settle(async () =>
        assert.deepEqual(await gateIn(neutral), {
          member: null,
          pending: false,
        }),
      );
      await live.sleep(3000);
      assert.equal(
        await timer.evaluate(hasText("has not confirmed that it closed")),
        true,
      );
      const { data } = await timer.call("Page.captureScreenshot");
      await writeFile(join(out, "sign-out-stopped.png"), data, "base64");
      await peer.call("Debugger.disable");
      await complete();
      await isHidden(peer);
      await markBlue(timer);
      const first = await sample(chrome, () => peer.front());
      Object.assign(seen, first);
      assert.equal(shows(first), false, "A's frame was presented");
    },
  );
});

// T3b, T3c: the peer comes to the front DURING the sign-out, while it cannot
// run. Nothing it does on its return can help, so every frame counts, from the
// activation on and with no tolerance until it closed.
const notShown = (seen, first) => {
  Object.assign(seen, first);
  assert.equal(shows(first), false, "A's frame was presented");
  assert.ok(first.colours.length > 1, "The tab must have been shown");
};
const busyFor = (milliseconds) =>
  `void setTimeout(() => { const end = Date.now() + ${milliseconds}; while (Date.now() < end); })`;
const unconfirmed = hasText("has not confirmed that it closed");
const acknowledged = (tab) =>
  settle(async () =>
    assert.deepEqual(await gateIn(tab), { member: null, pending: false }),
  );

for (const [name, view] of Object.entries(privateViews)) {
  // Busy since before the sign-out, and shown at the moment of it.
  await scenario("sign-out-activation-busy-" + name, async (seen) => {
    await signingOut(view, async ({ chrome, peer, timer, neutral, press }) => {
      await markBlue(timer);
      await peer.evaluate(busyFor(4000));
      await live.sleep(100);
      notShown(
        seen,
        await sample(chrome, async () => {
          await press();
          await peer.front();
        }),
      );
      await neutral.until(openClaims + ".then((count) => count === 0)");
      await acknowledged(neutral);
    });
  });

  // The process is stopped. Shown after the server's answer, while the page
  // that signed out says that this tab has not confirmed.
  await scenario("sign-out-activation-stopped-" + name, async (seen) => {
    await signingOut(
      view,
      async ({ chrome, peer, timer, neutral, press, complete }) => {
        const resume = await peer.suspend();
        await press();
        await timer.until(unconfirmed, 6000);
        await acknowledged(neutral);
        await markBlue(timer);
        notShown(seen, await sample(chrome, () => peer.front()));
        assert.equal(await timer.evaluate("location.pathname"), "/training");
        assert.ok((await neutral.evaluate(openClaims)) > 0);
        // It runs again in front, and closes without showing A either.
        const resumed = await sample(chrome, () => resume());
        seen.resumed = resumed;
        assert.equal(shows(resumed), false, "A's frame was presented");
        await neutral.until(openClaims + ".then((count) => count === 0)");
        await complete();
      },
    );
  });
}

// The debugger stops the page and Chrome still draws. Reviewed with R8.
await scenario("sign-out-activation-paused", async (seen) => {
  await signingOut(
    privateViews.timerHistory,
    async ({ chrome, peer, timer, neutral, press }) => {
      await stopTab(peer);
      await press();
      await timer.until(unconfirmed, 6000);
      await acknowledged(neutral);
      await markBlue(timer);
      notShown(seen, await sample(chrome, () => peer.front()));
      await peer.call("Debugger.disable");
      await neutral.until(openClaims + ".then((count) => count === 0)");
    },
  );
});

// The page stopped answering while it was still visible, so it never knew that
// it went to the background.
await scenario("sign-out-activation-stalled", async (seen) => {
  await signingOut(
    privateViews.timerHistory,
    async ({ chrome, peer, timer, neutral, press }) => {
      await peer.front();
      await peer.until(
        "document.visibilityState === 'visible' && !!document.querySelector('.training-history > li')",
      );
      await live.sleep(2500);
      await peer.evaluate(busyFor(9000));
      await live.sleep(100);
      await timer.front();
      await press();
      await timer.until(unconfirmed, 6000);
      await markBlue(timer);
      notShown(seen, await sample(chrome, () => peer.front()));
      await neutral.until(openClaims + ".then((count) => count === 0)");
    },
  );
});

// Without a connection the server learns of the sign-out later. The stopped tab
// still has A's live document.
await scenario("sign-out-activation-pending", async (seen) => {
  for (const name of ["drafts", "timerHistory"])
    await signingOut(
      privateViews[name],
      async ({ chrome, peer, timer, neutral, press }) => {
        await timer.evaluate(button("Enable offline training") + ".click()");
        await timer.until(hasText("Available offline"));
        const connection = (offline) =>
          Promise.all(
            [neutral, timer].map(async (tab) => {
              await tab.call("Network.enable");
              await tab.call("Network.emulateNetworkConditions", {
                offline,
                latency: 0,
                downloadThroughput: -1,
                uploadThroughput: -1,
              });
            }),
          );
        // Its last frame is one with A's content.
        await peer.front();
        await peer.until(
          `document.visibilityState === "visible" && !!document.querySelector(${JSON.stringify(privateViews[name].selector)})`,
        );
        await live.sleep(2500);
        await timer.front();
        await live.sleep(500);
        await isHidden(peer);
        const resume = await peer.suspend();
        await connection(true);
        await press();
        await timer.until(hasText("Sign-out will finish"));
        await timer.until(unconfirmed, 6000);
        const pending = { member: null, pending: true };
        assert.deepEqual(await gateIn(neutral), pending);
        await markBlue(timer);
        const record = (seen[name] = {});
        notShown(record, await sample(chrome, () => peer.front()));
        assert.deepEqual(await gateIn(neutral), pending);
        await timer.front();
        await resume();
        await neutral.until(openClaims + ".then((count) => count === 0)");
        await connection(false);
        await settle(async () => {
          await timer.evaluate("dispatchEvent(new Event('online'))");
          await acknowledged(neutral);
        });
      },
    );
});

// A dialog is above the page. The cover must be above the dialog.
await scenario("sign-out-activation-dialog", async (seen) => {
  await signingOut(
    {
      path: "/training",
      selector: "dialog[open]",
      prepare: async (tab) => {
        await tab.until("!!document.querySelector('[data-timer-pad]')");
        await tab.evaluate(
          `document.querySelector("dialog").showModal();
           const sheet = new CSSStyleSheet();
           sheet.replaceSync("dialog[open]::backdrop, dialog[open] { background: #ff00ff !important; inset: 0; margin: 0; max-width: none; max-height: none; width: 100vw; height: 100vh; }");
           document.adoptedStyleSheets.push(sheet);`,
        );
        // The sampled point belongs to the dialog, not to the page behind it.
        assert.equal(
          await tab.evaluate(
            `!!document.elementFromPoint(innerWidth / 2, innerHeight * 0.6).closest("dialog") &&
             getComputedStyle(document.querySelector("dialog")).backgroundColor`,
          ),
          "rgb(255, 0, 255)",
        );
        await live.sleep(500);
      },
    },
    async ({ chrome, peer, timer, neutral, press }) => {
      const resume = await peer.suspend();
      await press();
      await timer.until(unconfirmed, 6000);
      await markBlue(timer);
      notShown(seen, await sample(chrome, () => peer.front()));
      await resume();
      await neutral.until(openClaims + ".then((count) => count === 0)");
    },
  );
});

// Where the browser cannot provide the cover, private content does not open. It
// stays stored.
await scenario("cover-unavailable", async (seen) => {
  const a = await seed.actor("oa", nextSource());
  const text = "Covered draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  for (const path of ["/drafts", "/training", "/learn"]) {
    const page = await context.newPage();
    await page.addInitScript(() => {
      delete HTMLCanvasElement.prototype.transferControlToOffscreen;
    });
    const insertions = await watchText(page, text);
    await page.goto(app + path);
    await page.getByText("Update your browser to continue").waitFor();
    seen[path] = {
      insertions: await insertions(),
      claims: await openViews(page),
      pads: await page.locator("[data-timer-pad]").count(),
    };
    assert.deepEqual(seen[path], { insertions: 0, claims: 0, pads: 0 });
    await page.close();
  }
  const page = await context.newPage();
  await page.goto(app + "/drafts");
  await page.getByText(text).waitFor();
  seen.stillStored = true;
  await context.close();
});

// AUTH-07, AUTH-08: Learn shows a member's own progress, so its tab follows the
// rules of the Timer and the drafts. It stays open beside them, closes before
// B's session is requested, opens again for B, and closes at the sign-out.
await scenario("learn-account-switch", async (seen) => {
  const google = async (label) => ({
    ...(await seed.actor(label, nextSource(), "google")),
    provider: "google",
  });
  const a = await google("na");
  const b = await google("nb");
  const text = "Learn draft " + randomUUID().slice(0, 4);
  const context = await enrolledDraft(a, text);
  await loginWithSyntheticProvider(context, [b]);
  const drafts = await context.newPage();
  await drafts.goto(app + "/drafts");
  await drafts.getByText(text).waitFor();
  const learn = await context.newPage();
  await learn.goto(app + "/learn");
  const tabs = learn.getByRole("tab", { name: "Algorithms", exact: true });
  await tabs.waitFor();
  seen.openTogether = await openViews(learn);
  assert.equal(seen.openTogether, 2);
  assert.equal(await drafts.getByText(text).count(), 1);
  const member = (page) =>
    page.evaluate(
      async (ids) => {
        const { held } = await navigator.locks.query();
        return Object.entries(ids)
          .filter(([, id]) =>
            held.some(({ name }) => name === "cubecore-open-view-v1:" + id),
          )
          .map(([name]) => name);
      },
      { a: a.id, b: b.id },
    );
  assert.deepEqual(await member(learn), ["a"]);

  const login = await context.newPage();
  await login.goto(app + "/login");
  const issued = {};
  await context.route("**/auth/login/exchange", async (route) => {
    issued.learnTabs = await tabs.count();
    issued.claims = await openViews(login);
    await route.continue();
  });
  await googleSignIn(login);
  assert.deepEqual(issued, { learnTabs: 0, claims: 0 });
  seen.issued = issued;
  assert.equal(await sessionOwner(login, a, b), "b");
  await tabs.waitFor();
  // The social shell stays locked until its next check. Learn checks at once.
  await recheck(drafts);
  await drafts.getByText("No drafts yet").waitFor();
  await settle(async () => assert.deepEqual(await member(learn), ["b"]));
  seen.reopenedFor = "b";

  await login.goto(app + "/training");
  await login.getByRole("button", { name: "Sign out", exact: true }).click();
  await login.waitForURL(app + "/login");
  seen.afterSignOut = {
    learnTabs: await tabs.count(),
    claims: await openViews(login),
  };
  assert.deepEqual(seen.afterSignOut, { learnTabs: 0, claims: 0 });
  await learn.getByRole("heading", { name: "Sign in to Learn" }).waitFor();
  assert.deepEqual(learn.errors ?? [], []);
  await context.close();
});

// The ordinary way back to a tab that was really in the background: the browser
// itself reports it hidden, and nothing is held, stopped or delayed. Chrome
// runs without a window, so it takes no focus. This reads the documents. It
// does not see what a screen presents first.
await scenario("return-to-hidden-tab", async (seen) => {
  // The canvas is always there. The page gives it a colour while it covers.
  const covered =
    "document.querySelector('.presentation-cover').style.background !== ''";
  const views = {
    learn: {
      path: "/learn",
      selector: ".learn-tabs",
      closed: hasText("Sign in to Learn"),
    },
    drafts: {
      path: "/drafts",
      selector: ".si-drafts li",
      // It says so in place, or has reloaded, and the server sends an address
      // without a session to the sign-in page.
      closed: `(location.pathname === "/login" || ${hasText("Sign in to see the community")})`,
    },
    timerHistory: {
      path: "/training",
      selector: ".training-history > li",
      prepare: solveIn,
      closed: hasText("Training locked"),
    },
  };
  for (const [name, { closed, ...view }] of Object.entries(views)) {
    const a = await seed.actor("ra", nextSource());
    const chrome = await plainChrome(out, ["--headless=new"]);
    const record = (seen[name] = {});
    try {
      const { peer, open } = await openInPlainChrome(chrome, a, view);
      const timer = await chrome.tab();
      await timer.goto(app + "/training");
      await timer.until("!!document.querySelector('[data-timer-pad]')");
      await isHidden(peer);
      record.coveredInBackground = await peer.evaluate(covered);
      assert.equal(record.coveredInBackground, true);
      // Back while the account is still open: the same content, uncovered.
      await peer.front();
      await peer.until(
        `document.visibilityState === "visible" && ${open} && !(${covered})`,
      );
      record.returned = "content";
      await timer.front();
      await isHidden(peer);
      // Signed out in front. The hidden tab closes before that is complete.
      await timer.evaluate(button("Sign out") + ".click()");
      await timer.until("location.pathname === '/login'");
      await isHidden(peer);
      record.openAfterSignOut = await peer.evaluate(open);
      record.claims = await timer.evaluate(openClaims);
      assert.equal(record.openAfterSignOut, false);
      assert.equal(record.claims, 0);
      await peer.front();
      await peer.until(`document.visibilityState === "visible" && ${closed}`);
      assert.equal(await peer.evaluate(open), false);
      record.returnedAfterSignOut = "signed out";
    } finally {
      await chrome.close();
    }
  }
});

// An ordinary return on a slow connection. The content is not shown, and cannot
// be used, before an answer about the account that was asked after the return.
// `exposure` notes when the page itself would show it. It does not read the
// screen.
const slowMs = 1200;
const slowly = async (tab) => {
  await tab.call("Network.enable");
  await tab.call("Network.emulateNetworkConditions", {
    offline: false,
    latency: slowMs,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
};
const exposure = (selector) => `(() => {
  const seen = (window.exposure = { since: performance.now(), notice: false });
  const look = () => {
    if (document.visibilityState !== "visible") return;
    const node = document.querySelector(${JSON.stringify(selector)});
    const cover = document.querySelector(".presentation-cover");
    const covered = !!cover && cover.style.background !== "";
    if (document.body?.innerText.includes("Checking access")) seen.notice = true;
    if (!node || !node.checkVisibility({ visibilityProperty: true })) return;
    if (covered) return void (seen.usableUnderCover ||= !node.closest("[inert]"));
    seen.shownAt ??= performance.now();
  };
  setInterval(look, 5);
  addEventListener("pageshow", ({ persisted }) => (seen.persisted = persisted));
})()`;
/** When the content appeared, and the first answer to a question since then. */
const exposed = async (tab) => {
  await tab.until("window.exposure?.shownAt !== undefined");
  return tab.evaluate(`(() => {
    const { since, shownAt, notice, usableUnderCover = false, persisted } = exposure;
    const answers = performance.getEntriesByType("resource")
      .filter(({ name, startTime, responseEnd }) =>
        name.endsWith("/graphql") && startTime >= since && responseEnd > 0)
      .map(({ responseEnd }) => responseEnd);
    return { shownAfterMs: Math.round(shownAt - since),
      answeredAfterMs: Math.round(Math.min(...answers) - since),
      notice, usableUnderCover, persisted };
  })()`);
};
const returning = {
  learn: { path: "/learn", selector: ".learn-path-stack" },
  drafts: privateViews.drafts,
  // The history itself is folded. The pad comes and goes with the records.
  timerHistory: { ...privateViews.timerHistory, shows: "[data-timer-pad]" },
};
await scenario("return-waits-for-account", async (seen) => {
  const writing = "Still writing " + randomUUID().slice(0, 4);
  const composer = {
    path: "/compose",
    selector: "textarea",
    prepare: async (tab) => {
      await tab.until("!!document.querySelector('textarea')");
      await tab.evaluate("document.querySelector('textarea').focus()");
      await tab.call("Input.insertText", { text: writing });
    },
  };
  for (const [name, view] of Object.entries({ ...returning, composer })) {
    const a = await seed.actor("rw", nextSource());
    const chrome = await plainChrome(out, ["--headless=new"]);
    try {
      const { peer } = await openInPlainChrome(chrome, a, view);
      const other = await chrome.tab();
      await other.goto(app + "/login");
      await isHidden(peer);
      await slowly(peer);
      await peer.evaluate(`document.addEventListener("visibilitychange",
        () => ${exposure(view.shows ?? view.selector)}, { once: true, capture: true })`);
      await peer.front();
      const record = (seen[name] = await exposed(peer));
      assert.ok(
        record.answeredAfterMs >= slowMs - 50,
        "asked after the return",
      );
      assert.ok(record.shownAfterMs >= record.answeredAfterMs);
      assert.equal(record.usableUnderCover, false);
      // Learn hides its own content and keeps the rest of its page.
      if (name !== "learn") assert.equal(record.notice, true);
      if (name !== "composer") continue;
      record.kept = await peer.evaluate(
        "document.activeElement === document.querySelector('textarea') && document.querySelector('textarea').value",
      );
      assert.equal(record.kept, writing);
    } finally {
      await chrome.close();
    }
  }
});

// Leaving the page and coming Back to it, as the same member and after a
// sign-out in another tab.
await scenario("history-return", async (seen) => {
  for (const [name, view] of Object.entries(returning)) {
    const a = await seed.actor("hr", nextSource());
    const chrome = await plainChrome(out, ["--headless=new"]);
    const record = (seen[name] = {});
    try {
      const { peer, open } = await openInPlainChrome(chrome, a, view);
      await peer.call("Page.addScriptToEvaluateOnNewDocument", {
        source: exposure(view.shows ?? view.selector),
      });
      const away = async () => {
        await peer.goto("about:blank");
        await peer.until("location.href === 'about:blank'");
      };
      const back = async () => {
        const { currentIndex, entries } = await peer.call(
          "Page.getNavigationHistory",
        );
        await peer.call("Page.navigateToHistoryEntry", {
          entryId: entries[currentIndex - 1].id,
        });
        await peer.until("location.href !== 'about:blank'");
      };
      await away();
      await slowly(peer);
      await back();
      Object.assign(record, await exposed(peer));
      const [entry] = await peer.evaluate(
        "performance.getEntriesByType('navigation').map((entry) => entry.toJSON())",
      );
      record.type = entry.type;
      assert.equal(record.type, "back_forward");
      assert.ok(record.shownAfterMs >= record.answeredAfterMs);
      await away();
      const timer = await chrome.tab();
      await timer.goto(app + "/training");
      await timer.until(`!!${button("Sign out")}`);
      await timer.evaluate(button("Sign out") + ".click()");
      await timer.until("location.pathname === '/login'");
      await peer.front();
      await back();
      await peer.until(
        `location.pathname === "/login" || ${["Sign in to", "Training locked"].map(hasText).join(" || ")}`,
      );
      record.openAfterSignOut = await peer.evaluate(
        `${open} && location.pathname !== "/login"`,
      );
      record.shownAfterSignOut = await peer.evaluate(
        "exposure.shownAt !== undefined",
      );
      assert.equal(record.openAfterSignOut, false);
      assert.equal(record.shownAfterSignOut, false);
    } finally {
      await chrome.close();
    }
  }
});

// The other side: without a sign-out the same tabs show their content again.
await scenario("return-presentation", async (seen) => {
  for (const [name, view] of Object.entries(privateViews))
    await signingOut(
      view,
      async ({ chrome, peer, timer }) => {
        await markBlue(timer);
        const first = await sample(chrome, () => peer.front());
        const back = first.colours.find(({ colour }) => colour === magenta);
        const tab = first.colours.find(({ colour }) => colour !== "0000ff");
        seen[name] = { ...first, coveredForMs: back && back.atMs - tab.atMs };
        assert.ok(back, "The content must be shown again");
        assert.notEqual(first.colours.at(-1).colour, "0000ff");
        assert.equal(first.colours.at(-1).colour, magenta);
      },
      [],
    );
});

// Without a connection. The Drafts tab hid its list when the connection was
// lost and still has the old frame. The sign-out waits for the server, not A's
// stored work.
await scenario("sign-out-presentation-offline", async (seen) => {
  for (const name of ["drafts", "timerHistory"])
    await signingOut(
      privateViews[name],
      async ({ chrome, peer, neutral, timer, press }) => {
        await timer.evaluate(button("Enable offline training") + ".click()");
        await timer.until(hasText("Available offline"));
        const connection = (offline) =>
          Promise.all(
            [peer, neutral, timer].map(async (tab) => {
              await tab.call("Network.enable");
              await tab.call("Network.emulateNetworkConditions", {
                offline,
                latency: 0,
                downloadThroughput: -1,
                uploadThroughput: -1,
              });
            }),
          );
        await connection(true);
        if (name === "drafts")
          await peer.until("!document.querySelector('.si-drafts li')");
        await timer.until("!!document.querySelector('[data-timer-pad]')");
        await press();
        await timer.until(hasText("Sign-out will finish"));
        await timer.until("!" + hasText("Closing your other CubeCore tabs"));
        assert.equal(
          await timer.evaluate(hasText("has not confirmed that it closed")),
          false,
        );
        assert.equal(await timer.evaluate(openClaims), 0);
        const pending = await gateIn(neutral);
        assert.deepEqual(pending, { member: null, pending: true });
        await isHidden(peer);
        await markBlue(timer);
        const first = await sample(chrome, () => peer.front());
        const record = (seen[name] = {
          ...first,
          returnedTo: await peer.evaluate("location.pathname"),
        });
        assert.equal(shows(first), false, "A's frame was presented");
        await timer.front();
        await connection(false);
        await settle(async () => {
          await timer.evaluate("dispatchEvent(new Event('online'))");
          assert.deepEqual(await gateIn(neutral), {
            member: null,
            pending: false,
          });
        });
        record.finishedOnReconnect = true;
      },
    );
});

// The API cannot be reached during a sign-out with other tabs open, and the
// person tries again once it can. The notice about the server ends with its
// answer. The warning about a tab stays until that tab confirms or closes.
await scenario("sign-out-recovery", async (seen) => {
  const a = await seed.actor("sr", nextSource());
  const chrome = await plainChrome(out, ["--headless=new"]);
  const pending = hasText("Sign-out will finish when the connection returns");
  const warned = hasText("tab has not confirmed that it closed");
  const wait = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));
  try {
    const { peer: drafts } = await openInPlainChrome(
      chrome,
      a,
      privateViews.drafts,
    );
    const peers = [drafts];
    for (const [path, selector] of [
      ["/learn", ".learn-path-stack"],
      ["/training", "[data-timer-pad]"],
      ["/compose", "textarea"],
    ]) {
      const tab = await chrome.tab();
      await tab.goto(app + path);
      await tab.until(`!!document.querySelector("${selector}")`);
      peers.push(tab);
    }
    // A file of this site takes no part in the closure, so it stays unknown.
    const unknown = await chrome.tab();
    await unknown.goto(app + "/three-faces.svg");
    const timer = await chrome.tab();
    await timer.goto(app + "/training");
    await timer.until("!!document.querySelector('[data-timer-pad]')");
    const unreachable = async (urls) => {
      for (const tab of [timer, ...peers]) {
        await tab.call("Network.enable");
        await tab.call("Network.setBlockedURLs", { urls });
      }
    };
    await unreachable(["*/auth/*", "*/graphql"]);
    await timer.evaluate(button("Sign out") + ".click()");
    await timer.until(`${pending} && ${warned}`);
    await timer.evaluate(button("Try again") + ".click()");
    await wait(1500);
    assert.ok(await timer.evaluate(`${pending} && ${warned}`));

    await unreachable([]);
    const retried = Date.now();
    await timer.evaluate(button("Try again") + ".click()");
    await timer.until(`!${pending}`, 10_000);
    seen.noticeEndedAfterMs = Date.now() - retried;
    await wait(3000);
    seen.whileUnknown = {
      warned: await timer.evaluate(warned),
      locked: await timer.evaluate(hasText("Training locked")),
    };
    assert.deepEqual(seen.whileUnknown, { warned: true, locked: true });

    await unknown.close();
    await timer.until(`!${warned}`, 10_000);
    for (const [index, tab] of peers.entries()) {
      await tab.front();
      await tab.call("Page.reload");
      await tab.until(
        `location.pathname === "/login" || ${hasText("Training locked")} || ${hasText("Sign in to Learn")}`,
      );
      assert.equal(
        await tab.evaluate(hasText("Presented draft")),
        false,
        index,
      );
    }
    await timer.front();
    await wait(1500);
    assert.equal(await timer.evaluate(`${pending} || ${warned}`), false);
    assert.ok(await timer.evaluate(hasText("Training locked")));
  } finally {
    await chrome.close();
  }
});

// I3: the social shell asks twice who is signed in. A sign-out during the second
// answer stops the renewal that this answer would start.
await scenario("sign-out-during-second-read", async (seen) => {
  const a = await seed.actor("oa", nextSource());
  const text = "Second read draft " + randomUUID().slice(0, 4);
  for (const signsOut of [true, false]) {
    const context = await enrolledDraft(
      signsOut ? a : await seed.actor("ob", nextSource()),
      text,
    );
    const timer = await context.newPage();
    await timer.goto(app + "/training");
    await timer.locator("[data-timer-pad]").waitFor();
    const page = await context.newPage();
    const insertions = await watchText(page, text);
    const reached = Promise.withResolvers();
    const answer = Promise.withResolvers();
    let reads = 0;
    const sent = [];
    context.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (/\/auth\/(refresh|logout)$/u.test(pathname)) sent.push(pathname);
    });
    await page.route("**/graphql", async (route) => {
      const { query } = route.request().postDataJSON();
      if (!query?.startsWith("query Me ") || ++reads !== 2)
        return route.continue();
      reached.resolve();
      await answer.promise;
      await route.fulfill({
        status: 401,
        json: { errors: [{ extensions: { code: "UNAUTHENTICATED" } }] },
      });
    });
    await page.goto(app + "/drafts");
    await reached.promise;
    if (signsOut) {
      await timer.getByRole("button", { name: "Sign out" }).click();
      await timer.getByText("Training locked").waitFor();
    }
    answer.resolve();
    if (signsOut) await timer.waitForURL(app + "/login");
    else await page.getByText(text).waitFor();
    seen[signsOut ? "signedOut" : "control"] = {
      sent,
      insertions: await insertions(),
    };
    if (signsOut) {
      assert.deepEqual(sent, ["/auth/logout"]);
      assert.equal(await insertions(), 0);
      assert.equal(await deviceOwner(page, a), "none");
    } else assert.deepEqual(sent, ["/auth/refresh"]);
    await context.close();
  }
});

// S3: the session became B's without a sign-in in this browser's pages. A page
// finds it on its next check, and shows B only after A's hidden tab closed.
const adopted = {
  drafts: "/training",
  timerHistory: "/drafts",
  attachment: "/training",
};
const opened = {
  "/training": "!!document.querySelector('[data-timer-pad]')",
  "/drafts": hasText("No drafts yet"),
};
for (const [name, path] of Object.entries(adopted))
  await scenario("adoption-presentation-" + name, async (seen) => {
    const a = await seed.actor("ia", nextSource());
    const b = await seed.actor("ib", nextSource());
    const chrome = await plainChrome(out);
    try {
      const { peer } = await openInPlainChrome(chrome, a, {
        ...privateViews[name],
        init: [busyReturn],
      });
      const page = await chrome.tab();
      await page.goto(app + "/login");
      await isHidden(peer);
      await sessionInPlainChrome(chrome, b);
      if (name === "timerHistory") {
        // A's tab cannot run. B stays closed, and opens by itself afterwards.
        await stopTab(peer);
        await page.goto(app + path);
        await page.until(hasText("has not confirmed that it closed"));
        assert.equal(await page.evaluate(opened[path]), false);
        assert.equal((await gateIn(page)).member, null);
        seen.refusedWhileStopped = true;
        await peer.call("Debugger.disable");
      } else await page.goto(app + path);
      await page.until(opened[path]);
      assert.equal((await gateIn(page)).member, b.id);
      await isHidden(peer);
      await markBlue(page);
      const first = await sample(chrome, () => peer.front());
      Object.assign(seen, first);
      assert.equal(shows(first), false, "A's frame was presented");
      assert.ok(first.colours.length > 1, "The tab must have been shown");
    } finally {
      await chrome.close();
    }
  });

// S9 for a check instead of a sign-in: a real older build stays open when the
// session becomes B's. This version shows nothing of B until that page is gone,
// also when the older page itself opened the device for B.
const refusedTabs = /has not confirmed that it closed the previous account/u;
for (const old of ["none", "locks"])
  await scenario("mixed-adoption-" + old, async (seen) => {
    const text = "Older draft " + randomUUID().slice(0, 4);
    for (const state of ["running", "stopped", "offlineTimer"]) {
      await deployOf(old);
      const a = await seed.actor("na", nextSource());
      const b = await seed.actor("nb", nextSource());
      const context = await enrolledDraft(a, text);
      let tab;
      if (state === "offlineTimer") {
        // The older Timer from its own offline copy.
        const page = await context.newPage();
        await context.setOffline(true);
        await page.goto(app + "/training");
        await page.locator("[data-timer-pad]").waitFor();
        tab = { page };
      } else tab = await observedTab(context, text);
      await deployOf("new");
      await replaceSession(context, b);
      const stopped =
        state === "stopped"
          ? await pauseTab(tab.page, { text }, { idle: true })
          : null;
      await context.setOffline(false);
      const pages = {};
      for (const path of ["/training", "/drafts"]) {
        const page = await context.newPage();
        const insertions = await watchText(page, text);
        await page.goto(app + path);
        await page.getByText(refusedTabs).waitFor();
        pages[path] = { page, insertions };
      }
      const record = (seen[state] = {});
      const closed = async () => {
        for (const { page, insertions } of Object.values(pages)) {
          assert.ok(await page.getByText(refusedTabs).count());
          assert.equal(await page.locator("[data-timer-pad]").count(), 0);
          assert.equal(await page.getByText("No drafts yet").count(), 0);
          assert.equal(await insertions(), 0);
        }
      };
      await closed();
      if (state === "running")
        await shot(pages["/training"].page, "refused-" + old);
      await stopped?.resume();
      // The older page checks too, and opens the device for B by its own rule.
      await settle(async () => {
        await recheck(tab.page);
        assert.equal(await deviceOwner(tab.page, a, b), "b");
      });
      record.olderPageOpened = "b";
      await tab.page.waitForTimeout(6000);
      await closed();
      record.thisVersion = "closed";
      // Nobody presses anything. The next attempt finds the older page gone.
      await tab.page.close();
      await pages["/training"].page.locator("[data-timer-pad]").waitFor();
      await pages["/drafts"].page.getByText("No drafts yet").waitFor();
      record.solvesOfB = await attempts(pages["/training"].page);
      assert.equal(record.solvesOfB, 0);
      record.insertions = [];
      for (const { insertions } of Object.values(pages))
        record.insertions.push(await insertions());
      assert.deepEqual(record.insertions, [0, 0]);
      // The older offline copy that a restart may open obeys the same gate.
      await context.setOffline(true);
      const cold = await context.newPage();
      const coldInsertions = await watchText(cold, text);
      await cold.goto(app + "/training#drafts");
      await cold.getByText("Training locked").waitFor();
      assert.equal(await coldInsertions(), 0);
      await context.close();
    }

    // The older page is only an entry in a tab's history. The browser does not
    // list it, so what Back presents is read from the window.
    for (const name of ["drafts", "timerHistory"]) {
      await deployOf(old);
      const a = await seed.actor("na", nextSource());
      const b = await seed.actor("nb", nextSource());
      const chrome = await plainChrome(out);
      try {
        const view = privateViews[name];
        const { peer } = await openInPlainChrome(chrome, a, {
          ...view,
          init: [
            `addEventListener("pageshow", ({ persisted }) => (globalThis.restored = persisted));`,
          ],
        });
        await deployOf("new");
        await peer.goto(app + "/login");
        await peer.until("location.pathname === '/login'");
        const page = await chrome.tab();
        await page.goto(app + "/login");
        await sessionInPlainChrome(chrome, b);
        await page.goto(app + "/training");
        await page.until(opened["/training"]);
        await peer.front();
        await live.sleep(500);
        const first = await sample(chrome, () =>
          peer.evaluate("history.back()"),
        );
        await peer.until(`location.pathname === ${JSON.stringify(view.path)}`);
        seen["back to " + name] = {
          fromPageCache: await peer.evaluate("globalThis.restored"),
          ...first,
        };
        assert.equal(shows(first), false, "A's frame was presented");
      } finally {
        await chrome.close();
      }
    }
  });

await browser.close();
await writeFile(
  join(out, "matrix.json"),
  JSON.stringify(results, null, 2) + "\n",
);
const count = (result) =>
  results.filter((record) => record.result === result).length;
const passed = count("pass");
console.log(
  JSON.stringify({
    total: results.length,
    passed,
    failed: count("fail"),
    unmet: count("unmet"),
  }),
);
process.exitCode = passed === results.length ? 0 : 1;
