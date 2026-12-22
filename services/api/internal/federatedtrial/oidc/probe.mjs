// Browser proof for the AUTH-FED trial. Run the server first:
//   CUBECORE_FEDERATED_TRIAL_PORT=3010 go test -run TestLocalBrowserServer -timeout 30m -v .
//   node probe.mjs <directory whose node_modules contains playwright> [port]
// The app runs on localhost and the synthetic providers on 127.0.0.1, so the
// browser treats every provider answer as cross-site.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const [tools = ".", port = "3010"] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);
const origin = `http://localhost:${port}`;
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const visited = [];
page.on("framenavigated", (f) => visited.push(f.url()));

const state = () =>
  page.evaluate(async () => (await fetch("/trial/state")).json());
const go = async (button, decision) => {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.waitForURL(/127\.0\.0\.1/);
  await page.getByRole("button", { name: decision }).click();
  await page.waitForURL(
    (u) => u.origin === origin && !u.pathname.startsWith("/auth/"),
  );
};
const result = (text) =>
  page.waitForFunction(
    (t) => document.getElementById("result").textContent === t,
    text,
  );
const onboard = async (handle) => {
  await page.locator("#onboard").waitFor();
  const name = await page.getByLabel("Display name").inputValue();
  await page.getByLabel("Handle").fill(handle);
  await page.getByLabel("I meet the minimum age").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await result("/done?SIGN_IN");
  return name;
};
const step = async (name, run) => {
  await run();
  console.log(`pass  ${name}`);
};

try {
  console.log(`Chromium ${browser.version()}`);
  await page.goto(origin);
  let ada;
  await step(
    "new Google member onboards once with a suggested name",
    async () => {
      await go("Google sign-in", "Continue");
      await result("CHOOSE_HANDLE");
      assert.equal((await state()).member, "");
      assert.equal(await onboard("ada"), "Ada Cuber");
      ada = (await state()).member;
      assert.ok(ada);
    },
  );
  await step("returning Google member types nothing", async () => {
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForFunction(
      () => document.getElementById("session").textContent === "Member: none",
    );
    await go("Google sign-in", "Continue");
    await result("/done?SIGN_IN");
    assert.equal((await state()).member, ada);
  });
  await step("cancelling at Apple keeps the session", async () => {
    await go("Apple sign-in", "Cancel");
    await result("CANCELLED");
    assert.equal((await state()).member, ada);
  });
  await step(
    "Apple form_post arrives without the Lax cookie, finish receives it",
    async () => {
      const { seen } = await state();
      const post = seen.filter((s) =>
        s.startsWith("POST /auth/federated/apple/callback"),
      );
      assert.deepEqual(post, ["POST /auth/federated/apple/callback without"]);
      assert.equal(
        seen[seen.lastIndexOf(post[0]) + 1],
        "GET /auth/federated/finish with",
      );
    },
  );
  await step(
    "linking Apple after reauthentication reaches the same member",
    async () => {
      await go("Reauthenticate with Google", "Continue");
      await result("/done?REAUTH");
      await go("Link Apple", "Continue");
      await result("/done?LINK");
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForFunction(
        () => document.getElementById("session").textContent === "Member: none",
      );
      await go("Apple sign-in", "Continue");
      await result("/done?SIGN_IN");
      assert.equal((await state()).member, ada);
    },
  );
  await step("the back button cannot replay a finished sign-in", async () => {
    await page.goto(`${origin}/auth/federated/finish`);
    await result("LOGIN_EXPIRED");
    assert.equal((await state()).member, ada);
  });
  await step(
    "scripts see no cookie and no committed app page URL has a code or state",
    async () => {
      assert.equal(await page.evaluate(() => document.cookie), "");
      const app = visited.filter((u) => u.startsWith(origin));
      assert.ok(
        app.length > 5 && app.every((u) => !/[?&](code|state)=/.test(u)),
        app.join("\n"),
      );
    },
  );
} finally {
  await browser.close();
}
