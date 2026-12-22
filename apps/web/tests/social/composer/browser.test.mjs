/* global window, document */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { startComposerHarness } from "./server.mjs";

const tools = process.argv[2];
if (!tools) throw new Error("Provide the isolated browser tools directory.");
const require = createRequire(join(resolve(tools), "package.json"));
const { chromium } = require("playwright");
const chrome = { channel: "chrome", args: ["--disable-background-networking"] };
const video = {
  name: "synthetic.webm",
  mimeType: "video/webm",
  buffer: await readFile(
    new URL(
      "../../../../../services/api/internal/testsupport/mediadata/blue.webm",
      import.meta.url,
    ),
  ),
};
const otherVideo = {
  name: "synthetic.mp4",
  mimeType: "video/mp4",
  buffer: await readFile(
    new URL(
      "../../../../../services/api/internal/testsupport/mediadata/blue.mp4",
      import.meta.url,
    ),
  ),
};
let server;
let browser;
before(async () => {
  server = await startComposerHarness();
  browser = await chromium.launch(chrome);
  console.log(
    "Composer harness with Chrome " +
      browser.version() +
      " on " +
      process.platform,
  );
});
after(async () => {
  await browser?.close();
  await server?.close();
});

const action = (page, name) => page.getByRole("button", { name, exact: true });
const fixture = (page, run, arg) => page.evaluate(run, arg);
const status = (page, text) => page.getByText(text, { exact: true }).waitFor();
const idle = (page) =>
  page.waitForFunction(() => !window.composerFixture.snapshot().busy);
const attach = (page, file = video) =>
  page.locator("input[type=file]").setInputFiles(file);
const setFlags = (page, flags) =>
  fixture(
    page,
    (patch) => Object.assign(window.composerFixture.flags, patch),
    flags,
  );
const snapshots = (page) =>
  fixture(page, () => window.composerFixture.snapshot());

async function load(context, query = "") {
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  await page.goto(server.url + "/" + query);
  await page.waitForFunction(() => !!window.composerFixture);
  return page;
}

async function scenario(t, config, query) {
  const context = await browser.newContext(config);
  t.after(() => context.close());
  return load(context, query);
}

async function newPost(
  page,
  { timer = false, acknowledge = true, penalty = null, online = true } = {},
) {
  return fixture(
    page,
    async ({ timer, acknowledge, penalty, online }) => {
      const f = window.composerFixture;
      await f.use(f.drafts.ownerA);
      if (timer) {
        await f.drafts.seed(5);
        if (penalty) await f.drafts.correct(f.drafts.attemptId, penalty);
        if (acknowledge) await f.drafts.acknowledge();
      }
      return f.open(
        {
          kind: "composer",
          ...(timer ? { attemptId: f.drafts.attemptId } : {}),
        },
        online,
      );
    },
    { timer, acknowledge, penalty, online },
  );
}

async function fill(page, caption = "Synthetic caption") {
  await page.getByRole("textbox", { name: "Caption" }).fill(caption);
  await status(page, "Draft saved on this device");
}

async function review(page) {
  await action(page, "Review post").click();
  await page.getByRole("heading", { name: "Preview", exact: true }).waitFor();
}

