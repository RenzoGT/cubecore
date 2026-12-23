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
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import * as live from "./live.mjs";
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

const { chromium } = live.playwright();
const browser = await chromium.launch();
const results = [];
let source = 60;
const nextSource = () => "127.0.0." + source++;

async function open(member, { locale = "en", width = 390, height = 844 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  await live.setLocale(context, app, locale);
  if (member) await context.addCookies(member.cookies());
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  return { context, page };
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

const unavailable = /This post is not available|not available/u;

async function scenario(name, fn) {
  if (only.length && !only.includes(name)) return;
  const record = { name, observations: {} };
  const started = Date.now();
  try {
    await fn(record.observations);
    record.result = "pass";
  } catch (error) {
    let index = 0;
    for (const context of browser.contexts())
      for (const page of context.pages())
        await shot(page, "failure-" + name + "-" + index++).catch(() => {});
    record.result = "fail";
    record.error = String(error?.message ?? error).slice(0, 500);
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

// SOCIAL-01: Timer -> private draft, tabs closed, cold offline restart,
// reconnect, the follower sees no post.
await scenario("social-01-cold-offline", async (seen) => {
  const a = await seed.actor("oa", nextSource());
  const b = await seed.actor("ob", nextSource());
  await seed.follow(b, a);
  const { context, page } = await open(a);
  await page.goto(app + "/training");
  await page.getByRole("button", { name: "Enable offline training" }).click();
  await page
    .getByText(/^Available offline/u)
    .first()
    .waitFor({ timeout: 20_000 });
  await live.solve(page);
  await page.getByText("Saved on this device").waitFor();
  await page.getByRole("button", { name: "Share" }).click();
  await page.waitForURL(/\/compose\/attempt\//u);
  await page.getByRole("textbox", { name: "Caption" }).fill("Offline draft");
  await page.getByText("Draft saved on this device").waitFor();
  await page.close();
  await context.setOffline(true);
  const cold = await context.newPage();
  await cold.goto(app + "/training");
  await cold.locator("[data-timer-pad]").waitFor({ timeout: 20_000 });
  seen.offlineTimerShell = true;
  seen.shareOfferedOffline =
    (await cold.getByRole("button", { name: "Share" }).count()) > 0;
  await shot(cold, "s01-offline-timer");
  await cold.close();
  await context.setOffline(false);
  const back = await context.newPage();
  await back.goto(app + "/drafts");
  await back.getByText("Offline draft").first().waitFor({ timeout: 20_000 });
  await shot(back, "s01-drafts-after-reconnect");
  const captions = await followingCaptions(b);
  seen.followerSeesPost = captions.includes("Offline draft");
  assert.equal(seen.followerSeesPost, false);
  assert.equal(seen.shareOfferedOffline, false);
  await context.close();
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

await browser.close();
await writeFile(
  join(out, "matrix.json"),
  JSON.stringify(results, null, 2) + "\n",
);
const failed = results.filter((record) => record.result !== "pass");
console.log(JSON.stringify({ total: results.length, failed: failed.length }));
process.exitCode = failed.length ? 1 : 0;
