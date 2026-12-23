/* global document, getComputedStyle, localStorage, window */
// WEB-LOGIN on the production build. Run after `pnpm --filter web build`:
// node apps/web/tests/login-preferences.test.mjs <tools> [captures]
import assert from "node:assert/strict";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, describe, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { preferenceProxy } from "./preference-proxy.mjs";
import { identityFixture, nextServer, web } from "./training/be2-fixture.mjs";

const [toolsDirectory, captures] = process.argv.slice(2);
if (!toolsDirectory)
  throw new Error("Pass the isolated tools directory. See apps/web/README.md.");
const requireTools = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { chromium } = requireTools("playwright");
const axePath = requireTools.resolve("axe-core/axe.min.js");
const white = "rgb(255, 255, 255)";
const navy = "rgb(11, 18, 28)";
const phone = { width: 390, height: 844 };
const toEnglish = "Mudar idioma para inglês";
const toPortuguese = "Switch language to Portuguese";
let app;
let browser;

before(async () => {
  if (captures) await mkdir(captures, { recursive: true });
  [app, browser] = await Promise.all([
    nextServer(),
    chromium.launch({ channel: "chrome" }),
  ]);
});
after(async () => {
  await browser?.close();
  app?.close();
});

async function withContext(options, run) {
  const context = await browser.newContext({ viewport: phone, ...options });
  try {
    await run(context);
  } finally {
    await context.close();
  }
}
function withLogin(options, run) {
  return withContext({ reducedMotion: "reduce", ...options }, async (context) => {
    const page = await context.newPage();
    await page.goto(app.url + "/login");
    await run(page, context);
  });
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const background = (page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const cookies = async (context) =>
  Object.fromEntries(
    (await context.cookies(app.url)).map(({ name, value }) => [name, value]),
  );
const saved = (context, values) =>
  context.addCookies(
    Object.entries(values).map(([key, value]) => ({
      name: "cc-" + key,
      value,
      url: app.url,
    })),
  );
// Each choice has its own cookie. The newest version is the one in force.
async function newest(context, prefix) {
  const versions = Object.entries(await cookies(context))
    .map(([name, value]) => [name.split("."), value])
    .filter(([[name]]) => name === prefix)
    .sort(([[, a = 0]], [[, b = 0]]) => b - a);
  return versions[0]?.[1];
}
const stored = (context, key) => newest(context, "cc-" + key);
const until = (page, lang) =>
  page.waitForFunction((l) => document.documentElement.lang === l, lang);
async function eventually(read, expected) {
  let actual;
  for (let index = 0; index < 50; index++) {
    actual = await read();
    if (actual === expected) return;
    await setTimeout(50);
  }
  assert.equal(actual, expected);
}
async function snap(page, name) {
  if (!captures) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: join(captures, name + ".png"),
    animations: "disabled",
  });
}
async function audit(page) {
  await page.addScriptTag({ path: axePath });
  assert.deepEqual(
    await page.evaluate(async () => {
      const { violations } = await window.axe.run({
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      });
      return violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)]);
    }),
    [],
  );
}
const overflow = (page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

describe("signed out", { concurrency: 3 }, () => {
  // What the browser itself reports, which is what the page has to follow.
  // Playwright's "no-preference" only removes its override: Chrome then reports
  // the host scheme, Light on a light desktop and Dark on a dark one.
  const reported = (page) =>
    page.evaluate(() => ({
      light: window.matchMedia("(prefers-color-scheme: light)").matches,
      dark: window.matchMedia("(prefers-color-scheme: dark)").matches,
    }));
  async function firstVisit(page, context, scheme) {
    const label = JSON.stringify(scheme);
    assert.equal(
      await background(page),
      scheme.dark ? navy : white,
      `follows the reported preference ${label}`,
    );
    assert.equal(await page.locator("html").getAttribute("data-theme"), null);
    assert.equal(await stored(context, "theme"), undefined);
    assert.equal(await page.locator("html").getAttribute("lang"), "pt-BR");
  }

  test("first visit follows a reported Light or Dark preference and its changes", async () => {
    for (const colorScheme of ["light", "dark"])
      await withLogin({ colorScheme }, async (page, context) => {
        const scheme = await reported(page);
        assert.deepEqual(scheme, {
          light: colorScheme === "light",
          dark: colorScheme === "dark",
        });
        await firstVisit(page, context, scheme);
      });
    await withLogin({ colorScheme: "light" }, async (page) => {
      for (const [colorScheme, expected] of [
        ["dark", navy],
        ["light", white],
      ]) {
        await page.emulateMedia({ colorScheme });
        assert.equal((await reported(page))[colorScheme], true);
        assert.equal(await background(page), expected, "live " + colorScheme);
      }
    });
  });

  test("without an emulated scheme the page follows whatever the host reports", async () => {
    await withLogin({ colorScheme: "no-preference" }, async (page, context) => {
      const scheme = await reported(page);
      console.log("Host scheme", JSON.stringify(scheme));
      await firstVisit(page, context, scheme);
    });
    // A dark host, on any machine: the case that Windows Chrome exposed.
    const host = await chromium.launch({
      channel: "chrome",
      args: ["--force-dark-mode"],
    });
    try {
      const context = await host.newContext({ colorScheme: "no-preference" });
      const page = await context.newPage();
      await page.goto(app.url + "/login");
      const scheme = await reported(page);
      assert.deepEqual(scheme, { light: false, dark: true });
      await firstVisit(page, context, scheme);
    } finally {
      await host.close();
    }
  });

  test("an engine without the preference query falls back to light", async () => {
    // Every scheme the host could report gives light once the query is unknown.
    for (const colorScheme of ["light", "dark", "no-preference"])
      await withContext({ colorScheme }, async (context) => {
        let rewritten = 0;
        await context.route("**/*.css", async (route) => {
          const response = await route.fetch();
          const css = await response.text();
          if (css.includes("prefers-color-scheme")) rewritten++;
          await route.fulfill({
            response,
            body: css.replaceAll("prefers-color-scheme", "x-unsupported"),
          });
        });
        const page = await context.newPage();
        await page.goto(app.url + "/login");
        assert.ok(rewritten > 0, "the served CSS uses the query");
        assert.equal(
          await page.evaluate(
            () => window.matchMedia("(x-unsupported: dark)").matches,
          ),
          false,
        );
        assert.equal(await background(page), white, colorScheme);
      });
  });

  test("a saved choice wins over the system from the first frame", async () => {
    for (const [theme, colorScheme, expected] of [
      ["dark", "light", navy],
      ["light", "dark", white],
      ["system", "dark", navy],
      ["system", "light", white],
    ])
      await withContext({ colorScheme }, async (context) => {
        await saved(context, { theme, locale: "en" });
        const page = await context.newPage();
        await page.addInitScript(() => {
          window.paints = new Set();
          const sample = () => {
            if (document.body)
              window.paints.add(getComputedStyle(document.body).backgroundColor);
            window.requestAnimationFrame(sample);
          };
          sample();
        });
        const reply = await page.goto(app.url + "/login");
        const html = await reply.text();
        const scheme = theme === "system" ? "light dark" : theme;
        assert.ok(
          html.includes(`<meta name="color-scheme" content="${scheme}"/>`),
          theme,
        );
        assert.equal(
          /<html[^>]*data-theme="(\w+)"/u.exec(html)?.[1],
          theme === "system" ? undefined : theme,
        );
        await page.waitForLoadState("networkidle");
        assert.deepEqual(
          await page.evaluate(() => [...window.paints]),
          [expected],
          `${theme} on ${colorScheme}: one background, no flash`,
        );
        // Switching language leaves the saved appearance alone.
        await button(page, toPortuguese).click();
        await until(page, "pt-BR");
        assert.equal(await background(page), expected);
        assert.equal(await stored(context, "theme"), theme);
      });
  });

  test("mark left, one flag at the far right, no theme control, at every width and text size", async () => {
    for (const [viewport, text] of [
      [{ width: 320, height: 720 }, 100],
      [{ width: 320, height: 720 }, 200],
      [phone, 100],
      [phone, 200],
      [{ width: 720, height: 450 }, 100], // 1440 × 900 at 200% browser zoom
      [{ width: 1440, height: 900 }, 100],
    ])
      for (const [locale, name, theme] of [
        ["pt-BR", toEnglish, "light"],
        ["en", toPortuguese, "dark"],
      ])
        await withContext({ viewport, reducedMotion: "reduce" }, async (context) => {
          await saved(context, { locale, theme });
          const page = await context.newPage();
          await page.goto(app.url + "/login");
          await page.evaluate((size) => {
            document.documentElement.style.fontSize = size + "%";
          }, text);
          const label = [viewport.width, text, locale].join(" ");
          const header = page.locator(".entry-header");
          assert.equal(await header.locator("button, a, select, input").count(), 1, label);
          assert.equal(
            await page.locator('select, input[type="radio"], [name="theme"]').count(),
            0,
            label,
          );
          const toggle = await button(page, name).boundingBox();
          const flag = await page.locator(".flag").boundingBox();
          const mark = await page.locator(".brand-mark").boundingBox();
          const edge = await header.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const css = getComputedStyle(el);
            return [
              box.left + parseFloat(css.paddingLeft),
              box.right - parseFloat(css.paddingRight),
            ];
          });
          assert.ok(toggle.width >= 44 && toggle.height >= 44, label);
          assert.ok(toggle.x + toggle.width <= viewport.width, label);
          assert.ok(Math.abs(mark.x - edge[0]) <= 1, label + " mark");
          assert.ok(Math.abs(flag.x + flag.width - edge[1]) <= 1, label + " flag");
          assert.ok(
            Math.abs(flag.y + flag.height / 2 - mark.y - mark.height / 2) <= 1,
            label + " shared row",
          );
          assert.equal(
            await page.locator(".flag").getAttribute("data-flag"),
            locale === "en" ? "us" : "br",
          );
          assert.equal(await overflow(page), 0, label);
          await audit(page);
          await snap(page, `login-${viewport.width}-text-${text}-${theme}-${locale}`);
        });
  });

  test("keyboard and touch toggle the language, keep focus and persist", async () => {
    await withLogin({ hasTouch: true }, async (page, context) => {
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      const focused = () =>
        page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
      assert.equal(await focused(), toEnglish);
      assert.equal(
        await page.evaluate(
          () => getComputedStyle(document.activeElement).outlineStyle,
        ),
        "solid",
      );
      await snap(page, "login-flag-focus");
      await page.keyboard.press("Enter");
      await until(page, "en");
      await eventually(focused, toPortuguese);
      await page.getByRole("heading", { name: "Sign in to CubeCore" }).waitFor();
      await page.keyboard.press("Space");
      await until(page, "pt-BR");
      await eventually(focused, toEnglish);
      await button(page, toEnglish).tap();
      await until(page, "en");
      assert.equal(await stored(context, "locale"), "en");
      await page.reload();
      await button(page, toPortuguese).waitFor();
    });
  });

  test("a filled form and its error survive the switch, and a failed switch is recoverable", async () => {
    await withLogin({}, async (page, context) => {
      await context.route("**/auth/recovery", (route) =>
        route.fulfill({
          status: 503,
          json: { errors: [{ extensions: { code: "UNAVAILABLE" } }] },
        }),
      );
      await button(page, "Recupere sua senha").click();
      const email = page.locator('input[name="email"]');
      await email.fill("ada@cubecore.example");
      await page.locator("form button[type=submit]").last().click();
      const alert = page.locator(".entry-login [role=alert]");
      const portuguese = await alert.textContent();
      await button(page, toEnglish).click();
      await until(page, "en");
      assert.equal(await email.inputValue(), "ada@cubecore.example");
      await page.getByRole("heading", { name: /Recover/u }).waitFor();
      await alert.waitFor();
      assert.notEqual(await alert.textContent(), portuguese);

      const refuse = (route) =>
        route.request().method() === "POST" ? route.abort() : route.fallback();
      await context.route("**/login", refuse);
      await button(page, toPortuguese).click();
      await page.getByText("Could not change the language. Try again.").waitFor();
      assert.equal(await email.inputValue(), "ada@cubecore.example");
      assert.equal(await page.locator("html").getAttribute("lang"), "en");
      assert.equal(await overflow(page), 0);
      await snap(page, "login-language-error");
      await context.unroute("**/login", refuse);
      await button(page, toPortuguese).click();
      await until(page, "pt-BR");
      assert.equal(await page.locator(".language-error").count(), 0);
      assert.equal(await email.inputValue(), "ada@cubecore.example");
    });
  });

  // The clock is stepped by hand, so results do not depend on machine speed.
  async function withCube(run) {
    await withContext({}, async (context) => {
      const page = await context.newPage();
      await page.clock.install({ time: new Date("2026-12-22T12:00:00Z") });
      await page.clock.pauseAt(new Date("2026-12-22T12:00:01Z"));
      await page.goto(app.url + "/login");
      const rig = page.locator(".login-cube-rig");
      for (let index = 0; index < 100 && !(await rig.count()); index++) {
        await setTimeout(20);
        await page.clock.runFor(1);
      }
      await run(page, () =>
        page.evaluate(() => {
          const matrix = (el) =>
            el.style.transform.slice(9, -1).split(",").map(Number);
          const whole = (n) => Math.abs(n - Math.round(n)) < 1e-6;
          const pieces = [
            ...document.querySelectorAll(".login-cube-rig > *"),
          ].map(matrix);
          const view = matrix(document.querySelector(".login-cube-rig"));
          return {
            state: document.querySelector(".login-artwork").dataset.state,
            turning: pieces.some((m) => ![0, 1, 2, 4, 5, 6, 8, 9, 10].every((i) => whole(m[i]))),
            solved: pieces.every((m) =>
              [0, 5, 10].every((i) => Math.abs(m[i] - 1) < 1e-6),
            ),
            rig: view.join(),
            all: JSON.stringify([view, pieces]),
          };
        }),
      );
    });
  }

  test("the cube plays 14 valid turns near 3 TPS once and rests solved within 5 s", async () => {
    await withCube(async (page, look) => {
      const start = await look();
      assert.equal(start.solved, true);
      let turns = 0;
      let turning = false;
      let unsolved = false;
      let elapsed = 0;
      let firstTurn;
      let lastTurn;
      const yaws = new Set();
      let now = start;
      while (now.state !== "resting" && elapsed < 6000) {
        await page.clock.runFor(20);
        elapsed += 20;
        now = await look();
        if (now.turning && !turning) turns++;
        if (now.turning) {
          firstTurn ??= elapsed;
          lastTurn = elapsed;
        } else if (!now.solved) unsolved = true;
        turning = now.turning;
        yaws.add(now.rig);
      }
      assert.ok(elapsed <= 5000, `rested after ${elapsed} ms`);
      assert.equal(turns, 14);
      const tps = (turns * 1000) / (lastTurn - firstTurn);
      assert.ok(tps > 2.7 && tps < 3.5, `${tps} turns per second`);
      assert.ok(unsolved && now.solved, "scrambles, then returns to solved");
      assert.ok(yaws.size > 100, "the camera turns about Y throughout");
      console.log("Cube", JSON.stringify({ elapsed, turns, tps }));

      const rest = now.all;
      await page.clock.runFor(10_000);
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.clock.runFor(500);
      await page.evaluate(() => window.scrollTo(0, 0));
      await button(page, toEnglish).click();
      for (let index = 0; index < 50; index++) {
        await page.clock.runFor(100);
        if ((await page.locator("html").getAttribute("lang")) === "en") break;
        await setTimeout(20);
      }
      await page.clock.runFor(5000);
      assert.equal((await look()).all, rest, "no loop and no restart");
      assert.equal(
        await page.locator(".login-artwork button, .login-artwork [tabindex]").count(),
        0,
      );
    });
  });

  test("the cube waits in a hidden tab and continues, and reduced motion restores the poster", async () => {
    await withCube(async (page, look) => {
      const hide = (hidden) =>
        page.evaluate((value) => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value,
          });
          document.dispatchEvent(new Event("visibilitychange"));
        }, hidden);
      await page.clock.runFor(1000);
      await hide(true);
      const held = (await look()).all;
      await page.clock.runFor(3000);
      assert.equal((await look()).all, held);
      await hide(false);
      await page.clock.runFor(100);
      const resumed = await look();
      assert.notEqual(resumed.all, held);
      assert.equal(resumed.state, "playing");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.locator('.login-artwork[data-state="poster"]').waitFor();
      assert.equal(await page.locator(".login-cube-rig").count(), 0);
    });
  });

  test("a renderer that cannot load leaves the poster and a working form", async () => {
    const chunks = join(web, ".next/static/chunks");
    const names = [];
    for (const name of await readdir(chunks))
      if (
        name.endsWith(".js") &&
        (await readFile(join(chunks, name), "utf8")).includes("login-cube-rig")
      )
        names.push(name);
    assert.equal(names.length, 1);
    await withContext({}, async (context) => {
      let refused = 0;
      await context.route("**/" + names[0], (route) => {
        refused++;
        return route.abort();
      });
      const page = await context.newPage();
      await page.goto(app.url + "/login", { waitUntil: "networkidle" });
      assert.ok(refused > 0);
      const artwork = page.locator(".login-artwork");
      assert.equal(await artwork.getAttribute("data-state"), "poster");
      assert.match(
        await artwork.evaluate((el) => getComputedStyle(el).backgroundImage),
        /cube-turn\.webp/u,
      );
      await button(page, "Recupere sua senha").click();
      await page.getByLabel("Endereço de e-mail").fill("ada@cubecore.example");
    });
  });
});