test(
  "SOCIAL-01 cold offline restart preserves the acknowledged time, private draft and attachment marker",
  { timeout: 60_000 },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), "cubecore-composer-"));
    let context;
    try {
      context = await chromium.launchPersistentContext(profile, chrome);
      const page = await load(context);
      await fixture(page, async () => {
        await navigator.serviceWorker.register("/worker.js", {
          type: "module",
        });
        await navigator.serviceWorker.ready;
      });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      const draftId = await newPost(page, { timer: true, online: false });
      await fill(page);
      await attach(page);
      await status(page, "Video selected");
      await context.close();

      context = await chromium.launchPersistentContext(profile, {
        ...chrome,
        offline: true,
      });
      const offline = await load(context);
      await fixture(
        offline,
        async (id) => {
          const f = window.composerFixture;
          await f.use(f.drafts.ownerA, false);
          await f.open({ kind: "composer", draftId: id });
        },
        draftId,
      );
      await status(offline, "8.00");
      await status(
        offline,
        "Select the video again. Its bytes were kept only while this screen was open.",
      );
      assert.equal(
        await offline.getByRole("textbox").inputValue(),
        "Synthetic caption",
      );
      assert.equal(await offline.locator("video").count(), 0);
      assert.equal(
        await action(offline, "Waiting for connection").isDisabled(),
        true,
      );
      await context.setOffline(false);
      assert.equal(
        await action(offline, "Waiting for video").isDisabled(),
        true,
      );
      assert.equal(
        await fixture(
          offline,
          () => window.composerFixture.requests.creates.length,
        ),
        0,
      );
      await fixture(offline, async () => {
        const f = window.composerFixture;
        await f.use(f.drafts.ownerB);
        f.list();
      });
      await status(offline, "No drafts yet.");
    } finally {
      await context?.close();
      await rm(profile, { recursive: true, force: true });
    }
  },
);

test("SOCIAL-01 acknowledgement and a fresh local revision are required for a time-card-only post", async (t) => {
  const page = await scenario(t);
  await newPost(page, { timer: true, acknowledge: false });
  await status(page, "Sync this time in the Timer before review.");
  await action(page, "Review post").click();
  await page.getByRole("alert").waitFor();
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.previews),
    0,
  );
  await fixture(page, () => window.composerFixture.drafts.acknowledge());
  await action(page, "Review post").click();
  await action(page, "Use current time data").click();
  await idle(page);
  await review(page);
  await status(page, "Time card");
  assert.equal(await page.getByText("Solve", { exact: true }).count(), 0);
  await action(page, "Publish").click();
  await page.getByRole("heading", { name: "Post confirmed" }).waitFor();
  const sent = await fixture(
    page,
    () => window.composerFixture.requests.creates[0].candidate,
  );
  assert.equal(sent.mediaId, null);
  assert.deepEqual(sent.share, []);
});

test("SOCIAL-02/03 browser Blob, real progress callback values, processing, authorized READY, DNF, audience and explicit publish", async (t) => {
  const page = await scenario(t);
  await newPost(page, { timer: true, penalty: "DNF" });
  assert.equal(
    await page.getByRole("radio", { name: "Approved followers" }).isChecked(),
    true,
  );
  assert.equal(
    await page.getByRole("checkbox", { name: "Ask for feedback" }).isChecked(),
    false,
  );
  await page.getByText("What to share", { exact: true }).click();
  assert.equal(
    await page.getByRole("checkbox", { name: "Scramble" }).isChecked(),
    false,
  );
  await page.getByRole("checkbox", { name: "Scramble" }).check();
  await page.getByRole("radio", { name: "All members" }).check();
  await fill(page);
  await setFlags(page, { hold: "put" });
  await attach(page);
  await page.getByRole("progressbar").waitFor();
  const transferred = await page.getByRole("progressbar").getAttribute("value");
  assert.equal(Number(transferred), Math.floor(video.buffer.length / 2));
  assert.equal(await action(page, "Waiting for video").isDisabled(), true);
  await fixture(page, () => window.composerFixture.release());
  await status(page, "Processing video…");
  assert.equal(await page.getByRole("progressbar").count(), 0);
  await status(page, "Video ready");
  await setFlags(page, { foreignMedia: true });
  await action(page, "Review post").click();
  await page.getByRole("alert").waitFor();
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.previews),
    0,
  );
  await setFlags(page, { foreignMedia: false });
  await review(page);
  await status(page, "DNF");
  await status(page, "Solve");
  await status(page, "Approved followers");
  assert.equal(await page.getByText("WCA", { exact: false }).count(), 0);
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.creates.length),
    0,
  );
  await action(page, "Publish").click();
  await page.getByRole("heading", { name: "Post confirmed" }).waitFor();
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.equal(requests.navigations, 1);
  assert.equal(requests.creates.length, 1);
  assert.deepEqual(requests.creates[0].candidate.share, ["SCRAMBLE"]);
  assert.equal(requests.creates[0].candidate.lesson, null);
  assert.equal(requests.creates[0].candidate.audience, "MEMBERS");
  assert.equal(requests.creates[0].candidate.attempt.revision, 2);
});

