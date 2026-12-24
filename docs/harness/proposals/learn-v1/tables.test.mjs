// LEARN-R4 on a real PostgreSQL, with sessions that wait for each other. It
// creates its own databases and roles and drops them. Give it any command that
// opens psql as a superuser of a disposable server:
//   docker run -d --name learn-v1-pg --tmpfs /var/lib/postgresql/data \
//     -e POSTGRES_PASSWORD=synthetic postgres:17-alpine
//   LEARN_PSQL="docker exec -i learn-v1-pg psql -U postgres" \
//     node --test docs/harness/proposals/learn-v1/tables.test.mjs
// With a native client whose path has spaces, use a JSON array of arguments.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { digest } from "./reference.mjs";
import { Session, command, lines, open } from "./psql.mjs";
import { before, beforeR2, json, noBefore, noBeforeR2, op, text } from "./support.mjs";

const psql = command(process.env.LEARN_PSQL);
const skip = psql ? false : "LEARN_PSQL is not set, so no DDL ran";
const fixtures = json("./fixtures.json");
const { A, B } = fixtures.members;
const [sune, antiSune, secondLayer, , unpublished] = fixtures.lessons;
const [beginner, cfop] = fixtures.paths;
const suneStep = cfop.steps[1];

// --- Rows and databases -------------------------------------------------------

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
const catalogMigration = "00006_learn_catalog.sql";
const progressMigration = "00007_learn_progress.sql";
const migrationFiles = readdirSync(new URL(migrations, import.meta.url)).filter((file) => file.endsWith(".sql")).sort();
const up = (file) => text(migrations + file).split("-- +goose Down")[0];
const normalizedUp = (file) => up(file).replace(/^-- \+goose (?:Up|StatementBegin|StatementEnd)\n/gm, "").trim();
function live() {
  assertLearnMigrations();
  return migrationFiles.map(up).join("\n");
}
// The historical controls install rejected Learn DDL on the schema before Learn.
const preCatalog = () => {
  const index = migrationFiles.indexOf(catalogMigration);
  assert.ok(index > 0, "expected the catalog migration after the base migrations");
  return migrationFiles.slice(0, index).map(up).join("\n");
};

