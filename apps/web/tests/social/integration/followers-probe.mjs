// C follower continuation past 20 accepted members on the integrated build:
// ProfileScreen + profileFollowersFrom(DATA profile with followersFirst /
// followersAfter) against the real BE4 local integration server.
//
//   node --experimental-strip-types apps/web/tests/social/integration/followers-probe.mjs \
//     <app origin> <api origin> <control origin> <output json>
//
// Owner is private with 22 accepted followers and 2 pending requesters.
// Checks: the owner pages past 20 to exactly the 22 accepted members, the
// pending requesters never appear in the list but do in Requests, an
// accepted follower also pages to 22, a pending requester gets no list,
// and a removed follower disappears after recheck while a fresh read
// shows 21.
/* global document */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import process from "node:process";
import * as live from "./live.mjs";
import * as seed from "./seed.mjs";

const [appUrl, apiUrl, controlUrl, out] = process.argv.slice(2);
const app = live.loopback(appUrl, "app");
const api = live.loopback(apiUrl, "api");
const control = live.loopback(controlUrl, "control");
seed.installWire({ app, api, control });

const owner = await seed.actor("fown", "127.0.0.50");
await owner.run((web) =>
  web.updateProfile({ input: { visibility: "PRIVATE" } }),
);
const accepted = [];
for (let i = 0; i < 22; i++) {
  const member = await seed.actor(
    "f" + i,
    "127.0.0." + (51 + Math.floor(i / 8)),
  );
  await seed.follow(member, owner);
  await owner.run((web) =>
    web.decideFollow({ requesterId: member.id, accept: true }),
  );
  accepted.push(member);
}
const pending = [];
for (let i = 0; i < 2; i++) {
  const member = await seed.actor("p" + i, "127.0.0.55");
  assert.equal((await seed.follow(member, owner)).viewerFollowState, "PENDING");
  pending.push(member);
}

const { chromium } = live.playwright();
const browser = await chromium.launch();
const result = {};

async function list(member) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await live.setLocale(context, app, "en");
  await context.addCookies(member.cookies());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(app + "/profile/" + owner.handle);
  const section = page.getByRole("region", { name: "Followers" });
  const visible = await section
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (!visible) {
    const ids = await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-member]"), (node) =>
        node.getAttribute("data-member"),
      ),
    );
    await context.close();
    return { visible, ids, pages: 0, errors };
  }
  let pages = 1;
  for (;;) {
    const more = section.getByRole("button", { name: "Load more" });
    if (!(await more.isVisible().catch(() => false))) break;
    await more.click();
    pages++;
    await live.sleep(600);
    if (pages > 5) break;
  }
  await section.getByText("End of list.").waitFor({ timeout: 10_000 });
  const ids = await section.evaluate((node) =>
    Array.from(node.querySelectorAll("[data-member]"), (item) =>
      item.getAttribute("data-member"),
    ),
  );
  await context.close();
  return { visible, ids, pages, errors };
}

const acceptedIds = new Set(accepted.map((member) => member.id));
const pendingIds = new Set(pending.map((member) => member.id));
const check = (view) => ({
  visible: view.visible,
  count: view.ids.length,
  unique: new Set(view.ids).size,
  allAccepted: view.ids.every((id) => acceptedIds.has(id)),
  anyPending: view.ids.some((id) => pendingIds.has(id)),
  pages: view.pages,
  pageErrors: view.errors.length,
});

result.owner = check(await list(owner));
result.acceptedFollower = check(await list(accepted[0]));
result.pendingRequester = check(await list(pending[0]));
const requests = await owner.run((web) => web.followRequests({ first: 20 }));
result.ownerRequests = {
  count: requests.nodes.length,
  onlyPending: requests.nodes.every((node) =>
    pendingIds.has(node.requester.id),
  ),
};
await owner.run((web) => web.removeFollower({ memberId: accepted[5].id }));
const afterRemoval = check(await list(owner));
result.afterRemoval = {
  ...afterRemoval,
  removedAbsent: !(await list(owner)).ids.includes(accepted[5].id),
};
result.removedFollowerView = check(await list(accepted[5]));
await browser.close();

assert.equal(result.owner.count, 22);
assert.equal(result.owner.unique, 22);
assert.ok(result.owner.allAccepted && !result.owner.anyPending);
assert.equal(result.acceptedFollower.count, 22);
assert.equal(result.pendingRequester.visible, false);
assert.equal(result.ownerRequests.count, 2);
assert.equal(result.afterRemoval.count, 21);
assert.equal(result.removedFollowerView.visible, false);
await writeFile(out, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