test("SOCIAL-02 replacement aborts a transfer, confirmed cancellation is private, failed video uses a fresh operation", async (t) => {
  const page = await scenario(t);
  await newPost(page);
  await fill(page);
  await attach(page, {
    name: "wrong.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("fixture"),
  });
  await status(page, "Choose an MP4 or WebM video.");
  await setFlags(page, { hold: "put", failProcessing: true });
  await attach(page);
  await page.getByRole("progressbar").waitFor();
  const first = await snapshots(page);
  await attach(page, otherVideo);
  await fixture(page, () => window.composerFixture.release());
  await page.waitForFunction(
    () => window.composerFixture.snapshot().upload?.phase === "failed",
  );
  const replaced = await snapshots(page);
  assert.notEqual(
    replaced.draft.video.attachmentId,
    first.draft.video.attachmentId,
  );
  assert.notEqual(replaced.draft.video.mediaId, first.draft.video.mediaId);
  assert.equal(replaced.transferAborted, 1);
  await status(page, "Server confirmed that the previous upload ended.");
  assert.equal(await action(page, "Waiting for video").isDisabled(), true);
  await setFlags(page, { failProcessing: false, hold: "put" });
  await action(page, "Retry video").click();
  await page.getByRole("progressbar").waitFor();
  await action(page, "Stop upload").click();
  await fixture(page, () => window.composerFixture.release());
  await page.waitForFunction(
    () => window.composerFixture.snapshot().upload?.phase === "cancelled",
  );
  const operations = await fixture(
    page,
    () => window.composerFixture.requests.uploads,
  );
  assert.equal(new Set(operations).size, 3);
  assert.equal(await action(page, "Waiting for video").isDisabled(), true);
  await action(page, "Remove video").click();
  await review(page);
  assert.equal(await page.getByText("Solve", { exact: true }).count(), 0);
});

test(
  "SOCIAL-02 bounded processing timeout and explicit retry keep the same upload",
  { timeout: 45_000 },
  async (t) => {
    const page = await scenario(t);
    await newPost(page);
    await setFlags(page, { neverReady: true });
    await attach(page);
    await page
      .getByText("Processing is taking longer.", { exact: false })
      .waitFor({ timeout: 26_000 });
    const before = await fixture(page, () => window.composerFixture.requests);
    assert.equal(before.status, 8);
    assert.equal(before.transfers, 1);
    await setFlags(page, { neverReady: false });
    await action(page, "Check video status").click();
    await status(page, "Video ready");
    await review(page);
    assert.equal(await page.getByText("Solve", { exact: true }).count(), 0);
    assert.equal(
      await fixture(page, () => window.composerFixture.requests.transfers),
      1,
    );
  },
);

test("SOCIAL-02 an interrupted transfer retries the same upload and keeps the caption", async (t) => {
  const page = await scenario(t);
  await newPost(page);
  await fill(page);
  await setFlags(page, { failTransfer: true });
  await attach(page);
  await page
    .getByText("The connection was interrupted.", { exact: false })
    .waitFor();
  assert.equal(
    await page.getByRole("textbox").inputValue(),
    "Synthetic caption",
  );
  assert.equal(await action(page, "Waiting for video").isDisabled(), true);
  await setFlags(page, { failTransfer: false });
  await action(page, "Retry video").click();
  await status(page, "Video ready");
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.equal(requests.transfers, 2);
  assert.equal(new Set(requests.uploads).size, 1);
});

