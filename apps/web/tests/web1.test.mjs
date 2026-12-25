/* global CSS, document, getComputedStyle, MediaRecorder, window */
import { Buffer } from "node:buffer";
import process from "node:process";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";

const [, , toolsDirectory, captureDirectory] = process.argv;
if (!toolsDirectory)
  throw new Error(
    "Pass the isolated browser tools directory. See apps/web/README.md.",
  );
const requireTools = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { build } = requireTools("esbuild");
const { chromium, devices } = requireTools("playwright");
const axePath = requireTools.resolve("axe-core/axe.min.js");
const web = fileURLToPath(new URL("..", import.meta.url));
const requireWeb = createRequire(join(web, "package.json"));
const host = "127.0.0.1";
const desktop = { viewport: { width: 1440, height: 900 } };
const phone = { ...devices["iPhone 13"], defaultBrowserType: undefined };
let browser;
let appServer;
let galleryServer;
let app;
let gallery;
let serverOutput = "";

function listen(server) {
  return new Promise((accept, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => accept(server.address().port));
  });
}

const publicFiles = {
  "/art/cube-banner.svg": ["art/cube-banner.svg", "image/svg+xml"],
  "/art/cube-turn.webp": ["art/cube-turn.webp", "image/webp"],
  "/three-faces.svg": ["three-faces.svg", "image/svg+xml"],
  "/fonts/inter-latin.woff2": ["fonts/inter-latin.woff2", "font/woff2"],
};

async function makeVideoFixture() {
  const page = await browser.newPage();
  try {
    return Buffer.from(
      await page.evaluate(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 96;
        canvas.height = 72;
        const graphics = canvas.getContext("2d");
        const stream = canvas.captureStream(20);
        const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
        const result = new Promise((resolveVideo) => {
          recorder.ondataavailable = async ({ data }) => {
            resolveVideo(Array.from(new Uint8Array(await data.arrayBuffer())));
          };
        });
        recorder.start();
        let frame = 0;
        const draw = setInterval(() => {
          graphics.fillStyle = "#163953";
          graphics.fillRect(0, 0, 96, 72);
          graphics.fillStyle = "#ffbe17";
          graphics.fillRect(20 + frame++, 24, 24, 24);
          if (frame === 20) {
            clearInterval(draw);
            recorder.stop();
          }
        }, 50);
        return result;
      }),
    );
  } finally {
    await page.close();
  }
}

before(async () => {
  const bundle = await build({
    absWorkingDir: web,
    entryPoints: ["tests/gallery.tsx"],
    outdir: "gallery",
    bundle: true,
    write: false,
    jsx: "automatic",
    external: ["/fonts/*", "/three-faces.svg", "/art/*"],
  });
  browser = await chromium.launch({ channel: "chrome" });
  const video = await makeVideoFixture();
  const reservation = createServer();
  const appPort = await listen(reservation);
  await new Promise((done) => reservation.close(done));
  app = `http://${host}:${appPort}`;
  appServer = spawn(
    process.execPath,
    [
      requireWeb.resolve("next/dist/bin/next"),
      "start",
      "--hostname",
      host,
      "--port",
      String(appPort),
    ],
    { cwd: web },
  );
  appServer.stdout.on("data", (data) => {
    serverOutput += data;
  });
  appServer.stderr.on("data", (data) => {
    serverOutput += data;
  });

  galleryServer = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const asset = bundle.outputFiles.find(
      ({ path }) => `/${basename(path)}` === url.pathname,
    );
    if (asset) {
      response.setHeader(
        "Content-Type",
        url.pathname.endsWith(".css") ? "text/css" : "text/javascript",
      );
      response.end(asset.contents);
    } else if (url.pathname === "/fixture.webm") {
      response.setHeader("Content-Type", "video/webm");
      response.end(video);
    } else if (publicFiles[url.pathname]) {
      const [filename, type] = publicFiles[url.pathname];
      response.setHeader("Content-Type", type);
      response.end(await readFile(join(web, "public", filename)));
    } else if (url.pathname === "/") {
      const lang = url.searchParams.get("lang") === "en" ? "en" : "pt-BR";
      const theme = url.searchParams.get("theme") === "dark" ? "dark" : "light";
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(`<!doctype html><html lang="${lang}" data-theme="${theme}"><head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
        <title>CubeCore</title><link rel="stylesheet" href="/gallery.css">
        </head><body><div id="root"></div><script src="/gallery.js"></script></body></html>`);
    } else {
      response.writeHead(404).end();
    }
  });
  gallery = `http://${host}:${await listen(galleryServer)}`;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (appServer.exitCode !== null) throw new Error(serverOutput);
    const response = await fetch(app).catch(() => null);
    if (response?.ok) return;
    await setTimeout(150);
  }
  throw new Error(`Next.js did not start.\n${serverOutput}`);
});