async function withTraining(options, run, url = app.url) {
  await withContext(options, async (context) => {
    await identityFixture(context, url);
    await saved(context, { locale: "en" });
    const page = await context.newPage();
    await page.goto(url + "/training");
    await button(page, "Settings").waitFor();
    await run(page, context);
  });
}
// Records every background and language shown, from before the first frame.
const samplePaints = (page) =>
  page.addInitScript(() => {
    window.paints = [];
    const sample = () => {
      if (document.body) {
        const { backgroundColor: color } = getComputedStyle(document.body);
        const { lang } = document.documentElement;
        const last = window.paints.at(-1);
        if (last?.color !== color || last.lang !== lang)
          window.paints.push({ color, lang, at: Math.round(performance.now()) });
      }
      window.requestAnimationFrame(sample);
    };
    sample();
  });
const pending = async (context) => [
  await newest(context, "cc-pending-theme"),
  await newest(context, "cc-pending-locale"),
];
const none = [undefined, undefined];
async function openShell(context) {
  await context.setOffline(true);
  const page = await context.newPage();
  const launch = await page.goto(app.url + "/training");
  assert.equal(launch.fromServiceWorker(), true);
  await page.locator(".settings-trigger").click();
  return page;
}
const choose = (page, index) =>
  page
    .locator(".settings-panel fieldset")
    .first()
    .locator("span")
    .nth(["system", "light", "dark"].indexOf(index))
    .click();