test("SOCIAL-03 lost acknowledgement survives restart and replays original arguments after expiry", async (t) => {
  const page = await scenario(t);
  const draftId = await newPost(page, { timer: true });
  await fill(page);
  await review(page);
  await setFlags(page, { lostAck: true });
  await action(page, "Publish").click();
  await action(page, "Check publication").waitFor();
  await idle(page);
  const original = await fixture(
    page,
    () => window.composerFixture.requests.creates[0],
  );
  const pending = (await snapshots(page)).draft.pending;
  assert.deepEqual(pending.args, original);
  assert.match(original.idempotencyKey, /^[a-f0-9-]{36}$/u);
  await page.reload();
  await page.waitForFunction(() => !!window.composerFixture);
  const resumed = await fixture(page, async () => {
    const f = window.composerFixture;
    await f.use(f.drafts.ownerA, false);
    const id = await f.open({
      kind: "composer",
      attemptId: f.drafts.attemptId,
    });
    f.flags.expiredPreview = true;
    return id;
  });
  assert.equal(resumed, draftId);
  await action(page, "Check publication").click();
  await page.getByRole("heading", { name: "Post confirmed" }).waitFor();
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.deepEqual(requests.creates, [original]);
  assert.equal(requests.previews, 0);
  assert.equal(requests.navigations, 1);
  assert.equal((await snapshots(page)).confirmed, 0);
});

test("SOCIAL-03 two tabs confirm concurrently, edited draft survives the older receipt", async (t) => {
  const first = await scenario(t);
  const draftId = await newPost(first);
  await fill(first);
  const second = await load(first.context());
  await fixture(
    second,
    async (id) => {
      const f = window.composerFixture;
      await f.use(f.drafts.ownerA, false);
      await f.open({ kind: "composer", draftId: id });
    },
    draftId,
  );
  await Promise.all([review(first), review(second)]);
  await setFlags(first, { hold: "create" });
  await action(first, "Publish").click();
  await first.waitForFunction(
    () => window.composerFixture.snapshot().held === "create",
  );
  await action(second, "Publish").click();
  await second.getByRole("alert").waitFor();
  assert.equal(
    await second.getByRole("alert").textContent(),
    "Another tab is checking this publication.",
  );
  assert.equal(
    await fixture(second, () => window.composerFixture.requests.creates.length),
    0,
  );
  await fixture(
    second,
    async (id) => {
      const f = window.composerFixture;
      const saved = (await f.saved()).find((item) => item.draftId === id);
      await f.changeElsewhere(id, saved.revision);
    },
    draftId,
  );
  await fixture(first, () => window.composerFixture.release());
  await first.getByRole("heading", { name: "Post confirmed" }).waitFor();
  const saved = await fixture(first, () => window.composerFixture.saved());
  assert.equal(saved[0].caption, "Newer synthetic draft");
  assert.equal(saved[0].pending, undefined);
});

test("SOCIAL-03 upload and confirmation do not deliver late results to a different account", async (t) => {
  const page = await scenario(t);
  const draftId = await newPost(page);
  await fill(page);
  await setFlags(page, { hold: "put" });
  await attach(page);
  await page.getByRole("progressbar").waitFor();
  await fixture(page, async () => {
    const f = window.composerFixture;
    await f.use(f.drafts.ownerB);
    f.list();
    f.release();
  });
  await status(page, "No drafts yet.");
  assert.equal(await page.getByText("Synthetic caption").count(), 0);

  await fixture(
    page,
    async (id) => {
      const f = window.composerFixture;
      await f.use(f.drafts.ownerA);
      await f.open({ kind: "composer", draftId: id });
    },
    draftId,
  );
  await action(page, "Remove video").click();
  await review(page);
  await setFlags(page, { hold: "create" });
  await action(page, "Publish").click();
  await page.waitForFunction(
    () => window.composerFixture.snapshot().held === "create",
  );
  await fixture(page, async () => {
    const f = window.composerFixture;
    await f.use(f.drafts.ownerB);
    f.list();
    f.release();
  });
  await status(page, "No drafts yet.");
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.navigations),
    0,
  );
  await fixture(
    page,
    async (id) => {
      const f = window.composerFixture;
      await f.use(f.drafts.ownerA);
      await f.open({ kind: "composer", draftId: id });
      f.deleteFixturePost();
    },
    draftId,
  );
  await action(page, "Check publication").click();
  await page
    .getByRole("heading", { name: "The confirmed post was deleted." })
    .waitFor();
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.navigations),
    0,
  );
  assert.deepEqual(
    await fixture(page, () => window.composerFixture.saved()),
    [],
  );
});

