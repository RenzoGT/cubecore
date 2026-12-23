// LEARN-R4 on a real PostgreSQL, with sessions that wait for each other. It
// creates its own databases and roles and drops them. Give it any command that
// opens psql as a superuser of a disposable server:
//   docker run -d --name learn-v1-pg --tmpfs /var/lib/postgresql/data \
//     -e POSTGRES_PASSWORD=synthetic postgres:17-alpine
//   LEARN_PSQL="docker exec -i learn-v1-pg psql -U postgres" \
//     node --test docs/harness/proposals/learn-v1/tables.test.mjs
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { digest } from "./reference.mjs";
import { before, json, noBefore, op, text } from "./support.mjs";

const psql = process.env.LEARN_PSQL?.split(" ");
const skip = psql ? false : "LEARN_PSQL is not set, so no DDL ran";
const fixtures = json("./fixtures.json");
const { A, B } = fixtures.members;
const [sune, antiSune, secondLayer, , unpublished] = fixtures.lessons;
const [beginner, cfop] = fixtures.paths;
const suneStep = cfop.steps[1];

// --- Sessions -----------------------------------------------------------------

const open = new Set();
/** One psql process, so one connection that keeps its transaction open. */
class Session {
  constructor(database = "postgres") {
    this.psql = spawn(psql[0], [...psql.slice(1), "-XqAt", "-d", database], { stdio: "pipe" });
    this.out = { stdout: "", stderr: "" };
    this.turn = Promise.resolve();
    this.marks = 0;
    for (const name of ["stdout", "stderr"])
      this.psql[name].setEncoding("utf8").on("data", (data) => { this.out[name] += data; this.check?.(); });
    this.psql.on("close", () => { this.closed = true; this.check?.(); });
    open.add(this);
  }

  /** Rows as text. Throws with `sqlstate` when any statement failed. */
  run(sql) {
    this.turn = this.turn.catch(() => {}).then(() => new Promise((resolve, reject) => {
      const mark = `--done-${++this.marks}--`;
      this.check = () => {
        const { stdout, stderr } = this.out;
        if (!this.closed && !(stdout.includes(mark) && stderr.includes(mark))) return;
        this.check = null;
        this.out = { stdout: "", stderr: "" };
        const [, sqlstate, message] = stderr.match(/ERROR: {2}(\w{5}): (.*)/) ?? [];
        if (sqlstate) reject(Object.assign(new Error(message), { sqlstate }));
        else if (this.closed) reject(new Error(`psql ended: ${stderr}`));
        else resolve(stdout.split(mark)[0].trim());
      };
      this.psql.stdin.write(`\\set VERBOSITY verbose\n${sql}\n;\n\\echo ${mark}\n\\warn ${mark}\n`);
    }));
    return this.turn;
  }

  end() {
    open.delete(this);
    this.psql.stdin.end("\\q\n");
    return new Promise((done) => (this.closed ? done() : this.psql.on("close", done)));
  }
}

const quote = (value) =>
  value === null || value === undefined ? "NULL"
    : typeof value === "number" ? String(value)
      : `'${(typeof value === "object" ? JSON.stringify(value) : value).replaceAll("'", "''")}'`;
const insert = (table, row) =>
  `INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.values(row).map(quote)});`;
const at = "2026-12-23T12:00:00Z";
const revisionRow = (lesson, revision, content) => insert("learn_lesson_revisions", {
  lesson_id: lesson.id, revision, content, digest: `\\x${digest(content)}`, reviewed_at: at, published_at: at,
});

const lessonRow = ({ id, slug, kind, event, category, number, position }) =>
  insert("learn_lessons", { id, slug, kind, event, category, case_number: number, position });