async function enroll(page) {
  await button(page, "Enable offline training").click();
  await page.getByText("Available offline", { exact: true }).waitFor();
}

describe("signed in", { concurrency: 3 }, () => {
  const ready = (page) =>
    page.waitForFunction(() =>
      /^[UDFBRL](?:2|')? /u.test(
        document.querySelector(".training-scramble p")?.textContent ?? "",
      ),
    );

  test("Settings offers System, Light and Dark, applies at once and persists", async () => {
    await withTraining({ colorScheme: "dark" }, async (page, context) => {
      assert.equal(await page.locator('.entry-header [role="radio"]').count(), 0);
      const trigger = button(page, "Settings");
      await trigger.press("Enter");
      const panel = page.getByRole("dialog", { name: "Settings" });
      const appearance = panel.getByRole("group", { name: "Appearance" });
      assert.deepEqual(await appearance.locator("label").allInnerTexts(), [
        "System",
        "Light",
        "Dark",
      ]);
      const radio = (name) => appearance.getByRole("radio", { name });
      assert.ok(await radio("System").isChecked());
      await audit(page);
      await page.keyboard.press("Tab");
      await page.keyboard.press("ArrowRight");
      assert.ok(await radio("Light").isChecked());
      assert.equal(await background(page), white);
      const theme = () => stored(context, "theme");
      await eventually(theme, "light");
      await page.keyboard.press("Escape");
      assert.equal(await panel.isVisible(), false);
      assert.equal(
        await trigger.evaluate((el) => el === document.activeElement),
        true,
      );
      await page.reload();
      assert.equal(await background(page), white);
      const login = await context.newPage();
      await login.goto(app.url + "/login");
      assert.equal(await background(login), white, "the sign-in page follows");
      await login.close();

      await trigger.click();
      await appearance.getByText("System", { exact: true }).click();
      assert.equal(await background(page), navy);
      await eventually(theme, "system");
      await page.emulateMedia({ colorScheme: "light" });
      assert.equal(await background(page), white);
      await panel.getByText("Português").click();
      await page.getByRole("dialog", { name: "Configurações" }).waitFor();
      await eventually(() => stored(context, "locale"), "pt-BR");
      const record = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("cubecore-offline-preferences")),
      );
      assert.deepEqual([record.locale, record.theme], ["pt-BR", "system"]);
      await button(page, "Fechar").click();
      assert.equal(await page.getByRole("dialog").count(), 0);
    });
  });

  test("the panel fits every width in both themes and languages", async () => {
    await withTraining({}, async (page) => {
      await button(page, "Settings").click();
      const panel = page.locator(".settings-panel");
      for (const language of ["English", "Português"])
        for (const index of [1, 2]) {
          await panel.getByText(language).click();
          await until(page, language === "English" ? "en" : "pt-BR");
          await panel.locator("fieldset").first().locator("span").nth(index).click();
          const scheme = index === 1 ? "light" : "dark";
          for (const [width, height, text] of [
            [320, 720, 100],
            [320, 720, 200],
            [390, 844, 100],
            [1440, 900, 100],
          ]) {
            await page.setViewportSize({ width, height });
            await page.evaluate((size) => {
              document.documentElement.style.fontSize = size + "%";
            }, text);
            const box = await panel.boundingBox();
            const label = [language, scheme, width, text].join(" ");
            assert.ok(box.x >= 0 && box.x + box.width <= width, label);
            assert.ok(box.y >= 0 && box.y + box.height <= height, label);
            assert.equal(
              await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
              0,
              label,
            );
            assert.equal(await overflow(page), 0, label);
            for (const option of await panel.locator("label").all()) {
              const target = await option.boundingBox();
              assert.ok(target.width >= 44 && target.height >= 44, label);
            }
            if ((language === "English") === (index === 2))
              await snap(page, `settings-${width}-text-${text}-${scheme}`);
          }
          await page.evaluate(() => {
            document.documentElement.style.fontSize = "";
          });
        }
      await audit(page);
      await page.setViewportSize(phone);
      await page.keyboard.press("Escape");
      await snap(page, "training-header-390-dark-pt-BR");
    });
  });

  test("Settings cannot start, cover or survive a timed attempt", async () => {
    await withTraining({}, async (page) => {
      await ready(page);
      const trigger = button(page, "Settings");
      const pad = page.locator("[data-timer-pad]");
      const phase = () => pad.getAttribute("data-phase");
      const panel = page.locator(".settings-panel");
      const hold = async () => {
        await page.keyboard.down("Space");
        await setTimeout(340);
        await page.keyboard.up("Space");
      };
      await trigger.click();
      await hold(); // Focus is on the heading, not on a control.
      assert.equal(await phase(), "ready");
      assert.equal(await panel.isVisible(), true);
      await page.keyboard.press("Escape");

      await pad.focus();
      await page.keyboard.press("Space");
      await page.locator('[data-timer-pad][data-phase="inspection"]').waitFor();
      assert.equal(await trigger.isVisible(), false);
      await page.keyboard.press("Tab");
      assert.ok(await pad.evaluate((el) => el === document.activeElement));
      await page.keyboard.press("Escape");
      await page.locator('[data-timer-pad][data-phase="ready"]').waitFor();
      await trigger.waitFor();

      // Opened while Space is already down: inspection takes over the screen.
      await ready(page);
      await pad.focus();
      await page.keyboard.down("Space");
      await trigger.click();
      await page.keyboard.up("Space");
      await eventually(phase, "inspection");
      await eventually(() => panel.evaluate((el) => el.open), false);
      await page.keyboard.press("Escape");
      await page.locator('[data-timer-pad][data-phase="ready"]').waitFor();
    });
  });

  for (const delay of [0, 1000])
    test(`first online frame after an offline theme choice, scripts delayed ${delay} ms`, async () => {
      await withTraining({ colorScheme: "light" }, async (first, context) => {
        await enroll(first);
        await first.close();
        const slow = async (route) => {
          await setTimeout(delay);
          await route.continue();
        };
        const report = [];
        for (const [before, choice, colorScheme, expected] of [
          [undefined, "dark", "light", navy],
          ["dark", "light", "light", white],
          ["dark", "system", "light", white],
          ["light", "system", "dark", navy],
        ]) {
          const label = `${before ?? "unset"} to ${choice} on ${colorScheme}`;
          await context.clearCookies({ name: /^cc-(?!locale)/u });
          if (before) await saved(context, { theme: before });
          // An online visit leaves the device on the stored preference.
          const online = await context.newPage();
          await online.goto(app.url + "/training");
          await online.evaluate(() => localStorage.clear());
          await online.reload();
          await online.locator(".settings-trigger").waitFor();
          await online.close();
          const page = await openShell(context);
          await page.emulateMedia({ colorScheme });
          await choose(page, choice);
          assert.equal(await background(page), expected, label + " offline");
          assert.equal(await stored(context, "theme"), before, label);

          await samplePaints(page);
          if (delay) await context.route("**/_next/static/**/*.js", slow);
          await context.setOffline(false);
          const reply = await page.goto(app.url + "/training", {
            waitUntil: "commit",
          });
          if (delay) {
            await page.waitForFunction(() => window.paints.length);
            await page.waitForSelector(".entry-main [role=status]");
            assert.equal(await page.locator(".settings-trigger").count(), 0);
            await snap(page, `first-frame-${choice}-on-${colorScheme}`);
          }
          await page.locator(".settings-trigger").waitFor();
          await eventually(
            () => stored(context, "theme"),
            choice,
          );
          await setTimeout(150);
          const paints = await page.evaluate(() => window.paints);
          report.push({ label, delay, paints });
          console.log("First paint", JSON.stringify(report.at(-1)));
          assert.deepEqual(
            paints.map(({ color }) => color),
            [expected],
            label + ": one color from the first frame",
          );
          assert.equal(
            /<html[^>]*data-theme="(\w+)"/u.exec(await reply.text())?.[1],
            choice === "system" ? undefined : choice,
            label + ": carried by the HTML itself",
          );
          assert.deepEqual(await pending(context), none, label);
          if (delay) await context.unroute("**/_next/static/**/*.js", slow);
          await page.close();
        }
      });
    });

  test("a choice made offline survives failed saves and reaches the server once", async () => {
    await withTraining({ colorScheme: "light" }, async (page, context) => {
      await enroll(page);
      await context.setOffline(true);
      // The online page keeps a choice it cannot save, and retries on return.
      await button(page, "Settings").click();
      await choose(page, "dark");
      assert.equal(await background(page), navy);
      assert.deepEqual(await pending(context), ["dark", undefined]);
      await context.setOffline(false);
      await eventually(() => stored(context, "theme"), "dark");
      assert.deepEqual(await pending(context), none);
      await page.close();

      const shell = await openShell(context);
      assert.equal(await background(shell), navy);
      await choose(shell, "light");
      await shell.locator(".settings-panel").getByText("Português").click();
      await button(shell, "Fechar").waitFor();
      assert.deepEqual(await pending(context), ["light", "pt-BR"]);

      let refused = 0;
      const refuse = (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        refused++;
        return route.abort();
      };
      await context.route("**/training", refuse);
      await context.setOffline(false);
      for (let visit = 1; visit <= 2; visit++) {
        await shell.goto(app.url + "/training");
        await button(shell, "Configurações").waitFor();
        await eventually(async () => refused, visit);
        assert.equal(await background(shell), white);
        assert.deepEqual(await pending(context), ["light", "pt-BR"]);
        assert.equal(await stored(context, "theme"), "dark");
      }
      // The sign-in page honors the choice before any save succeeds.
      const login = await context.newPage();
      await login.goto(app.url + "/login");
      assert.equal(await background(login), white);
      assert.equal(await login.locator("html").getAttribute("lang"), "pt-BR");
      await login.close();

      await context.unroute("**/training", refuse);
      await shell.reload();
      await eventually(() => stored(context, "theme"), "light");
      assert.equal(await stored(context, "locale"), "pt-BR");
      await eventually(async () => (await pending(context)).join(), ",");
    });
  });

  test("the newest choice wins over an older pending one", async () => {
    await withTraining({ colorScheme: "light" }, async (page, context) => {
      await enroll(page);
      await page.close();
      const shell = await openShell(context);
      await choose(shell, "dark");
      await shell.locator(".settings-panel").getByText("Português").click();
      await button(shell, "Fechar").waitFor();
      await context.setOffline(false);
      // Changed again on the sign-in page before the Timer opens online.
      await shell.goto(app.url + "/login");
      assert.equal(await background(shell), navy);
      await button(shell, toEnglish).click();
      await until(shell, "en");
      assert.deepEqual(await pending(context), ["dark", undefined]);
      await shell.goto(app.url + "/training");
      await button(shell, "Settings").waitFor();
      await eventually(() => stored(context, "theme"), "dark");
      assert.equal(await stored(context, "locale"), "en");
      assert.equal(await shell.locator("html").getAttribute("lang"), "en");

      // A second choice while the first is still being saved.
      const held = [];
      const hold = (route) =>
        route.request().method() === "POST"
          ? void held.push(route)
          : route.fallback();
      await context.route("**/training", hold);
      await button(shell, "Settings").click();
      await choose(shell, "light");
      await eventually(async () => held.length, 1);
      await choose(shell, "system");
      await held[0].continue();
      await eventually(async () => held.length, 2);
      assert.equal(await stored(context, "theme"), "light");
      await eventually(async () => (await pending(context))[0], "system");
      await held[1].continue();
      await eventually(() => stored(context, "theme"), "system");
      assert.deepEqual(await pending(context), none);
      assert.equal(await background(shell), white);
      await context.unroute("**/training", hold);
    });
  });
});

