// Shared by the tests. `before` and `beforeR2` load the two blocked revisions of
// this proposal from Git, so each finding is reproduced on the rejected files.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as current from "./reference.mjs";

const BLOCKED = "ee0b9dd3b5494c5a5ff4894f719eaf283dca7b45";
const BLOCKED_R1 = "22505eb1ccf02c0ba5342ab0bc591267247a69f1";
const here = fileURLToPath(new URL(".", import.meta.url));

/** Line endings are normalized, so a Windows checkout reads the same text. */
export const text = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
export const json = (path) => JSON.parse(text(path));

const show = (commit, file) =>
  execFileSync("git", ["show", `${commit}:docs/harness/proposals/learn-v1/${file}`], {
    cwd: here, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  });

async function load(commit) {
  const dir = mkdtempSync(join(tmpdir(), "learn-v1-"));
  try {
    const file = join(dir, "reference.mjs");
    writeFileSync(file, show(commit, "reference.mjs"));
    return {
      ...(await import(pathToFileURL(file))),
      fixtures: JSON.parse(show(commit, "fixtures.json")), tables: show(commit, "tables.sql"),
      // The first revision had no grants.
      grants: commit === BLOCKED ? null : show(commit, "grants.sql"),
    };
  } catch (error) {
    if (error.status) return null; // A shallow clone may not have the commit.
    throw error;
  } finally {
    rmSync(dir, { recursive: true });
  }
}
export const before = await load(BLOCKED);
export const noBefore = before ? false : `commit ${BLOCKED} is not in this clone`;
export const beforeR2 = await load(BLOCKED_R1);
export const noBeforeR2 = beforeR2 ? false : `commit ${BLOCKED_R1} is not in this clone`;

let serial = 0;
/** A fresh operation ID. */
export const op = () => `90000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;
/** A clock that moves one second per reading. */
export function ticking(start = "2026-12-23T12:00:00Z") {
  let now = Date.parse(start);
  return () => new Date((now += 1000)).toISOString().replace(".000", "");
}

const fixtures = json("./fixtures.json");
const [sune] = fixtures.lessons;
const cfop = fixtures.paths[1];
const UNTIL = Date.parse("2026-12-30T12:00:00Z");
export const closed = (screen) => ({
  screen, lesson: null, variantKey: null, moveIndex: 0, contentChanged: false, postState: null, destination: null,
});
export const fromPost = { kind: "POST", postId: fixtures.post.id };
export const fromPath = { kind: "PATH", pathId: cfop.id, stepId: cfop.steps[1].id };
export const answer = (name) => fixtures.answers.find((row) => row.name === name);

/** One device: a session, a drill book and HTTP answers from the model. */
export function rig(learn, { DrillBook, issuedBy, returnFromTimer, startDrill } = current) {
  const http = (field, args) => {
    try {
      return { status: 200, body: { data: { [field]: learn.as(device.session.memberId)[field]({ locale: "PT_BR", ...args }) } } };
    } catch ({ message, extensions }) {
      return { status: 200, body: { data: { [field]: null }, errors: [{ message, path: [field], extensions }] } };
    }
  };
  const device = {
    now: Date.parse("2026-12-23T12:00:00Z"),
    session: { memberId: fixtures.members.A, generation: "g1", mode: "ONLINE", until: UNTIL },
    lesson: async (id, revision) => http("learnLesson", { id, revision }),
    path: async (id) => http("learnPath", { id }),
    post: async () => answer("post visible"),
    switchTo(memberId) { Object.assign(device.session, { memberId, generation: `g${op()}` }); },
    async start(request) {
      const issued = issuedBy(device.session);
      const result = await startDrill({
        lessonId: sune.id, revision: 1, variantKey: "right-hand", moveIndex: 3,
        assisted: false, repetitions: 10, context: { kind: "CATALOG" }, ...request,
      }, issued, device.session, client);
      return { ...result, issued };
    },
    back: (intent, issued) => returnFromTimer(intent.returnTo, issued, device.session, client),
  };
  const client = {
    clock: () => device.now,
    lesson: (...args) => device.lesson(...args),
    post: (...args) => device.post(...args),
    path: (...args) => device.path(...args),
  };
  device.book = new DrillBook({ clock: client.clock });
  return device;
}