const pathRevision = (path, revision, steps, count = steps.length) => [
  insert("learn_path_revisions", { path_id: path.id, revision, texts: path.texts, step_count: count, published_at: at }),
  ...steps.map((step, i) => insert("learn_path_revision_steps", {
    path_id: path.id, revision, position: i + 1, step_id: step.id, minutes: step.minutes, titles: step.titles,
  })),
].join("\n");
const members = Object.values(fixtures.members).slice(0, 2).map((id, i) =>
  insert("members", { id, handle: `fixture_${i}`, handle_normalized: `fixture_${i}`, display_name: `Fixture ${i}` }));

/** What the publication command would send. No pointer is ever written. */
const catalog = [
  "BEGIN;",
  ...fixtures.lessons.flatMap((lesson) => [lessonRow(lesson), ...lesson.revisions.map((row) => revisionRow(lesson, row.revision, row.content))]),
  ...fixtures.paths.flatMap((path) => [
    insert("learn_paths", { id: path.id, slug: path.slug, position: path.position }),
    ...path.steps.map((step) => insert("learn_steps", { id: step.id, path_id: path.id, lesson_id: step.lessonId })),
    pathRevision(path, path.revision, path.steps),
  ]),
  "COMMIT;",
].join("\n");

/** The rejected DDL needs its pointers written by hand. */
const oldCatalog = () => [
  "BEGIN;",
  ...before.fixtures.lessons.flatMap((lesson) => [
    lessonRow(lesson), ...lesson.revisions.map((row) => revisionRow(lesson, row.revision, row.content)),
    `UPDATE learn_lessons SET current_revision = ${quote(lesson.currentRevision)} WHERE id = '${lesson.id}';`,
  ]),
  ...before.fixtures.paths.flatMap((path) => [
    insert("learn_paths", { id: path.id, slug: path.slug, position: path.position, current_revision: 1 }),
    insert("learn_path_revisions", { path_id: path.id, revision: 1, texts: path.texts, published_at: at }),
    ...path.steps.flatMap((step, i) => [
      insert("learn_steps", { id: step.id, path_id: path.id, lesson_id: step.lessonId }),
      insert("learn_path_revision_steps", { path_id: path.id, revision: 1, position: i + 1, step_id: step.id, minutes: step.minutes, titles: step.titles }),
    ]),
  ]),
  "COMMIT;",
].join("\n");

const migrations = "../../../../services/api/migrations/";
const live = () => readdirSync(new URL(migrations, import.meta.url))
  .filter((file) => file.endsWith(".sql")).sort()
  .map((file) => text(migrations + file).split("-- +goose Down")[0]).join("\n");

const tag = `learn_v1_${process.pid}`;
const roles = { api: `${tag}_api`, publisher: `${tag}_publisher` };
const created = [];
let admin;
async function database(name, ...scripts) {
  admin ??= new Session();
  await admin.run(`CREATE DATABASE ${tag}_${name}`);
  created.push(`${tag}_${name}`);
  const session = new Session(`${tag}_${name}`);
  for (const script of scripts) await session.run(script);
  return session;
}
let current;
/** The database under test, shared. Tests roll back or use their own rows. */
const db = () => (current ??= (async () => {
  const session = await database("after", live(), text("./tables.sql"), members.join("\n"), catalog, writer);
  await session.run(`CREATE ROLE ${roles.api}; CREATE ROLE ${roles.publisher};`);
  await session.run(`\\set api ${roles.api}\n\\set publisher ${roles.publisher}\n${text("./grants.sql")}`);
  return session;
})());
const connect = async () => { await db(); return new Session(`${tag}_after`); };

after(async () => {
  if (!admin) return;
  for (const session of [...open]) if (session !== admin) await session.end();
  for (const name of created) await admin.run(`DROP DATABASE ${name} WITH (FORCE)`);
  for (const role of Object.values(roles)) await admin.run(`DROP ROLE IF EXISTS ${role}`);
  await admin.end();
});

/** Runs inside a transaction that is always rolled back. */
async function tried(session, sql) {
  await session.run("BEGIN");
  try { return await session.run(sql); } finally { await session.run("ROLLBACK"); }
}
const refused = (session, sql, sqlstate, message = /./) =>
  assert.rejects(tried(session, sql), (error) => {
    assert.equal(error.sqlstate, sqlstate, `${sql}\n${error.message}`);
    assert.match(error.message, message);
    return true;
  });