function assertLearnMigrations() {
  const proposal = text("./tables.sql");
  const catalogStart = proposal.indexOf("-- Both languages");
  const progressStart = proposal.indexOf("CREATE TABLE learn_paths (");
  const hardeningStart = proposal.indexOf("-- The other functions run");
  assert.ok(catalogStart >= 0 && catalogStart < progressStart && progressStart < hardeningStart,
    "expected catalog, path and shared hardening sections");

  const hardening = proposal.slice(hardeningStart);
  const approved = proposal.slice(catalogStart, progressStart) + hardening;
  assert.ok(migrationFiles.includes(catalogMigration), "expected the live catalog migration");
  assert.equal(normalizedUp(catalogMigration), approved.trim(), "catalog migration differs from the approved DDL");

  // The progress migration applies the shared hardening to its own functions.
  // Verify the entire Up section without reapplying the proposal DDL.
  const progress = proposal.slice(progressStart, hardeningStart);
  const functions = [...progress.matchAll(/^CREATE FUNCTION (learn_\w+)\(/gm)].map(([, name]) => quote(name));
  assert.ok(functions.length > 0, "expected path functions to harden");
  const match = "p.proname LIKE 'learn\\_%'";
  const parts = hardening.split(match);
  assert.equal(parts.length, 2, "expected one function selector in the shared hardening");
  const approvedProgress = progress + parts.join(`p.proname IN (${functions.join(", ")})`);
  assert.ok(migrationFiles.includes(progressMigration), "expected the live progress migration");
  assert.equal(normalizedUp(progressMigration), approvedProgress.trim(), "progress migration differs from the approved DDL");
}

const tag = `learn_v1_${process.pid}`;
const roles = { owner: `${tag}_owner`, api: `${tag}_api`, publisher: `${tag}_publisher`, outsider: `${tag}_outsider` };
const created = [];
let admin;
const start = () => (admin ??= (async () => {
  const session = new Session(psql);
  // Plain roles. Nothing below depends on a superuser owning the tables.
  for (const role of Object.values(roles)) await session.run(`CREATE ROLE ${role}`);
  return session;
})());
/** Scripts run as the owner, the way a migrator would. The session returns as superuser. */
async function database(name, ...scripts) {
  const server = await start();
  await server.run(`CREATE DATABASE ${tag}_${name}`);
  created.push(`${tag}_${name}`);
  const session = new Session(psql, `${tag}_${name}`);
  await session.run(`GRANT CREATE ON SCHEMA public TO ${roles.owner}; SET ROLE ${roles.owner}`);
  for (const script of scripts) await session.run(script);
  await session.run("RESET ROLE");
  return session;
}
const grants = (sql) => `\\set api ${roles.api}\n\\set publisher ${roles.publisher}\n${sql}`;
let current;
/** The database under test, shared. Tests roll back or use their own rows. */
const db = () => (current ??= database("after", live(), grants(text("./grants.sql")), members.join("\n"), catalog, writer));
const connect = async () => { await db(); return new Session(psql, `${tag}_after`); };
const as = async (role) => { const session = await connect(); await session.run(`SET ROLE ${roles[role]}`); return session; };

after(async () => {
  if (!admin) return;
  const server = await admin;
  // Dropping first ends every backend, so a failed test that left one waiting
  // for a lock cannot hold up the exit.
  for (const name of created) await server.run(`DROP DATABASE ${name} WITH (FORCE)`);
  for (const session of [...open]) if (session !== server) await session.end();
  for (const role of Object.values(roles)) await server.run(`DROP ROLE IF EXISTS ${role}`);
  assert.equal(await server.run(`SELECT (SELECT count(*) FROM pg_database WHERE datname LIKE '${tag}%') + (SELECT count(*) FROM pg_roles WHERE rolname LIKE '${tag}%')`), "0");
  await server.end();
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
  const session = await database("before", preCatalog(), before.tables, members.join("\n"), oldCatalog());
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

test("after · a done step and a mark take the same turns with a withdrawal", { skip }, async () => {
  const claims = {
    done: ({ path, step }) => insert("learn_steps_done", { member_id: A, path_id: path.id, step_id: step.id, done_at: at }),
    mark: ({ lesson }) => insert("learn_marks", { member_id: A, lesson_id: lesson.id, mark: "LEARNED", revision: 1, updated_at: at }),
  };
  const [member, editor] = [await as("api"), await as("publisher")];
  const [memberPid, editorPid] = [await pid(member), await pid(editor)];
  for (const [kind, claim] of Object.entries(claims)) {
    const stored = async ({ path, lesson }) => (await db()).run(kind === "done"
      ? `SELECT count(*) FROM learn_steps_done WHERE path_id = '${path.id}'`
      : `SELECT count(*) FROM learn_marks WHERE lesson_id = '${lesson.id}'`);
    const begin = async ({ path }) => {
      await member.run("BEGIN");
      if (kind === "done") await member.run(insert("learn_path_progress", { member_id: A, path_id: path.id, revision: 1, started_at: at }));
    };
    const lock = ({ lesson }) => member.run(`SELECT coalesce(learn_lock_lesson('${lesson.id}')::text, 'null')`);

    const first = await example();
    await begin(first);
    assert.equal(await lock(first), "1");
    const withdrawal = editor.run(first.withdraw());
    await blocked(editorPid, memberPid);
    await member.run(claim(first));
    await member.run("COMMIT");
    await withdrawal;
    assert.deepEqual([await stored(first), await first.pointer()], ["1", "null"], kind);

    const second = await example();
    await editor.run("BEGIN");
    await editor.run(second.withdraw());
    await begin(second);
    const late = lock(second);
    await blocked(memberPid, editorPid);
    await editor.run("COMMIT");
    assert.equal(await late, "null", kind);
    await member.run("ROLLBACK");
    assert.deepEqual([await stored(second), await second.progress()], ["0", ""], kind);
  }
  await Promise.all([member.end(), editor.end()]);
});

test("after · creating a path twice never replaces it, also at the same time", { skip }, async () => {
  const session = await db();
  const { path, step } = await example();
  const row = (extra) => insert("learn_paths", { id: path.id, slug: path.slug, position: path.position, ...extra });
  const free = { id: "80000000-0000-4000-8000-000000009001", slug: "free", position: 9001 };
  const stored = () => session.run(`SELECT p.slug, p.position, p.current_revision, r.texts, r.step_count
    FROM learn_paths p JOIN learn_path_revisions r ON (r.path_id, r.revision) = (p.id, p.current_revision) WHERE p.id = '${path.id}'`);
  const saved = { operation: op() };
  assert.equal(await session.run(save(A, path, step, saved)), "APPLIED 1");
  const before = await stored();
  // Published, so the guard answers before the unique key does.
  await refused(session, row({ slug: free.slug, position: free.position }), "23001", /follows/);
  await refused(session, row({ id: free.id, position: free.position }), "23505", /learn_paths_slug_key/);
  await refused(session, row({ id: free.id, slug: free.slug }), "23505", /learn_paths_position_key/);
  await refused(session, pathRevision({ ...path, texts: beginner.texts }, 1, [step]), "23001", /in order/);
  assert.equal(await stored(), before);
  assert.equal(await session.run(save(A, path, step, saved)), "REPLAY 1");
  // The same three keys hold for a lesson.
  for (const taken of [{ id: sune.id }, { slug: sune.slug }, { category: sune.category, number: sune.number }])
    await assert.rejects(tried(session, lessonRow({ ...sune, id: free.id, slug: free.slug, number: 9001, ...taken })), (error) => ["23001", "23505"].includes(error.sqlstate));

  const [one, two] = [await as("publisher"), await as("publisher")];
  const [onePid, twoPid] = [await pid(one), await pid(two)];
  await one.run("BEGIN");
  await one.run(insert("learn_paths", free));
  const second = assert.rejects(two.run(insert("learn_paths", { ...free, slug: "other", position: 9002 })), { sqlstate: "23505" });
  await blocked(twoPid, onePid);
  await one.run("COMMIT");
  await second;
  assert.equal(await session.run(`SELECT slug, position FROM learn_paths WHERE id = '${free.id}'`), "free|9001");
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

/** Every privilege that exists, not only the ones a test thought of. */
const privileges = `
  SELECT 'table', c.relname, string_agg(p, ',' ORDER BY p)
  FROM pg_class c, unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
    AND CASE WHEN c.relkind = 'S' THEN p IN ('SELECT', 'UPDATE') AND has_sequence_privilege(:'role', c.oid, p) ELSE has_table_privilege(:'role', c.oid, p) END
  GROUP BY 1, 2
  UNION ALL SELECT 'column', a.attrelid::regclass || '.' || a.attname, string_agg(p, ',' ORDER BY p)
  FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid, unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
    AND has_column_privilege(:'role', a.attrelid, a.attnum, p) AND NOT has_table_privilege(:'role', a.attrelid, p)
  GROUP BY 1, 2
  UNION ALL SELECT 'function', p.oid::regprocedure::text, 'EXECUTE' FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'learn%' AND has_function_privilege(:'role', p.oid, 'EXECUTE')
  UNION ALL SELECT 'schema', 'public', 'CREATE' WHERE has_schema_privilege(:'role', 'public', 'CREATE')
  UNION ALL SELECT 'member of', r.rolname, '' FROM pg_roles r WHERE r.rolname <> :'role' AND pg_has_role(:'role', r.oid, 'MEMBER')
  UNION ALL SELECT 'attribute', 'elevated', '' FROM pg_roles r
  WHERE r.rolname = :'role' AND (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication)
  ORDER BY 1, 2`;
const catalogTables = ["learn_lesson_revisions", "learn_lessons", "learn_path_revision_steps", "learn_path_revisions", "learn_paths", "learn_steps"];
const granted = {
  api: [
    ["function", "learn_lock_lesson(uuid)", "EXECUTE"],
    ...catalogTables.map((name) => ["table", name, "SELECT"]),
    ["table", "learn_marks", "INSERT,SELECT,UPDATE"],
    ["table", "learn_path_progress", "INSERT,SELECT,UPDATE"],
    ["table", "learn_receipts", "DELETE,INSERT,SELECT"],
    ["table", "learn_steps_done", "DELETE,INSERT,SELECT"],
  ],
  publisher: [
    ["column", "learn_lesson_revisions.withdrawn_at", "UPDATE"],
    ...["learn_lessons", "learn_paths"].flatMap((name) => ["current_revision", "position"].map((column) => ["column", `${name}.${column}`, "UPDATE"])),
    ["function", "learn_localized(jsonb,text[])", "EXECUTE"],
    ...catalogTables.map((name) => ["table", name, "INSERT,SELECT"]),
  ],
  outsider: [],
};

test("after · the roles hold exactly the granted privileges and nothing else", { skip }, async () => {
  const session = await db();
  for (const [role, expected] of Object.entries(granted)) {
    const rows = await session.run(`\\set role ${roles[role]}\n${privileges}`);
    assert.deepEqual(rows.split("\n").filter(Boolean).sort(), expected.map((row) => row.join("|")).sort(), role);
  }
  // Nobody can pass a privilege on, and PUBLIC, which is role 0, has none.
  assert.equal(await session.run(`
    SELECT c.relname, a.grantee::regrole FROM pg_class c, aclexplode(c.relacl) a
    WHERE c.relname LIKE 'learn%' AND a.grantee <> c.relowner AND (a.is_grantable OR a.grantee = 0)
    UNION ALL SELECT p.proname, a.grantee::regrole FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    WHERE p.proname LIKE 'learn%' AND a.grantee <> p.proowner AND (a.is_grantable OR a.grantee = 0)`), "");
});

test("after · the elevated function is deployed with a fixed path, table, owner and callers", { skip }, async () => {
  const session = await db();
  const functions = await session.run(`
    SELECT p.proname, p.prosecdef, array_to_string(p.proconfig, ';'), p.proowner::regrole, o.rolsuper
    FROM pg_proc p JOIN pg_roles o ON o.oid = p.proowner
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'learn%' ORDER BY p.prosecdef DESC, p.proname`);
  const [lock, ...rest] = functions.split("\n");
  assert.equal(lock, `learn_lock_lesson|t|search_path=pg_catalog, pg_temp|${roles.owner}|f`);
  assert.equal(rest.length, 10);
  for (const row of rest) assert.match(row, new RegExp(`^learn_\\w+\\|f\\|search_path=pg_catalog, public, pg_temp\\|${roles.owner}\\|f$`));
  assert.match(await session.run("SELECT prosrc FROM pg_proc WHERE proname = 'learn_lock_lesson'"), /FROM public\.learn_lessons AS l WHERE l\.id = lesson FOR SHARE/);
  assert.equal(await session.run(`SELECT count(*) FROM pg_class WHERE relname LIKE 'learn%' AND relkind = 'r' AND relowner <> '${roles.owner}'::regrole`), "0");
  const { lesson } = await example();
  const call = `SELECT learn_lock_lesson('${lesson.id}')`;
  for (const role of ["publisher", "outsider"]) {
    const other = await as(role);
    await refused(other, call, "42501", /learn_lock_lesson/);
    await other.end();
  }
});

/** What a role with nothing but TEMP can put in front of a catalog table. */
const decoys = (lesson) => ({
  api: `CREATE TEMP TABLE learn_lessons (id uuid, current_revision integer);
    INSERT INTO pg_temp.learn_lessons VALUES ('${lesson.id}', 99);
    GRANT ALL ON pg_temp.learn_lessons TO PUBLIC;
    SELECT learn_lock_lesson('${lesson.id}')`,
  publisher: `CREATE TEMP TABLE learn_lesson_revisions (lesson_id uuid, revision integer, withdrawn_at timestamptz);
    UPDATE learn_lessons SET current_revision = NULL WHERE id = '${lesson.id}'`,
});

test("before R2 · a temporary table stands in for the catalog", { skip: skip || noBeforeR2 }, async () => {
  const session = await database("r1", preCatalog(), beforeR2.tables, grants(beforeR2.grants), members.join("\n"), catalog);
  assert.equal(await session.run("SELECT array_to_string(proconfig, ';') FROM pg_proc WHERE proname = 'learn_lock_lesson'"), 'search_path="$user", public');
  await session.run(`SET ROLE ${roles.api}`);
  assert.equal(await tried(session, decoys(sune).api), "99");
  await session.run(`SET ROLE ${roles.publisher}`);
  await tried(session, decoys(sune).publisher); // A withdrawal without a withdrawal.
  await session.end();
});

test("after · no temporary table or caller path changes what a function reads", { skip }, async () => {
  const { lesson } = await example();
  const [api, publisher] = [await as("api"), await as("publisher")];
  assert.equal(await tried(api, decoys(lesson).api), "1");
  assert.equal(await tried(api, `SET LOCAL search_path = pg_temp; SELECT public.learn_lock_lesson('${lesson.id}')`), "1");
  await refused(publisher, decoys(lesson).publisher, "23001", /follows/);
  await Promise.all([api.end(), publisher.end()]);
});

test("after · another schema gets functions bound to itself", { skip }, async () => {
  // The Go migrator pins current_schema(), which may be the role's own schema.
  const session = await database("schema");
  await session.run(`CREATE SCHEMA app AUTHORIZATION ${roles.owner}; SET ROLE ${roles.owner}; SET search_path = app`);
  for (const sql of [live(), grants(text("./grants.sql")), members.join("\n"), catalog]) await session.run(sql);
  await session.run(`RESET ROLE; CREATE TABLE public.learn_lessons AS SELECT id, 99 AS current_revision FROM app.learn_lessons; SET search_path = public`);
  assert.equal(await session.run(`SELECT app.learn_lock_lesson('${sune.id}')`), "1");
  assert.equal(await session.run("SELECT DISTINCT array_to_string(proconfig, ';') FROM pg_proc WHERE pronamespace = 'app'::regnamespace AND proname LIKE 'learn%' ORDER BY 1"),
    "search_path=pg_catalog, app, pg_temp\nsearch_path=pg_catalog, pg_temp");
  await session.end();
});

test("after · each role reaches only its own side", { skip }, async () => {
  const { lesson, path, step, publish, withdraw } = await example();
  const [api, publisher] = [await as("api"), await as("publisher")];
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

// --- Harness ------------------------------------------------------------------

// Stands in for native psql on Windows: every line ends with CRLF and the pair
// is split between two writes. A simulation, not a Windows run.
const windows = `const [c, ...a] = process.argv.slice(1);
const p = require("node:child_process").spawn(c, a, { stdio: ["inherit", "pipe", "pipe"] });
for (const n of ["stdout", "stderr"]) {
  let held = "";
  p[n].setEncoding("utf8").on("data", (d) => {
    d = held + d;
    held = d.endsWith("\\r") ? "\\r" : ""; // Half of a pair that a native client already split.
    for (const part of d.slice(0, d.length - held.length).replace(/\\r?\\n/g, "\\r\\n").split(/(?<=\\r)/)) process[n].write(part);
  }).on("end", () => process[n].write(held));
}
p.on("close", (code) => { process.exitCode = code ?? 1; });`;

test("harness · CRLF from psql changes no result, error or carriage return in data", { skip }, async () => {
  await start();
  const session = new Session([process.execPath, "-e", windows, ...psql]);
  assert.equal(await session.run("SELECT * FROM (VALUES (1, 'a'), (2, 'b')) AS v; SELECT 3"), "1|a\n2|b\n3");
  assert.ok(session.raw.stdout.includes("1|a\r\n2|b\r\n"), "the client did not send CRLF");
  assert.equal(await session.run("SELECT 'a' || chr(13) || 'b'"), "a\rb");
  await assert.rejects(session.run("SELECT 1/0"), { sqlstate: "22012", message: "division by zero" });
  assert.ok(session.raw.stderr.includes("division by zero\r\n"));
  await session.end();
});

test("harness · only the CRLF pair is normalized, and a command may have spaces", () => {
  assert.equal(lines("a\r\nb\rc\n\r\n"), "a\nb\rc\n\n");
  assert.deepEqual(command("docker exec -i pg psql"), ["docker", "exec", "-i", "pg", "psql"]);
  assert.deepEqual(command('["C:\\\\Program Files\\\\psql.exe", "-U", "postgres"]'), ["C:\\Program Files\\psql.exe", "-U", "postgres"]);
  assert.equal(command(undefined), null);
});