// Serial, because each case depends on the order in which replies arrive.
describe("two tabs", { concurrency: 1 }, () => {
  let proxy;
  before(async () => {
    proxy = await preferenceProxy(app.url);
  });
  after(() => proxy?.close());

  const withTabs = (run) =>
    withTraining(
      { colorScheme: "light" },
      async (first, context) => {
        proxy.clear();
        await saved(context, { theme: "light" });
        await first.reload();
        const second = await context.newPage();
        await second.goto(proxy.url + "/training");
        for (const page of [first, second])
          await button(page, "Settings").click();
        await run(first, second, context);
      },
      proxy.url,
    );
  const speak = (page, name) =>
    page.locator(".settings-panel").getByText(name, { exact: true }).click();
  // Released headers are in the jar once a later exchange has completed.
  const settle = async (page) => {
    await page.evaluate(() => fetch("/icon.svg").then((reply) => reply.text()));
    await setTimeout(150);
  };

  /** The next page must be right in its HTML and from its first frame. */
  async function nextVisit(
    context,
    { theme, color, lang = "en", path = "/training" },
    label,
  ) {
    for (const delay of [0, 1000]) {
      const page = await context.newPage();
      const slow = async (route) => {
        await setTimeout(delay);
        await route.continue();
      };
      if (delay) await page.route("**/_next/static/**/*.js", slow);
      await samplePaints(page);
      const reply = await page.goto(proxy.url + path);
      const html = await reply.text();
      const root = /<html[^>]*>/u.exec(html)[0];
      const name = `${label}, ${path}, scripts +${delay} ms`;
      assert.equal(
        /data-theme="(\w+)"/u.exec(root)?.[1] ?? "system",
        theme,
        name + ": HTML theme",
      );
      assert.equal(/lang="([\w-]+)"/u.exec(root)[1], lang, name + ": HTML lang");
      assert.match(
        html,
        new RegExp(
          `name="color-scheme" content="${theme === "system" ? "light dark" : theme}"`,
          "u",
        ),
      );
      if (path === "/login")
        await page
          .getByRole("heading", {
            name: lang === "en" ? "Sign in to CubeCore" : "Entre no CubeCore",
          })
          .waitFor();
      else await page.locator(".settings-trigger").waitFor();
      if (delay && path === "/login") await setTimeout(delay);
      await setTimeout(150);
      const paints = await page.evaluate(() => window.paints);
      console.log("Next visit", JSON.stringify({ name, paints }));
      assert.deepEqual(
        paints.map((paint) => [paint.color, paint.lang]),
        [[color, lang]],
        name + ": one color and language from the first frame",
      );
      await page.close();
    }
  }

  for (const hold of ["response", "request"])
    for (const status of [503, 200])
      test(`an older save held at its ${hold} cannot undo a newer choice answered ${status}`, async () => {
        await withTabs(async (first, second, context) => {
          const older = proxy.next({ hold });
          await choose(first, "dark");
          await older.arrived();
          if (hold === "response")
            assert.match((await older.answered()).join("\n"), /=dark;/u);
          const newer = proxy.next(status === 503 ? { status } : {});
          await choose(second, "system");
          await newer.arrived();
          if (status === 200)
            await eventually(() => stored(context, "theme"), "system");
          await settle(second);
          const waiting = status === 503 ? "system" : undefined;
          assert.equal((await pending(context))[0], waiting);

          older.release();
          assert.match((await older.answered()).join("\n"), /=dark;/u);
          await settle(first);
          assert.equal((await pending(context))[0], waiting, "still pending");
          if (status === 200)
            assert.equal(await stored(context, "theme"), "system");
          // A waiting choice also outlives one more failed save, then is stored.
          if (status === 503) proxy.next({ status });
          await nextVisit(context, { theme: "system", color: white }, "next");
          await eventually(() => stored(context, "theme"), "system");
          await eventually(async () => (await pending(context)).join(), ",");
        });
      });

  test("a choice outlives the tab that made it, and a closed tab changes nothing", async () => {
    await withTabs(async (first, second, context) => {
      const lost = proxy.next({ hold: "request" });
      await choose(first, "dark");
      await lost.arrived();
      await first.close();
      assert.equal((await pending(context))[0], "dark");
      const retry = proxy.next({ hold: "response" });
      const page = await context.newPage();
      const reply = await page.goto(proxy.url + "/training");
      assert.match(await reply.text(), /<html[^>]*data-theme="dark"/u);
      assert.match((await retry.answered()).join("\n"), /=dark;/u);
      assert.equal((await pending(context))[0], "dark", "until confirmed");

      await choose(second, "system");
      await eventually(() => stored(context, "theme"), "system");
      await page.close();
      lost.release();
      retry.release();
      await settle(second);
      assert.equal(await stored(context, "theme"), "system");
      await nextVisit(context, { theme: "system", color: white }, "closed tab");
    });
  });

  test("language and appearance saved from two tabs keep each other", async () => {
    await withTabs(async (first, second, context) => {
      for (const [theme, language, lang] of [
        ["dark", "Português", "pt-BR"],
        ["light", "English", "en"],
      ]) {
        const held = proxy.next({ hold: "response" });
        await choose(first, theme);
        await held.answered();
        const refused = proxy.next({ status: 503 });
        await speak(second, language);
        await refused.arrived();
        await until(second, lang);
        await settle(second);
        assert.deepEqual(await pending(context), [theme, lang]);
        held.release();
        await eventually(async () => (await pending(context))[0], undefined);
        assert.deepEqual(await pending(context), [undefined, lang]);
        assert.equal(await stored(context, "theme"), theme);
        const color = theme === "dark" ? navy : white;
        await nextVisit(context, { theme, color, lang }, "both");
        await eventually(() => stored(context, "locale"), lang);
        // The offline Timer starts from the same two choices.
        const { theme: offlineTheme, locale } = await second.evaluate(() =>
          JSON.parse(localStorage.getItem("cubecore-offline-preferences")),
        );
        assert.deepEqual([offlineTheme, locale], [theme, lang]);
      }
    });
  });

  const offlineRecord = (page) =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("cubecore-offline-preferences")),
    );
  // The later choice reads the same instant with a lower offset, or a clock
  // that went back. Neither may make it look older than the earlier choice.
  const clocks = {
    "a running clock": async () => {},
    "a tied clock": async (earlier, later) => {
      const now = Date.now();
      for (const [page, offset] of [
        [earlier, 0.9],
        [later, 0.1],
      ])
        await page.evaluate(
          ([now, offset]) => {
            Date.now = () => now;
            Math.random = () => offset;
          },
          [now, offset],
        );
    },
    "a clock set back": (_earlier, later) =>
      later.evaluate(() => {
        const { now } = Date;
        Date.now = () => now() - 120_000;
      }),
  };

  for (const [clock, set] of Object.entries(clocks))
    for (const status of [200, 503])
      test(`a held language press on the sign-in page cannot undo Settings answered ${status}, ${clock}`, async () => {
        await withTabs(async (first, second, context) => {
          await saved(context, { locale: "pt-BR" });
          await first.goto(proxy.url + "/login");
          await set(first, second);
          const older = proxy.next({ hold: "response" });
          await button(first, toEnglish).click();
          assert.match((await older.answered()).join("\n"), /=en;/u);

          const newer = proxy.next(status === 503 ? { status } : {});
          await speak(second, "Português");
          await newer.arrived();
          const waiting = status === 503 ? "pt-BR" : undefined;
          if (status === 200)
            await eventually(() => stored(context, "locale"), "pt-BR");
          await settle(second);
          assert.equal((await pending(context))[1], waiting);

          older.release();
          await until(first, "en");
          await settle(first);
          const jar = await cookies(context);
          console.log("Jar", clock, status, JSON.stringify(jar));
          assert.equal((await pending(context))[1], waiting);
          if (status === 200)
            assert.equal(await stored(context, "locale"), "pt-BR");
          assert.equal((await offlineRecord(second)).locale, "pt-BR");
          const next = { theme: "light", color: white, lang: "pt-BR" };
          await nextVisit(context, { ...next, path: "/login" }, clock);
          await nextVisit(context, next, clock);
          await eventually(() => stored(context, "locale"), "pt-BR");
          await eventually(async () => (await pending(context)).join(), ",");
          assert.equal((await offlineRecord(second)).locale, "pt-BR");
        });
      });

  test("a refused language press on the sign-in page changes no preference", async () => {
    await withTabs(async (first, second, context) => {
      await first.goto(proxy.url + "/login");
      await button(first, "Recover your password").click();
      const email = first.locator('input[name="email"]');
      await email.fill("ada@cubecore.example");
      const before = [await cookies(context), await offlineRecord(second)];
      proxy.next({ status: 503 });
      await button(first, toPortuguese).click();
      await first
        .getByText("Could not change the language. Try again.")
        .waitFor();
      assert.equal(await first.locator("html").getAttribute("lang"), "en");
      assert.equal(await email.inputValue(), "ada@cubecore.example");
      const record = await offlineRecord(second);
      assert.deepEqual(
        [await cookies(context), record.locale, record.theme, record.versions],
        [before[0], before[1].locale, before[1].theme, before[1].versions],
      );
      // The version it reserved does not get in the way of the next choice.
      await button(first, toPortuguese).click();
      await until(first, "pt-BR");
      await eventually(() => stored(context, "locale"), "pt-BR");
      assert.equal(await email.inputValue(), "ada@cubecore.example");
      await speak(second, "Português");
      await speak(second, "English");
      await eventually(() => stored(context, "locale"), "en");
      assert.equal((await offlineRecord(second)).locale, "en");
    });
  });

  test("an older reply does not repaint the tab over its newer choice", async () => {
    await withTabs(async (first, _second, context) => {
      const older = proxy.next({ hold: "response" });
      const newer = proxy.next({ status: 503 });
      await choose(first, "dark");
      await older.answered();
      await choose(first, "light");
      await first.evaluate(() => {
        window.themes = [];
        new window.MutationObserver(() =>
          window.themes.push(document.documentElement.dataset.theme),
        ).observe(document.documentElement, { attributes: true });
      });
      older.release();
      await newer.arrived();
      await settle(first);
      assert.equal(await background(first), white);
      const themes = await first.evaluate(() => window.themes);
      assert.equal(themes.includes("dark"), false, "nor for one frame");
      assert.equal((await pending(context))[0], "light");
      assert.equal(await stored(context, "theme"), "dark");
      await nextVisit(context, { theme: "light", color: white }, "same tab");
    });
  });

  for (const [clock, set] of Object.entries(clocks).slice(1))
    test(`${clock} does not make a new choice in Settings look old`, async () => {
      await withTabs(async (first, second, context) => {
        await set(first, second);
        await choose(first, "dark");
        await eventually(() => stored(context, "theme"), "dark");
        await choose(second, "system");
        await eventually(() => stored(context, "theme"), "system");
        await nextVisit(context, { theme: "system", color: white }, clock);
      });
    });
});