/** Resolves once the server reports that `waiting` waits for `holding`. */
async function blocked(waiting, holding) {
  const watcher = await db();
  for (let i = 0; i < 400; i++) {
    if ((await watcher.run(`SELECT ${holding} = ANY (pg_blocking_pids(${waiting}))`)) === "t") return;
    await new Promise((done) => setTimeout(done, 10));
  }
  assert.fail("the second session never waited");
}
const pid = (session) => session.run("SELECT pg_backend_pid()");

// The write transaction of README.md, in SQL. BE5 writes it in Go.
const writer = `
CREATE FUNCTION test_save(m uuid, p uuid, s uuid, op uuid, body text, expected integer, claimed integer) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE have integer; lesson uuid; receipt record;
BEGIN
    INSERT INTO learn_path_progress (member_id, path_id, revision, started_at) VALUES (m, p, 0, now()) ON CONFLICT DO NOTHING;
    SELECT revision INTO have FROM learn_path_progress WHERE member_id = m AND path_id = p FOR UPDATE;
    SELECT * INTO receipt FROM learn_receipts WHERE member_id = m AND operation_id = op;
    IF FOUND THEN
        IF receipt.digest = sha256(body::bytea) THEN RETURN 'REPLAY ' || receipt.revision; END IF;
        RAISE EXCEPTION 'ID_REUSED' USING ERRCODE = 'LE001';
    END IF;
    SELECT lesson_id INTO lesson FROM learn_steps WHERE path_id = p AND id = s;
    IF learn_lock_lesson(lesson) IS NULL THEN RAISE EXCEPTION 'LESSON_WITHDRAWN' USING ERRCODE = 'LE001'; END IF;
    IF learn_lock_lesson(lesson) <> claimed THEN RAISE EXCEPTION 'LESSON_CHANGED' USING ERRCODE = 'LE001'; END IF;
    IF have <> expected THEN RAISE EXCEPTION 'STALE_REVISION %', have USING ERRCODE = 'LE001'; END IF;
    UPDATE learn_path_progress SET revision = have + 1, position_step_id = s, position_lesson_id = lesson,
        position_revision = claimed, position_move = 0, position_at = now() WHERE member_id = m AND path_id = p;
    INSERT INTO learn_receipts VALUES (m, op, sha256(body::bytea), have + 1, now());
    RETURN 'APPLIED ' || have + 1;
END;
$$;`;
const save = (member, path, step, { operation = op(), body = operation, expected = 0, claimed = 1 } = {}) =>
  `SELECT test_save('${member}', '${path.id}', '${step.id}', '${operation}', '${body}', ${expected}, ${claimed})`;

/** A new published lesson with a path of its own, so no test shares rows. */
let extra = 0;
async function example() {
  const n = String(++extra).padStart(3, "0");
  const lesson = { ...secondLayer, id: `70000000-0000-4000-8000-000000001${n}`, slug: `example-${n}`, position: 1000 + extra };
  const step = { id: `83000000-0000-4000-8000-000000000${n}`, minutes: null, titles: { PT_BR: "Exemplo", EN: "Example" } };
  const path = { id: `80000000-0000-4000-8000-000000001${n}`, slug: `example-${n}`, position: 1000 + extra, texts: cfop.texts };
  const content = secondLayer.revisions[0].content;
  await (await db()).run([
    "BEGIN;", lessonRow(lesson), revisionRow(lesson, 1, content),
    insert("learn_paths", { id: path.id, slug: path.slug, position: path.position }),
    insert("learn_steps", { id: step.id, path_id: path.id, lesson_id: lesson.id }),
    pathRevision(path, 1, [step]), "COMMIT;",
  ].join("\n"));
  return {
    lesson, step, path,
    publish: (revision) => revisionRow(lesson, revision, content),
    withdraw: (revision = 1) => `UPDATE learn_lesson_revisions SET withdrawn_at = now() WHERE lesson_id = '${lesson.id}' AND revision = ${revision}`,
    pointer: async () => (await db()).run(`SELECT coalesce(current_revision::text, 'null') FROM learn_lessons WHERE id = '${lesson.id}'`),
    progress: async (member = A) => (await db()).run(
      `SELECT revision, position_revision FROM learn_path_progress WHERE member_id = '${member}' AND path_id = '${path.id}'`),
  };
}