test(
  "WEB4-B-R1 deleted create settles after cold restart and Timer re-entry keeps a newer draft",
  { timeout: 45_000 },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), "cubecore-deleted-create-"));
    let context;
    try {
      context = await chromium.launchPersistentContext(profile, chrome);
      const first = await load(context);
      const draftId = await newPost(first, { timer: true });
      await fill(first);
      await review(first);
      await setFlags(first, { lostAck: true });
      await action(first, "Publish").click();
      await action(first, "Check publication").waitFor();
      await idle(first);
      const original = (await snapshots(first)).draft.pending.args;
      assert.equal(
        await fixture(first, () => window.composerFixture.snapshot().confirmed),
        1,
      );
      await fixture(first, () => window.composerFixture.deleteFixturePost());
      await context.close();

      context = await chromium.launchPersistentContext(profile, chrome);
      const page = await load(context);
      const openTimer = async () => {
        const f = window.composerFixture;
        await f.use(f.drafts.ownerA, false);
        return f.open({ kind: "composer", attemptId: f.drafts.attemptId });
      };
      assert.equal(await fixture(page, openTimer), draftId);
      assert.equal(
        await fixture(
          page,
          () => window.composerFixture.requests.creates.length,
        ),
        0,
      );
      await setFlags(page, { hold: "replay", expiredPreview: true });
      await action(page, "Check publication").click();
      await page.waitForFunction(
        () => window.composerFixture.snapshot().held === "replay",
      );
      const other = await load(context);
      const newer = await fixture(
        other,
        async (id) => {
          const f = window.composerFixture;
          await f.use(f.drafts.ownerA, false);
          const [old] = await f.saved();
          return f.changeElsewhere(id, old.revision);
        },
        draftId,
      );
      await fixture(page, () => window.composerFixture.release());
      await idle(page);
      const after = await snapshots(page);
      assert.equal(after.draft?.pending === undefined, true, after.issue);
      await page
        .getByRole("heading", { name: "The confirmed post was deleted." })
        .waitFor();
      const { pending: discardedEntry, ...retained } = newer;
      assert.ok(discardedEntry);
      assert.deepEqual(
        await fixture(page, () => window.composerFixture.saved()),
        [retained],
      );
      assert.equal(await fixture(page, openTimer), draftId);
      await status(page, "8.00");
      assert.equal(
        await page.getByRole("textbox").inputValue(),
        retained.caption,
      );
      assert.equal(await action(page, "Review post").isEnabled(), true);
      const requests = await fixture(
        page,
        () => window.composerFixture.requests,
      );
      assert.deepEqual(requests.creates, [original]);
      assert.equal(requests.previews, 0);
      assert.equal(requests.navigations, 0);
      assert.equal((await snapshots(page)).confirmed, 0);
    } finally {
      await context?.close();
      await rm(profile, { recursive: true, force: true });
    }
  },
);

test("WEB4-B-R1 deleted edit replay resolves the journal after reload without navigating", async (t) => {
  const page = await scenario(t);
  const reopen = async (enroll) => {
    const f = window.composerFixture;
    await f.use(f.drafts.ownerA, enroll);
    return f.open({ kind: "edit", postId: f.postId });
  };
  await fixture(page, reopen, true);
  await fill(page, "Synthetic edit awaiting its receipt");
  await review(page);
  await setFlags(page, { lostAck: true });
  await action(page, "Save post edit").click();
  await action(page, "Check publication").waitFor();
  await idle(page);
  const original = (await snapshots(page)).draft.pending.args;
  await fixture(page, () => window.composerFixture.deleteFixturePost());
  await page.reload();
  await page.waitForFunction(() => !!window.composerFixture);
  await fixture(page, reopen, false);
  await action(page, "Check publication").click();
  await idle(page);
  const after = await snapshots(page);
  assert.equal(after.draft === null, true, String(after.issue));
  await page
    .getByRole("heading", { name: "The confirmed post was deleted." })
    .waitFor();
  assert.deepEqual(
    await fixture(page, () => window.composerFixture.saved()),
    [],
  );
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.deepEqual(requests.edits, [original]);
  assert.equal(
    requests.previews + requests.creates.length + requests.navigations,
    0,
  );
});