after(async () => {
  await browser?.close();
  galleryServer?.close();
  appServer?.kill();
});

async function withPage(options, run) {
  const page = await browser.newPage(options);
  try {
    await run(page);
  } finally {
    await page.context().close();
  }
}

async function checkAxe(page) {
  await page.waitForFunction(() => document.title.trim().length > 0);
  await page.addScriptTag({ path: axePath });
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
    });
    return result.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map(({ target }) => target),
    }));
  });
  assert.deepEqual(violations, []);
}

async function noHorizontalOverflow(page) {
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  );
}

async function save(page, name) {
  if (!captureDirectory) return;
  const path = resolve(captureDirectory, `${name}.png`);
  await mkdir(dirname(path), { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path, scale: "css", animations: "disabled" });
}

// Theme is chosen in Settings after sign-in. Here a saved choice is a cookie.
async function savePreferences(page, preferences) {
  await page.context().addCookies(
    Object.entries(preferences).map(([name, value]) => ({
      name: `cc-${name}`,
      value,
      url: app,
    })),
  );
}

async function switchLanguage(page, name, expected) {
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForFunction(
    (lang) => document.documentElement.lang === lang,
    expected,
  );
}

test("production denies anonymous, forged-cookie and preview routes", async () => {
  for (const route of [
    "/feed",
    "/profile/lu",
    "/posts/demo",
    "/tests/gallery",
    "/preview?enabled=1",
    "/feed",
    "/timer",
    "/draft",
    "/draft/1",
    "/practice/sune",
    "/requests",
    "/cube-stage",
    "/cube-player.js",
    "/preview.js",
    "/art/solve.webm",
  ]) {
    const response = await fetch(app + route, {
      redirect: "manual",
      headers: { cookie: "session=invalid; cc-theme=dark; cc-locale=en" },
    });
    assert.equal(response.status, 307, route);
    // A canonical profile returns after sign-in; nothing else carries over.
    assert.equal(
      response.headers.get("location"),
      route === "/profile/lu" ? "/login?returnTo=/profile/lu" : "/login",
      route,
    );
    assert.doesNotMatch(
      await response.text(),
      /Lu Martins|Synthetic data|fixture\.webm/,
    );
  }
  // Learn is a real page since WEB5-LEARN-A. Like /training, it keeps its
  // address and asks for a sign-in itself, so its shell must hold no content.
  const learn = await fetch(app + "/learn", {
    redirect: "manual",
    headers: { cookie: "session=invalid; cc-theme=dark; cc-locale=en" },
  });
  assert.equal(learn.status, 200);
  const shell = await learn.text();
  assert.match(shell, /Checking access to Learn/);
  assert.doesNotMatch(shell, /learn-tabs|learn-card|learn-case|Lu Martins/);
  await withPage(desktop, async (page) => {
    await page.goto(app + "/posts/demo");
    await page.waitForURL("**/login");
    await page.getByRole("heading", { name: "Entre no CubeCore" }).waitFor();
    assert.equal(await page.getByRole("article").count(), 0);
  });
});

test("entry preferences, labels, keyboard focus and disabled credentials", async () => {
  await withPage({ ...desktop, colorScheme: "dark" }, async (page) => {
    await page.goto(app);
    assert.equal(
      await page
        .locator("html")
        .evaluate((root) => getComputedStyle(root).colorScheme),
      "light dark",
    );
    await page.keyboard.press("Tab");
    assert.equal(
      await page.locator(":focus").textContent(),
      "Pular para o conteúdo",
    );
    await page.keyboard.press("Tab");
    assert.equal(
      await page.locator(":focus").getAttribute("aria-label"),
      "Mudar idioma para inglês",
    );
    assert.equal(
      await page
        .locator(":focus")
        .evaluate((el) => getComputedStyle(el).outlineWidth),
      "2px",
    );
    // The flag is the only header control. The next stop is in the content.
    await page.keyboard.press("Tab");
    assert.equal(
      await page.locator(":focus").textContent(),
      "Recupere sua senha",
    );
    assert.equal(await page.locator('[name="theme"]').count(), 0);
    assert.ok(await page.getByLabel("Endereço de e-mail").isDisabled());
    assert.ok(await page.getByLabel("Senha", { exact: true }).isDisabled());
    assert.ok(await page.getByRole("button", { name: "Entrar" }).isDisabled());
    await switchLanguage(page, "Mudar idioma para inglês", "en");
    await savePreferences(page, { theme: "light" });
    await page.reload();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.equal(
      await page.locator("html").getAttribute("data-theme"),
      "light",
    );
    await page.getByRole("heading", { name: "Sign in to CubeCore" }).waitFor();
    // An explicit choice made before this change survives a language switch.
    await switchLanguage(page, "Switch language to Portuguese", "pt-BR");
    assert.equal(
      await page
        .locator("html")
        .evaluate((root) => getComputedStyle(root).colorScheme),
      "light",
    );
  });
});