// --- The review's statements, before and after --------------------------------

const attacks = {
  "leave the pointer on a withdrawn revision":
    `UPDATE learn_lesson_revisions SET withdrawn_at = now() WHERE lesson_id = '${sune.id}' AND revision = 1;
     UPDATE learn_lessons SET current_revision = 1 WHERE id = '${sune.id}'`,
  "rename a published lesson": `UPDATE learn_lessons SET slug = 'synthetic-renamed' WHERE id = '${sune.id}'`,
  "move a published lesson to another set": `UPDATE learn_lessons SET category = 'PLL', case_number = 127 WHERE id = '${sune.id}'`,
  "give a step another lesson": `UPDATE learn_steps SET lesson_id = '${unpublished.id}' WHERE id = '${beginner.steps[0].id}'`,
  "rewrite the texts of a published path": `UPDATE learn_path_revisions SET texts = '{"PT_BR":null,"EN":null}' WHERE path_id = '${beginner.id}'`,
  "rewrite a published step title": `UPDATE learn_path_revision_steps SET titles = '{"PT_BR":"x","EN":"x"}' WHERE path_id = '${beginner.id}'`,
  "drop a step from a published path": `DELETE FROM learn_path_revision_steps WHERE path_id = '${cfop.id}' AND step_id = '${suneStep.id}'`,
};
const emptyRevision = (revision) => insert("learn_lesson_revisions", {
  lesson_id: antiSune.id, revision, content: {}, digest: `\\x${"00".repeat(32)}`, reviewed_at: at, published_at: at,
});

test("before · the rejected DDL accepts every statement of the review", { skip: skip || noBefore }, async () => {
  const session = await database("before", live(), before.tables, members.join("\n"), oldCatalog());
  for (const sql of Object.values(attacks)) await tried(session, sql);
  await tried(session, emptyRevision(7));
  assert.equal(await tried(session, `UPDATE learn_lesson_revisions SET withdrawn_at = now() WHERE lesson_id = '${sune.id}';
    SELECT current_revision FROM learn_lessons WHERE id = '${sune.id}'`), "1");
  await tried(session, insert("learn_path_progress", {
    member_id: A, path_id: cfop.id, revision: 1, started_at: at, position_step_id: suneStep.id, position_revision: 999, position_move: 0, position_at: at,
  }));
  for (const texts of [["PT_BR", "EN"], { PT_BR: null, EN: null }])
    await tried(session, insert("learn_path_revisions", { path_id: cfop.id, revision: 2, texts, published_at: at }));
  await session.end();
});

test("after · each of them is refused by the database itself", { skip }, async () => {
  const session = await db();
  for (const [name, sql] of Object.entries(attacks)) await refused(session, sql, "23001").catch((error) => assert.fail(`${name}: ${error.message}`));
  await refused(session, emptyRevision(7), "23001", /in order/);
  await refused(session, emptyRevision(2), "23514", /learn_lesson_revisions_content/);
  await refused(session, `DELETE FROM learn_lesson_revisions WHERE lesson_id = '${sune.id}'`, "23001");
  await refused(session, `UPDATE learn_lesson_revisions SET content = content || '{"x":1}' WHERE lesson_id = '${sune.id}'`, "23001");
  await refused(session, `UPDATE learn_lesson_revisions SET withdrawn_at = now() WHERE lesson_id = '${sune.id}';
    UPDATE learn_lesson_revisions SET withdrawn_at = NULL WHERE lesson_id = '${sune.id}'`, "23001");
  // Editorial order is the one thing that may change.
  await tried(session, `UPDATE learn_lessons SET position = 900 WHERE id = '${sune.id}'`);
});