test("WEB4-B-R1 ambiguous network, authentication, media and unverified publication replies keep the exact journal", async (t) => {
  const page = await scenario(t);
  await newPost(page);
  await fill(page);
  await review(page);
  await setFlags(page, {
    publicationError: { code: "TRANSPORT", outcome: "unknown" },
  });
  await action(page, "Publish").click();
  await action(page, "Check publication").waitFor();
  await idle(page);
  const original = (await snapshots(page)).draft;
  for (const publicationError of [
    { code: "UNAVAILABLE", outcome: "unknown" },
    { code: "UNAUTHENTICATED", outcome: "rejected" },
    { code: "MEDIA_NOT_READY", outcome: "rejected" },
    { code: "INVALID_RESPONSE", reason: "UNAVAILABLE", outcome: "rejected" },
    null,
  ]) {
    await setFlags(page, {
      publicationError,
      unverifiedReceipt: publicationError === null,
    });
    await action(page, "Check publication").click();
    await idle(page);
    assert.deepEqual(
      await fixture(page, () => window.composerFixture.saved()),
      [original],
    );
    assert.equal(
      await page
        .getByRole("heading", { name: "The confirmed post was deleted." })
        .count(),
      0,
    );
    assert.equal(await action(page, "Discard private draft").count(), 0);
  }
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.deepEqual(requests.creates, Array(6).fill(original.pending.args));
  assert.equal(requests.navigations, 0);
  assert.equal((await snapshots(page)).confirmed, 0);
});

test("WEB4-B-R1 definitive key conflict requires confirmation and cancellation preserves the draft", async (t) => {
  const page = await scenario(t);
  await newPost(page, { timer: true });
  await fill(page);
  await review(page);
  await setFlags(page, {
    publicationError: { code: "IDEMPOTENCY_CONFLICT", outcome: "rejected" },
  });
  await action(page, "Publish").click();
  await idle(page);
  const draft = (await snapshots(page)).draft;
  assert.ok(draft.pending);
  await action(page, "Discard private draft").click();
  await action(page, "Keep draft").click();
  assert.deepEqual(await fixture(page, () => window.composerFixture.saved()), [
    draft,
  ]);
  await action(page, "Discard private draft").click();
  await action(page, "Discard private draft").click();
  await status(page, "Draft discarded");
  assert.deepEqual(
    await fixture(page, () => window.composerFixture.saved()),
    [],
  );
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.deepEqual(requests.creates, [draft.pending.args]);
  assert.equal(requests.navigations, 0);
  const reopened = await fixture(page, () => {
    const f = window.composerFixture;
    return f.open({ kind: "composer", attemptId: f.drafts.attemptId });
  });
  assert.notEqual(reopened, draft.draftId);
  await status(page, "8.00");
});

test("SOCIAL-03 preview expiry, stale averages and profile audience require fresh confirmation", async (t) => {
  const page = await scenario(t);
  await newPost(page, { timer: true });
  await page.getByText("What to share", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Average of 5" }).check();
  await setFlags(page, { expiredPreview: true });
  await review(page);
  await action(page, "Publish").click();
  await page.getByRole("alert").waitFor();
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.creates.length),
    0,
  );
  await setFlags(page, { expiredPreview: false });
  await review(page);
  await setFlags(page, { stale: true, privateProfile: false });
  await action(page, "Publish").click();
  await page.getByRole("alert").waitFor();
  assert.equal((await snapshots(page)).draft.pending, undefined);
  await setFlags(page, { stale: false });
  await page.getByRole("radio", { name: "All members" }).check();
  await review(page);
  await status(page, "All members");
  await action(page, "Back to editing").click();
  assert.equal(await action(page, "Publish").count(), 0);
});