test("responsive entry and gallery in both languages and themes with automated contrast checks", async (context) => {
  for (const asset of ["/gallery.js", "/gallery.css"]) {
    const response = await fetch(`${gallery}${asset}`);
    assert.equal(response.status, 200, asset);
    await response.body.cancel();
    context.diagnostic(`${asset} returned HTTP ${response.status}`);
  }

  for (const [device, options] of [
    ["desktop", desktop],
    ["iphone-13", phone],
  ]) {
    for (const [locale, theme] of [
      ["pt-BR", "light"],
      ["pt-BR", "dark"],
      ["en", "light"],
      ["en", "dark"],
    ]) {
      const capture =
        (locale === "pt-BR" && theme === "light") ||
        (locale === "en" && theme === "dark");
      await withPage(options, async (page) => {
        await savePreferences(page, { theme });
        await page.goto(app);
        if (locale === "en")
          await switchLanguage(page, "Mudar idioma para inglês", "en");
        await noHorizontalOverflow(page);
        await checkAxe(page);
        if (capture) await save(page, `entry-${device}-${theme}`);
        await page.goto(`${gallery}?lang=${locale}&theme=${theme}`);
        const tabs = page.getByRole("tablist");
        await tabs.waitFor();
        const tabItems = await tabs.getByRole("tab").all();
        const [first, second] = await Promise.all(
          tabItems.map((item) => item.boundingBox()),
        );
        const group = await tabs.boundingBox();
        assert.ok(
          Math.abs(
            (first.x + second.x + second.width) / 2 -
              (group.x + group.width / 2),
          ) <= 1,
        );
        await checkAxe(page);
        await noHorizontalOverflow(page);
        if (capture) await save(page, `gallery-${device}-${theme}`);
      });
    }
  }
});

test("320 px, 200% text, long Portuguese and reduced motion", async () => {
  for (const scheme of ["light", "dark"]) {
    await withPage(
      {
        viewport: { width: 320, height: 720 },
        colorScheme: scheme,
        reducedMotion: "reduce",
        hasTouch: true,
      },
      async (page) => {
        await page.goto(app);
        await page.locator("html").evaluate((root) => {
          root.style.fontSize = "200%";
        });
        await noHorizontalOverflow(page);
        await page
          .getByRole("heading", { name: "Entre no CubeCore" })
          .waitFor();
        await page.goto(`${gallery}?theme=${scheme}`);
        await page.locator("html").evaluate((root) => {
          root.style.fontSize = "200%";
        });
        const tabs = page.getByRole("tablist");
        await tabs.waitFor();
        await noHorizontalOverflow(page);
        assert.equal(
          await tabs
            .getByRole("tab")
            .first()
            .evaluate(
              (tab) => getComputedStyle(tab, "::after").transitionDuration,
            ),
          "0s",
        );
        assert.equal(
          await page
            .locator(".cc-spinner")
            .evaluateAll((elements) =>
              elements.every(
                (el) => getComputedStyle(el).animationName === "none",
              ),
            ),
          true,
        );
        for (const link of await page.locator(".cc-bottom-nav a").all()) {
          const target = await link.boundingBox();
          assert.ok(target.width >= 44 && target.height >= 44);
        }
        await page
          .locator(".cc-bottom-nav a")
          .filter({ hasText: "Aprender" })
          .tap();
        await page.getByRole("heading", { name: "Aprender" }).waitFor();
        await page.goto(`${gallery}?theme=${scheme}`);
        await page.locator("html").evaluate((root) => {
          root.style.fontSize = "200%";
        });
        await page.getByRole("button", { name: "Publicar solve" }).tap();
        const dialog = page.getByRole("dialog", {
          name: "Publicar este solve?",
        });
        await dialog.waitFor();
        const box = await dialog.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.height <= 720);
        const heading = await dialog.getByRole("heading").boundingBox();
        assert.ok(
          heading.y >= box.y &&
            heading.y + heading.height <= box.y + box.height,
        );
        await dialog.getByText("A sessão", { exact: false }).waitFor();
        await noHorizontalOverflow(page);
        await save(page, `dialog-320-text-200-${scheme}`);
      },
    );
  }
});