test("after · localized text is an object with both languages and no blanks", { skip }, async () => {
  const session = await db();
  const localized = (value, keys) => session.run(`SELECT learn_localized(${value === null ? "NULL" : `${quote(JSON.stringify(value))}::jsonb`}, ${keys})`);
  const good = { title: "a", summary: "b" };
  assert.equal(await localized({ PT_BR: good, EN: good }, "'{title,summary}'"), "t");
  assert.equal(await localized({ PT_BR: "a", EN: "b" }, "'{}'"), "t");
  for (const value of [
    null, {}, ["PT_BR", "EN"], "x", { PT_BR: null, EN: null }, { PT_BR: good }, { PT_BR: good, EN: { title: "a" } },
    { PT_BR: good, EN: { ...good, title: " \n" } }, { PT_BR: good, EN: { ...good, title: 1 } }, { PT_BR: good, EN: good, FR: good },
  ]) assert.equal(await localized(value, "'{title,summary}'"), "f", JSON.stringify(value));
  for (const value of [{ PT_BR: "a", EN: "" }, { PT_BR: "a", EN: null }, { PT_BR: "a", EN: ["b"] }, { PT_BR: "a" }])
    assert.equal(await localized(value, "'{}'"), "f", JSON.stringify(value));
});

test("after · the pointer always follows the revisions", { skip }, async () => {
  const session = await db();
  const pointers = await session.run("SELECT id, current_revision FROM learn_lessons WHERE id = ANY (ARRAY[" +
    fixtures.lessons.map((lesson) => `'${lesson.id}'`) + "]::uuid[]) ORDER BY id");
  assert.equal(pointers, fixtures.lessons.map((l) => `${l.id}|${l.currentRevision ?? ""}`).sort().join("\n"));
  const { lesson, publish, withdraw, pointer } = await example();
  await session.run(publish(2));
  assert.equal(await pointer(), "2");
  await session.run(withdraw(1)); // An older one goes without touching it.
  assert.equal(await pointer(), "2");
  await session.run(withdraw(2)); // Never falls back.
  assert.equal(await pointer(), "null");
  await refused(session, `UPDATE learn_lessons SET current_revision = 1 WHERE id = '${lesson.id}'`, "23001", /follows/);
  await session.run(publish(3));
  assert.equal(await pointer(), "3");
});

test("after · a path is published whole, with lessons that are open", { skip }, async () => {
  const session = await db();
  const { path, step, lesson, withdraw } = await example();
  const commit = (sql) => `${sql}\nSET CONSTRAINTS ALL IMMEDIATE`;
  await tried(session, commit(pathRevision(path, 2, [step])));
  await refused(session, commit(pathRevision(path, 2, [step], 2)), "23001", /all its steps/);
  await refused(session, commit(pathRevision(path, 3, [step])), "23001", /in order/);
  // A step added to revision 1 after it was published.
  const late = { ...step, id: "83000000-0000-4000-8000-000000000999" };
  await refused(session, commit([
    insert("learn_steps", { id: late.id, path_id: path.id, lesson_id: lesson.id }),
    insert("learn_path_revision_steps", { path_id: path.id, revision: 1, position: 2, step_id: late.id, titles: late.titles }),
  ].join("\n")), "23001", /all its steps/);
  const other = insert("learn_steps", { id: late.id, path_id: path.id, lesson_id: unpublished.id });
  await refused(session, `${other}\n${pathRevision(path, 2, [late])}`, "23001", /published lesson/);
  await refused(session, `${withdraw()};\n${pathRevision(path, 2, [step])}`, "23001", /published lesson/);
});