test("SOCIAL-03 stale edit and storage quota retain the draft and require a new review", async (t) => {
  const page = await scenario(t);
  await fixture(page, async () => {
    const f = window.composerFixture;
    await f.use(f.drafts.ownerA);
    await f.open({ kind: "edit", postId: f.postId });
  });
  await fill(page, "Synthetic edited caption");
  assert.equal(await page.locator("input[type=file]").count(), 0);
  await review(page);
  await fixture(page, () => window.composerFixture.bumpRevision());
  await action(page, "Save post edit").click();
  await page.getByRole("alert").waitFor();
  assert.equal((await snapshots(page)).draft.pending, undefined);
  await action(page, "Use the latest post revision").click();
  await idle(page);
  await review(page);
  await fixture(page, () => {
    window.undoQuota = window.composerFixture.denyStorage();
  });
  await action(page, "Save post edit").click();
  await status(page, "Device storage is full. Free some space and retry.");
  assert.equal(
    await fixture(page, () => window.composerFixture.requests.edits.length),
    1,
  );
  await fixture(page, () => window.undoQuota());
  await review(page);
  await action(page, "Save post edit").click();
  await page.getByRole("heading", { name: "Post confirmed" }).waitFor();
  const edits = await fixture(
    page,
    () => window.composerFixture.requests.edits,
  );
  assert.deepEqual(
    edits.map((edit) => edit.expectedRevision),
    [1, 2],
  );
  assert.deepEqual(Object.keys(edits[1].candidate), ["caption", "audience"]);
});

test("SOCIAL-03 an edit receipt is recovered with the original revision and operation ID", async (t) => {
  const page = await scenario(t);
  const openEdit = async (enroll) => {
    const f = window.composerFixture;
    await f.use(f.drafts.ownerA, enroll);
    await f.open({ kind: "edit", postId: f.postId });
  };
  await fixture(page, openEdit, true);
  await fill(page, "Edited synthetic post");
  await review(page);
  await setFlags(page, { lostAck: true });
  await action(page, "Save post edit").click();
  await action(page, "Check publication").waitFor();
  await idle(page);
  const original = await fixture(
    page,
    () => window.composerFixture.requests.edits[0],
  );
  assert.deepEqual((await snapshots(page)).draft.pending.args, original);
  await page.reload();
  await page.waitForFunction(() => !!window.composerFixture);
  await fixture(page, openEdit, false);
  await fixture(page, () => window.composerFixture.bumpRevision());
  await action(page, "Check publication").click();
  await page.getByRole("heading", { name: "Post confirmed" }).waitFor();
  const requests = await fixture(page, () => window.composerFixture.requests);
  assert.deepEqual(requests.edits, [original]);
  assert.equal(requests.previews, 0);
  assert.equal(requests.navigations, 1);
});