test("keyboard tabs and confirmation, post controls, upload states and error semantics", async () => {
  await withPage(desktop, async (page) => {
    await page.goto(gallery + "?lang=en");
    const following = page.getByRole("tab", { name: "Following" });
    const forYou = page.getByRole("tab", { name: "For you" });
    await following.focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await forYou.getAttribute("aria-selected"), "true");
    await page
      .getByRole("tabpanel", { name: "For you" })
      .getByText("You’re all caught up")
      .waitFor();
    await page.keyboard.press("Home");
    assert.equal(await following.getAttribute("aria-selected"), "true");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").getAttribute("role"), "tabpanel");
    await page.getByRole("button", { name: "Like · 124" }).click();
    assert.equal(
      await page
        .getByRole("button", { name: "Like · 125" })
        .getAttribute("aria-pressed"),
      "true",
    );
    await page.getByRole("button", { name: "Demo video" }).click();
    await page.waitForFunction(
      () => document.querySelector("video")?.currentTime > 0,
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    assert.equal(
      await page
        .getByRole("button", { name: "Save", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    const field = page.getByLabel("Email address");
    assert.equal(await field.getAttribute("aria-invalid"), "true");
    assert.equal(
      await field.getAttribute("aria-describedby"),
      await page
        .getByText("Enter a complete email address.")
        .getAttribute("id"),
    );
    assert.equal(
      await page
        .getByRole("progressbar")
        .evaluate((progress) => progress.value),
      68,
    );
    await page.getByText("Processing video", { exact: true }).waitFor();
    await page.getByRole("alert").getByText("Upload interrupted").waitFor();
    await page.getByRole("button", { name: "Retry upload" }).click();
    assert.equal(
      await page.getByRole("progressbar").first().getAttribute("value"),
      null,
    );

    const trigger = page.getByRole("button", { name: "Publish solve" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Publish this solve?" });
    await dialog.waitFor();
    assert.equal(
      await page.locator(":focus").textContent(),
      "Publish this solve?",
    );
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "Cancel");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "Publish solve");
    await page.keyboard.press("Escape");
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await page.locator(":focus").textContent(), "Publish solve");
    await trigger.click();
    await dialog.getByRole("button", { name: "Publish solve" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.getByRole("status").getByText("Confirmation tested").waitFor();

    await page.goto(gallery + "?lang=en&confirmError=true");
    await trigger.click();
    await dialog.getByRole("button", { name: "Publish solve" }).click();
    await dialog
      .getByRole("alert")
      .getByText("Publication failed. Try again.")
      .waitFor();
    assert.ok(await dialog.getByRole("button", { name: "Cancel" }).isEnabled());
  });
});

test("UI-03 login cube presents once, rests and falls back without blocking the form", async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...(captureDirectory && process.argv.includes("--record")
      ? {
          recordVideo: {
            dir: resolve(captureDirectory),
            size: { width: 390, height: 844 },
          },
        }
      : {}),
  });
  const page = await context.newPage();
  try {
    await page.goto(app + "/login");
    const artwork = page.locator(".login-artwork");
    const rig = page.locator(".login-cube-rig");
    await rig.waitFor({ state: "attached" });
    const first = await rig.getAttribute("style");
    await page.waitForFunction(
      (value) =>
        document.querySelector(".login-cube-rig")?.getAttribute("style") !==
        value,
      first,
    );
    // Real time. The frame-exact timeline is in login-preferences.test.mjs.
    await page
      .locator('.login-artwork[data-state="resting"]')
      .waitFor({ timeout: 5000 });
    const rest = await rig.getAttribute("style");
    await setTimeout(1000);
    assert.equal(await rig.getAttribute("style"), rest);
    assert.equal(await artwork.getByRole("button").count(), 0);
    await save(page, "login-motion-390-pt");
  } finally {
    const video = page.video();
    await context.close();
    if (video) {
      await video.saveAs(resolve(captureDirectory, "login-animation.webm"));
      await video.delete();
    }
  }
  await withPage(
    {
      viewport: { width: 320, height: 760 },
      reducedMotion: "reduce",
      colorScheme: "dark",
    },
    async (page) => {
      await page.goto(app + "/login");
      await switchLanguage(page, "Mudar idioma para inglês", "en");
      assert.equal(await page.locator(".login-cube-rig").count(), 0);
      assert.equal(
        await page.locator(".login-artwork").getAttribute("data-state"),
        "poster",
      );
      assert.ok(
        await page
          .getByRole("heading", { name: "Sign in to CubeCore" })
          .isVisible(),
      );
      await save(page, "login-reduced-320-en-dark");
    },
  );
  await withPage(
    { viewport: { width: 430, height: 844 }, colorScheme: "light" },
    async (page) => {
      await page.addInitScript(() => {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = (property, value) =>
          property === "transform-style" ? false : supports(property, value);
      });
      await page.goto(app + "/login");
      assert.ok(
        await page
          .getByRole("heading", { name: "Entre no CubeCore" })
          .isVisible(),
      );
      assert.equal(await page.locator(".login-cube-rig").count(), 0);
      await save(page, "login-renderer-fallback-430-pt-light");
    },
  );
});