test("after · a saved position names its own lesson and a real revision", { skip }, async () => {
  const session = await db();
  const row = (extra) => insert("learn_path_progress", {
    member_id: A, path_id: cfop.id, revision: 1, started_at: at, position_step_id: suneStep.id,
    position_lesson_id: sune.id, position_revision: 1, position_move: 0, position_at: at, ...extra,
  });
  await tried(session, row());
  await refused(session, row({ position_revision: 999 }), "23503");
  await refused(session, row({ position_lesson_id: antiSune.id }), "23503");
  await refused(session, row({ position_step_id: beginner.steps[0].id }), "23503");
  await refused(session, row({ position_lesson_id: null }), "23514");
});

// --- Two connections ----------------------------------------------------------

test("after · a write that locked the lesson first commits before the withdrawal", { skip }, async () => {
  const { lesson, path, step, withdraw, pointer, progress } = await example();
  const [member, editor] = [await connect(), await connect()];
  const [memberPid, editorPid] = [await pid(member), await pid(editor)];
  await member.run("BEGIN");
  assert.equal(await member.run(`SELECT learn_lock_lesson('${lesson.id}')`), "1");
  const withdrawal = editor.run(withdraw());
  await blocked(editorPid, memberPid);
  // The editor holds the revision row here, and the write still references it.
  assert.equal(await member.run(save(A, path, step)), "APPLIED 1");
  assert.equal(await pointer(), "1");
  await member.run("COMMIT");
  await withdrawal;
  assert.deepEqual([await pointer(), await progress()], ["null", "1|1"]);
  await Promise.all([member.end(), editor.end()]);
});

test("after · a write that arrives after the withdrawal is refused and leaves no row", { skip }, async () => {
  const { path, step, withdraw, publish, progress } = await example();
  const [member, editor] = [await connect(), await connect()];
  const [memberPid, editorPid] = [await pid(member), await pid(editor)];
  const race = async (sql, claimed, message) => {
    await editor.run("BEGIN");
    await editor.run(sql);
    const write = member.run(save(A, path, step, { claimed }));
    const outcome = message ? assert.rejects(write, { message }) : write;
    await blocked(memberPid, editorPid);
    await editor.run("COMMIT");
    return outcome;
  };
  await race(withdraw(), 1, "LESSON_WITHDRAWN");
  assert.equal(await progress(), "");
  await race(publish(2), 1, "LESSON_CHANGED");
  assert.equal(await progress(), "");
  assert.equal(await race(publish(3), 3), "APPLIED 1");
  assert.equal(await progress(), "1|3");
  // An accepted write still replays after its lesson is gone.
  const saved = { operation: op(), expected: 1, claimed: 3 };
  assert.equal(await member.run(save(A, path, step, saved)), "APPLIED 2");
  await editor.run(withdraw(3));
  assert.equal(await member.run(save(A, path, step, saved)), "REPLAY 2");
  await Promise.all([member.end(), editor.end()]);
});

test("after · two publishers, and a path that races a withdrawal, take turns", { skip }, async () => {
  const { path, step, publish, withdraw, pointer } = await example();
  const [one, two] = [await connect(), await connect()];
  const [onePid, twoPid] = [await pid(one), await pid(two)];
  await one.run("BEGIN");
  await one.run(publish(2));
  const second = assert.rejects(two.run(publish(2)), { sqlstate: "23001" });
  await blocked(twoPid, onePid);
  await one.run("COMMIT");
  await second;
  // Withdrawing revision 1 while revision 3 is on its way keeps the new pointer.
  await one.run("BEGIN");
  await one.run(publish(3));
  const older = two.run(withdraw(2));
  await blocked(twoPid, onePid);
  await one.run("COMMIT");
  await older;
  assert.equal(await pointer(), "3");
  await one.run("BEGIN");
  await one.run(withdraw(3));
  const revise = assert.rejects(two.run(`BEGIN;\n${pathRevision(path, 2, [step])}`), { message: "a path step needs a published lesson" });
  await blocked(twoPid, onePid);
  await one.run("COMMIT");
  await revise;
  await two.run("ROLLBACK");
  await Promise.all([one.end(), two.end()]);
});

