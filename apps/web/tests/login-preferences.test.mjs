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
  test("first visit follows the system, tracks changes and falls back to light", async () => {
    for (const [colorScheme, expected] of [
      ["light", white],
      ["dark", navy],
      ["no-preference", white],
    ])
      await withLogin({ colorScheme }, async (page, context) => {
        assert.equal(await background(page), expected, colorScheme);
        assert.equal(await page.locator("html").getAttribute("data-theme"), null);
        assert.equal((await cookies(context))["cc-theme"], undefined);
        assert.equal(await page.locator("html").getAttribute("lang"), "pt-BR");
      });
    await withLogin({ colorScheme: "light" }, async (page) => {
      for (const [colorScheme, expected] of [
        ["dark", navy],
        ["light", white],
      ]) {
        await page.emulateMedia({ colorScheme });
        assert.equal(await background(page), expected, "live " + colorScheme);
      }
    });
    // An engine without the media feature: the query never matches.
    await withContext({ colorScheme: "dark" }, async (context) => {
      await context.route("**/*.css", async (route) => {
        const response = await route.fetch();
        const css = await response.text();
        assert.match(css, /prefers-color-scheme/u);
        await route.fulfill({
          response,
          body: css.replaceAll("prefers-color-scheme", "x-unsupported"),
        });
      });
      const page = await context.newPage();
      await page.goto(app.url + "/login");
      assert.equal(await background(page), white, "no media feature");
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
        assert.equal((await cookies(context))["cc-theme"], theme);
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
      assert.equal((await cookies(context))["cc-locale"], "en");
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

describe("signed in", { concurrency: 3 }, () => {
  async function withTraining(options, run) {
    await withContext(options, async (context) => {
      await identityFixture(context, app.url);
      await saved(context, { locale: "en" });
      const page = await context.newPage();
      await page.goto(app.url + "/training");
      await button(page, "Settings").waitFor();
      await run(page, context);
    });
  }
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
      const theme = async () => (await cookies(context))["cc-theme"];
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
      await eventually(async () => (await cookies(context))["cc-locale"], "pt-BR");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("cubecore-offline-preferences")),
        '{"locale":"pt-BR","theme":"system"}',
      );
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

  test("a choice made offline applies there and reaches the server on return", async () => {
    await withTraining({ colorScheme: "light" }, async (page, context) => {
      await button(page, "Enable offline training").click();
      await page.getByText("Available offline", { exact: true }).waitFor();
      await context.setOffline(true);
      // The online page keeps a choice it cannot save.
      await button(page, "Settings").click();
      await page.locator(".settings-panel").getByText("Dark").click();
      assert.equal(await background(page), navy);
      const pending = (target) =>
        target.evaluate(
          () =>
            JSON.stringify(
              JSON.parse(localStorage.getItem("cubecore-offline-preferences"))
                .pending,
            ) ?? null,
        );
      assert.equal(await pending(page), '{"theme":"dark"}');
      await page.close();

      const offline = await context.newPage();
      const launch = await offline.goto(app.url + "/training");
      assert.equal(launch.fromServiceWorker(), true);
      await button(offline, "Settings").click();
      assert.equal(await background(offline), navy);
      await offline.locator(".settings-panel").getByText("Português").click();
      await button(offline, "Fechar").waitFor();
      assert.equal(await pending(offline), '{"locale":"pt-BR","theme":"dark"}');
      assert.equal((await cookies(context))["cc-theme"], undefined);

      await context.setOffline(false);
      await offline.reload();
      await eventually(async () => (await cookies(context))["cc-theme"], "dark");
      await eventually(async () => (await cookies(context))["cc-locale"], "pt-BR");
      await eventually(() => pending(offline), null);
      await button(offline, "Configurações").waitFor();
      await offline.reload();
      assert.equal(await offline.locator("html").getAttribute("data-theme"), "dark");
      assert.equal(await background(offline), navy);
    });
  });
});