test("WEB4-B-R2/R3 320px at 200% keeps time and words intact and announces pending once", async (t) => {
  const measurements = [];
  const axe = require.resolve("axe-core/axe.min.js");
  for (const locale of ["en", "pt-BR"]) {
    for (const theme of ["light", "dark"]) {
      const english = locale === "en";
      const page = await scenario(
        t,
        {
          viewport: { width: 320, height: 700 },
          bypassCSP: true,
        },
        "?lang=" + locale + "&theme=" + theme,
      );
      await newPost(page, { timer: true, penalty: "PLUS_TWO" });
      await fixture(page, () => {
        document.documentElement.style.fontSize = "200%";
      });
      const token = english ? "reasonably" : "razoavelmente";
      const caption = english
        ? "Training was reasonably successful."
        : "O treino foi razoavelmente bom.";
      await page.getByRole("textbox").fill(caption);
      await action(page, english ? "Review post" : "Revisar post").click();
      await page
        .getByRole("heading", {
          name: english ? "Preview" : "Prévia",
          exact: true,
        })
        .waitFor();
      const countLines = (locator, word) =>
        locator.evaluate((node, word) => {
          const text = node.firstChild;
          const start = text.textContent.indexOf(word);
          const range = document.createRange();
          range.setStart(text, start);
          range.setEnd(text, start + word.length);
          return range.getClientRects().length;
        }, word);
      const time = await countLines(
        page.getByText("10.00", { exact: true }),
        "10.00",
      );
      const prose = await countLines(
        page.getByText(caption, { exact: true }),
        token,
      );
      const previewWidth = await fixture(
        page,
        () => document.documentElement.scrollWidth,
      );
      await setFlags(page, { lostAck: true });
      await action(page, english ? "Publish" : "Publicar").click();
      const check = action(
        page,
        english ? "Check publication" : "Verificar publicação",
      );
      await check.waitFor();
      await idle(page);
      const button = await countLines(
        check,
        english ? "publication" : "publicação",
      );
      const pending = english
        ? /^Publication is unconfirmed\./
        : /^A publicação ainda não foi confirmada\./;
      const announcements =
        (await page.getByRole("alert").filter({ hasText: pending }).count()) +
        (await page.getByRole("status").filter({ hasText: pending }).count());
      const pendingWidth = await fixture(
        page,
        () => document.documentElement.scrollWidth,
      );
      await page.addScriptTag({ path: axe });
      const violations = await fixture(page, async () =>
        (
          await window.axe.run({
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          })
        ).violations.map(({ id }) => id),
      );
      measurements.push({
        locale,
        theme,
        time,
        prose,
        button,
        announcements,
        previewWidth,
        pendingWidth,
        violations,
      });
    }
  }
  for (const measurement of measurements)
    assert.deepEqual(
      measurement,
      {
        locale: measurement.locale,
        theme: measurement.theme,
        time: 1,
        prose: 1,
        button: 1,
        announcements: 1,
        previewWidth: 320,
        pendingWidth: 320,
        violations: [],
      },
      JSON.stringify(measurements),
    );
});

test(
  "UI-01/04 production bundle fits light/dark and both locales, with keyboard, touch and reduced motion",
  { timeout: 60_000 },
  async (t) => {
    const axe = require.resolve("axe-core/axe.min.js");
    for (const locale of ["en", "pt-BR"]) {
      for (const theme of ["light", "dark"]) {
        const browserContext = await browser.newContext({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          reducedMotion: "reduce",
          bypassCSP: true,
        });
        t.after(() => browserContext.close());
        const page = await load(
          browserContext,
          "?lang=" + locale + "&theme=" + theme,
        );
        await newPost(page, { timer: true, penalty: "PLUS_TWO" });
        await status(page, "10.00");
        await page.keyboard.press("Shift+Tab");
        const close = action(
          page,
          locale === "en" ? "Close composer" : "Fechar editor",
        );
        assert.equal(
          await close.evaluate(
            (element) =>
              element === document.activeElement &&
              element.matches(":focus-visible"),
          ),
          true,
        );
        const caption = page.getByRole("textbox");
        await caption.tap();
        assert.equal(
          await caption.evaluate(
            (element) => element === document.activeElement,
          ),
          true,
        );
        async function fits() {
          for (const [width, height] of [
            [320, 720],
            [390, 844],
            [430, 932],
            [844, 390],
            [1440, 900],
          ]) {
            await page.setViewportSize({ width, height });
            for (const scale of ["100%", "200%"]) {
              await fixture(
                page,
                (size) => {
                  document.documentElement.style.fontSize = size;
                },
                scale,
              );
              assert.equal(
                await fixture(
                  page,
                  () =>
                    document.documentElement.scrollWidth <= window.innerWidth,
                ),
                true,
                [locale, theme, width, scale].join(" "),
              );
            }
          }
        }
        await fits();
        await action(
          page,
          locale === "en" ? "Review post" : "Revisar post",
        ).tap();
        await page
          .getByRole("heading", {
            name: locale === "en" ? "Preview" : "Prévia",
          })
          .waitFor();
        await fits();
        await page.addScriptTag({ path: axe });
        const failures = await fixture(page, async () =>
          (
            await window.axe.run({
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            })
          ).violations.map(({ id }) => id),
        );
        assert.deepEqual(failures, []);
        await fixture(page, () => window.composerFixture.list());
        await page
          .getByRole("heading", {
            name: locale === "en" ? "Drafts" : "Rascunhos",
          })
          .waitFor();
        await fits();
        await browserContext.close();
      }
    }
  },
);