test("after · eight copies, eight devices and one ID on two paths", { skip }, async () => {
  const { path, step } = await example();
  const other = await example();
  const sessions = await Promise.all(Array.from({ length: 8 }, connect));
  const tally = async (statement) => {
    const results = await Promise.all(sessions.map((session, i) => session.run(statement(i)).catch((error) => error.message)));
    return Object.fromEntries([...new Set(results)].sort().map((result) => [result, results.filter((r) => r === result).length]));
  };
  const same = op();
  assert.deepEqual(await tally(() => save(B, path, step, { operation: same })), { "APPLIED 1": 1, "REPLAY 1": 7 });
  assert.deepEqual(await tally(() => save(B, path, step, { expected: 1 })), { "APPLIED 2": 1, "STALE_REVISION 2": 7 });
  // The loser fails on the receipt key or reads it, and a retry says ID_REUSED.
  const shared = op();
  const bodies = [save(B, path, step, { operation: shared, body: "one", expected: 2 }), save(B, other.path, other.step, { operation: shared, body: "two" })];
  const results = await Promise.allSettled(bodies.map((sql, i) => sessions[i].run(sql)));
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
  const lost = results.findIndex(({ status }) => status === "rejected");
  assert.ok(["23505", "LE001"].includes(results[lost].reason.sqlstate));
  await assert.rejects(sessions[lost].run(bodies[lost]), { message: "ID_REUSED" });
  await Promise.all(sessions.map((session) => session.end()));
});

// --- Writers ------------------------------------------------------------------

test("after · each role reaches only its own side", { skip }, async () => {
  const { lesson, path, step, publish, withdraw } = await example();
  const [api, publisher] = [await connect(), await connect()];
  await api.run(`SET ROLE ${roles.api}`);
  await publisher.run(`SET ROLE ${roles.publisher}`);
  assert.equal(await tried(api, save(A, path, step)), "APPLIED 1"); // Through learn_lock_lesson.
  for (const sql of [
    publish(2), withdraw(), `UPDATE learn_lessons SET position = 1 WHERE id = '${lesson.id}'`,
    `SELECT FROM learn_lessons WHERE id = '${lesson.id}' FOR SHARE`, `DELETE FROM learn_steps WHERE id = '${step.id}'`,
  ]) await refused(api, sql, "42501");
  await tried(publisher, `${publish(2)}\n${withdraw(2)}`);
  await tried(publisher, `${pathRevision(path, 2, [step])}\nSET CONSTRAINTS ALL IMMEDIATE`);
  for (const sql of [
    "SELECT FROM learn_path_progress", "SELECT FROM learn_marks", "SELECT FROM learn_receipts", "SELECT FROM learn_steps_done",
    `UPDATE learn_lessons SET slug = 'renamed' WHERE id = '${lesson.id}'`, `SELECT learn_lock_lesson('${lesson.id}')`,
  ]) await refused(publisher, sql, "42501");
  await refused(publisher, `UPDATE learn_lessons SET current_revision = NULL WHERE id = '${lesson.id}'`, "23001");
  await Promise.all([api.end(), publisher.end()]);
});

test("after · deleting a member takes the private rows and nothing else", { skip }, async () => {
  const session = await db();
  const { path, step } = await example();
  const left = await tried(session, `${save(A, path, step)};
    ${insert("learn_steps_done", { member_id: A, path_id: path.id, step_id: step.id, done_at: at })}
    ${insert("learn_marks", { member_id: A, lesson_id: sune.id, mark: "LEARNED", revision: 1, updated_at: at })}
    DELETE FROM members WHERE id = '${A}';
    SELECT (SELECT count(*) FROM learn_path_progress WHERE member_id = '${A}') + (SELECT count(*) FROM learn_steps_done WHERE member_id = '${A}')
      + (SELECT count(*) FROM learn_marks WHERE member_id = '${A}') + (SELECT count(*) FROM learn_receipts WHERE member_id = '${A}'),
      (SELECT count(*) FROM learn_steps WHERE id = '${step.id}')`);
  assert.equal(left, "APPLIED 1\n0|1");
});
