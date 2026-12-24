// Runs schema.sql on a real PostgreSQL. The probe_* functions are a test-only
// reading of the transactions in README.md. No service or migration uses them.
// Skipped unless DM_DATABASE_URL names a disposable server on this machine:
//   DM_DATABASE_URL=postgres://postgres@127.0.0.1:55516/postgres
//   DM_PSQL=path/to/psql when it is not on PATH
// It creates one new database and drops only that one.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const url = process.env.DM_DATABASE_URL;
const options = { skip: url ? false : "DM_DATABASE_URL is not set" };
const psql = process.env.DM_PSQL ?? "psql";
const name = `dm_probe_${randomBytes(6).toString("hex")}`;
if (url) {
  assert.match(
    new URL(url).hostname,
    /^(127\.0\.0\.1|localhost|\[::1\])$/,
    "use a disposable server on this machine",
  );
}
const target = () => {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.href;
};
const lf = (text) => text.replace(/\r\n/g, "\n");
const read = (path) => lf(readFileSync(new URL(path, import.meta.url), "utf8"));
const args = (db) => ["-X", "-q", "-A", "-t", "-d", db];

function script(db, sql, ...extra) {
  const run = spawnSync(
    psql,
    [...args(db), "-v", "ON_ERROR_STOP=1", ...extra],
    {
      input: sql,
      encoding: "utf8",
      env: { ...process.env, PGCLIENTENCODING: "UTF8" },
    },
  );
  assert.equal(run.status, 0, run.error?.message ?? run.stderr);
  return lf(run.stdout).trim();
}

// One connection that keeps its transaction between statements.
const sessions = [];
function connect() {
  const child = spawn(psql, args(target()), { stdio: "pipe" });
  let out = "";
  let waiting = null;
  let count = 0;
  const settle = () => {
    const match = waiting && out.match(waiting.end);
    if (!match) return;
    const rows = out.slice(0, match.index).trim();
    out = out.slice(match.index + match[0].length);
    const { resolve } = waiting;
    waiting = null;
    resolve(match[1] === "00000" ? rows : `SQLSTATE ${match[1]}`);
  };
  child.stdout.setEncoding("utf8").on("data", (text) => {
    out = lf(out + text);
    settle();
  });
  child.stderr.resume();
  const run = (sql) =>
    new Promise((resolve) => {
      assert.equal(waiting, null, "one statement at a time");
      const mark = `end-${++count}`;
      waiting = { resolve, end: new RegExp(`^${mark} (\\w+)\\n`, "m") };
      child.stdin.write(`${sql};\n\\echo ${mark} :SQLSTATE\n`);
    });
  const session = {
    run,
    close: () =>
      new Promise((resolve) => {
        child.on("close", resolve);
        child.stdin.end("\\q\n");
      }),
  };
  sessions.push(session);
  return session;
}

const id = (n) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [A, B, C, D] = [1, 2, 3, 4].map(id);
let events = 100;
const next = () => id(++events);

// probe_contacts stands in for the undecided eligibility and authorization port.
const probe = `
CREATE TABLE probe_contacts (low uuid, high uuid, PRIMARY KEY (low, high));

CREATE FUNCTION probe_eligible(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM probe_contacts WHERE low = least(a, b) AND high = greatest(a, b))
    AND (SELECT count(*) = 2 FROM members WHERE id IN (a, b) AND status = 'active')
$$;
CREATE FUNCTION probe_open(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT probe_eligible(a, b)
    AND NOT EXISTS (SELECT 1 FROM social_blocks WHERE (blocker_id, blocked_id) IN ((a, b), (b, a)))
$$;
-- What an access change can add to or remove from the viewer's lists for one pair.
CREATE FUNCTION probe_view(viewer uuid, peer uuid) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT concat_ws(' ',
    (SELECT r.id::text FROM dm_requests r WHERE r.member_low = least(viewer, peer) AND r.member_high = greatest(viewer, peer)
      AND (r.state = 'PENDING' OR (r.state = 'DECLINED' AND r.sender_id = viewer)) AND probe_open(viewer, peer)),
    (SELECT c.id || c.state || EXISTS (SELECT 1 FROM social_blocks WHERE blocker_id = viewer AND blocked_id = peer)
      FROM dm_conversations c WHERE c.member_low = least(viewer, peer) AND c.member_high = greatest(viewer, peer)
      AND probe_eligible(viewer, peer) AND NOT EXISTS (SELECT 1 FROM social_blocks WHERE blocker_id = peer AND blocked_id = viewer)))
$$;
CREATE FUNCTION probe_lock(a uuid, b uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM 1 FROM members WHERE id IN (a, b) ORDER BY id FOR UPDATE; END $$;
CREATE FUNCTION probe_bump(VARIADIC ids uuid[]) RETURNS void LANGUAGE plpgsql AS $$
DECLARE m uuid;
BEGIN
  FOR m IN SELECT DISTINCT i FROM unnest(ids) i ORDER BY i LOOP
    INSERT INTO dm_mailboxes (member_id, revision) VALUES (m, 1)
      ON CONFLICT (member_id) DO UPDATE SET revision = dm_mailboxes.revision + 1;
  END LOOP;
END $$;
CREATE FUNCTION probe_spent(m uuid, b text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM dm_budget_events WHERE member_id = m AND budget = b AND occurred_at > clock_timestamp() - interval '1 day'
$$;
CREATE FUNCTION probe_debit(m uuid, b text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO dm_budget_events (member_id, budget, occurred_at) VALUES (m, b, clock_timestamp())
$$;
CREATE FUNCTION probe_emit(event uuid, recipient uuid, k text, subject uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO dm_outbox (id, recipient_id, kind, subject_id, created_at) VALUES (event, recipient, k, subject, clock_timestamp())
$$;
CREATE FUNCTION probe_cancel(a uuid, b uuid) RETURNS void LANGUAGE sql AS $$
  UPDATE dm_outbox SET cancelled_at = clock_timestamp()
  WHERE delivered_at IS NULL AND cancelled_at IS NULL AND subject_id IN (
    SELECT id FROM dm_requests WHERE member_low = least(a, b) AND member_high = greatest(a, b)
    UNION ALL SELECT id FROM dm_conversations WHERE member_low = least(a, b) AND member_high = greatest(a, b))
$$;
CREATE FUNCTION probe_start(a uuid, b uuid, request uuid, event uuid, contacts int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE refusal text;
BEGIN
  PERFORM probe_lock(a, b);
  refusal := CASE
    WHEN NOT probe_open(a, b) THEN 'UNAVAILABLE'
    WHEN EXISTS (SELECT 1 FROM dm_requests WHERE member_low = least(a, b) AND member_high = greatest(a, b) AND state IN ('PENDING', 'DECLINED'))
      OR EXISTS (SELECT 1 FROM dm_conversations WHERE member_low = least(a, b) AND member_high = greatest(a, b) AND state = 'ACTIVE') THEN 'ROUTE_CHANGED'
    WHEN EXISTS (SELECT 1 FROM dm_contact_pauses WHERE member_id = a AND paused_for_id = b) THEN 'UNAVAILABLE'
    WHEN probe_spent(a, 'CONTACT') >= contacts THEN 'RATE_LIMITED' END;
  IF refusal IS NOT NULL THEN PERFORM probe_debit(a, 'CHECK'); RETURN refusal; END IF;
  INSERT INTO dm_requests (id, member_low, member_high, sender_id, body, state, sent_at)
    VALUES (request, least(a, b), greatest(a, b), a, 'Synthetic request', 'PENDING', clock_timestamp());
  PERFORM probe_debit(a, 'CONTACT');
  PERFORM probe_bump(a, b);
  PERFORM probe_emit(event, b, 'REQUEST_RECEIVED', request);
  RETURN 'OK';
END $$;
CREATE FUNCTION probe_answer(who uuid, request uuid, answer text, event uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r dm_requests; c uuid; at int; peer uuid;
BEGIN
  SELECT * INTO r FROM dm_requests WHERE id = request;
  peer := CASE WHEN who = r.member_low THEN r.member_high ELSE r.member_low END;
  PERFORM probe_lock(who, peer);
  SELECT * INTO r FROM dm_requests WHERE id = request FOR UPDATE;
  IF NOT probe_open(who, peer) OR (r.sender_id = who) <> (answer = 'WITHDRAWN') THEN RETURN 'UNAVAILABLE'; END IF;
  IF r.state = 'WITHDRAWN' THEN RETURN 'UNAVAILABLE'; END IF;
  IF r.state = 'ACCEPTED' OR (r.state = 'DECLINED' AND answer = 'ACCEPTED') THEN RETURN 'REQUEST_ANSWERED'; END IF;
  UPDATE dm_requests SET state = answer WHERE id = request;
  IF answer = 'WITHDRAWN' THEN
    INSERT INTO dm_contact_pauses VALUES (who, peer, clock_timestamp()) ON CONFLICT DO NOTHING;
  ELSIF answer = 'ACCEPTED' THEN
    INSERT INTO dm_conversations VALUES (gen_random_uuid(), r.member_low, r.member_high, 'ACTIVE', 1)
      ON CONFLICT (member_low, member_high) DO UPDATE SET state = 'ACTIVE', last_position = dm_conversations.last_position + 1
      RETURNING id, last_position INTO c, at;
    INSERT INTO dm_participants (conversation_id, member_low, member_high, member_id, last_activity_at)
      SELECT c, r.member_low, r.member_high, m, clock_timestamp() FROM unnest(ARRAY[r.member_low, r.member_high]) m
      ON CONFLICT (conversation_id, member_id) DO UPDATE SET last_activity_at = excluded.last_activity_at;
    INSERT INTO dm_messages VALUES (c, at, r.id, r.sender_id, r.body, r.sent_at, r.shown_at);
    DELETE FROM dm_contact_pauses WHERE (member_id, paused_for_id) IN ((who, peer), (peer, who));
  END IF;
  PERFORM probe_bump(who);
  IF NOT (answer = 'DECLINED' OR r.state = 'DECLINED') THEN PERFORM probe_bump(peer); END IF;
  UPDATE dm_outbox SET cancelled_at = clock_timestamp() WHERE subject_id = request AND delivered_at IS NULL AND cancelled_at IS NULL;
  IF answer = 'ACCEPTED' THEN PERFORM probe_emit(event, peer, 'REQUEST_ACCEPTED', c); END IF;
  RETURN 'OK';
END $$;
CREATE FUNCTION probe_send(a uuid, b uuid, message uuid, event uuid, sends int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE c dm_conversations;
BEGIN
  PERFORM 1 FROM members WHERE id IN (a, b) ORDER BY id FOR NO KEY UPDATE;
  SELECT * INTO c FROM dm_conversations WHERE member_low = least(a, b) AND member_high = greatest(a, b) FOR UPDATE;
  IF NOT probe_open(a, b) THEN RETURN 'UNAVAILABLE'; END IF;
  IF c.state <> 'ACTIVE' THEN RETURN 'CONVERSATION_CLOSED'; END IF;
  IF probe_spent(a, 'SEND') >= sends THEN RETURN 'RATE_LIMITED'; END IF;
  PERFORM probe_debit(a, 'SEND');
  UPDATE dm_conversations SET last_position = last_position + 1 WHERE id = c.id;
  INSERT INTO dm_messages VALUES (c.id, c.last_position + 1, message, a, 'Synthetic message', clock_timestamp());
  PERFORM probe_bump(a, b);
  PERFORM probe_emit(event, b, 'MESSAGE', c.id);
  RETURN 'OK';
END $$;
-- The access step. was_a and was_b are the views read before the change, because
-- the change itself may close the only request that shows something was lost.
CREATE FUNCTION probe_changed(a uuid, b uuid, was_a text, was_b text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE lost uuid[] := '{}';
BEGIN
  IF probe_view(a, b) <> was_a THEN lost := lost || a; END IF;
  IF probe_view(b, a) <> was_b THEN lost := lost || b; END IF;
  PERFORM probe_bump(VARIADIC lost);
  IF NOT probe_open(a, b) THEN PERFORM probe_cancel(a, b); END IF;
END $$;
CREATE FUNCTION probe_authorize(a uuid, b uuid, allowed boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE was_a text; was_b text;
BEGIN
  PERFORM probe_lock(a, b);
  was_a := probe_view(a, b); was_b := probe_view(b, a);
  IF allowed THEN INSERT INTO probe_contacts VALUES (least(a, b), greatest(a, b)) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM probe_contacts WHERE low = least(a, b) AND high = greatest(a, b); END IF;
  PERFORM probe_changed(a, b, was_a, was_b);
  RETURN 'OK';
END $$;
CREATE FUNCTION probe_block(a uuid, b uuid, blocked boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE was_a text; was_b text;
BEGIN
  PERFORM probe_lock(a, b);
  was_a := probe_view(a, b); was_b := probe_view(b, a);
  IF NOT blocked THEN
    DELETE FROM social_blocks WHERE blocker_id = a AND blocked_id = b;
    PERFORM probe_changed(a, b, was_a, was_b);
    RETURN 'OK';
  END IF;
  INSERT INTO social_blocks (blocker_id, blocked_id) VALUES (a, b) ON CONFLICT DO NOTHING;
  UPDATE dm_conversations SET state = 'ENDED' WHERE member_low = least(a, b) AND member_high = greatest(a, b);
  WITH own AS (UPDATE dm_requests SET state = 'WITHDRAWN' WHERE member_low = least(a, b) AND member_high = greatest(a, b)
      AND sender_id = a AND state IN ('PENDING', 'DECLINED') RETURNING 1)
    INSERT INTO dm_contact_pauses SELECT a, b, clock_timestamp() FROM own ON CONFLICT DO NOTHING;
  UPDATE dm_requests SET state = 'DECLINED' WHERE member_low = least(a, b) AND member_high = greatest(a, b) AND sender_id = b AND state = 'PENDING';
  PERFORM probe_changed(a, b, was_a, was_b);
  RETURN 'OK';
END $$;
-- One member changes for all counterparts. Their mailboxes exist already, so
-- this only updates them and needs no lock on another member.
CREATE FUNCTION probe_status(m uuid, value text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE peers uuid[]; theirs text[]; changed uuid[]; p uuid; was text;
BEGIN
  SELECT status INTO was FROM members WHERE id = m FOR UPDATE;
  SELECT array_agg(DISTINCT CASE WHEN member_low = m THEN member_high ELSE member_low END) INTO peers FROM (
    SELECT member_low, member_high FROM dm_conversations WHERE m IN (member_low, member_high)
    UNION SELECT member_low, member_high FROM dm_requests WHERE m IN (member_low, member_high) AND state IN ('PENDING', 'DECLINED')) shared;
  SELECT array_agg(probe_view(i, m) ORDER BY n) INTO theirs FROM unnest(peers) WITH ORDINALITY x(i, n);
  UPDATE members SET status = value WHERE id = m;
  -- Each counterpart is judged by its own view. A member who declined sees
  -- nothing of the sender, so the sender's suspension must not reach it.
  SELECT array_agg(i) INTO changed FROM unnest(peers) WITH ORDINALITY x(i, n) WHERE probe_view(i, m) <> theirs[n];
  -- The member gains or loses access to every list at once.
  IF was <> value THEN changed := changed || m; END IF;
  FOR p IN SELECT DISTINCT i FROM unnest(changed) i ORDER BY i LOOP
    UPDATE dm_mailboxes SET revision = revision + 1 WHERE member_id = p;
  END LOOP;
  IF value <> 'active' AND peers IS NOT NULL THEN
    FOREACH p IN ARRAY peers LOOP PERFORM probe_cancel(m, p); END LOOP;
  END IF;
  RETURN 'OK';
END $$;
-- Received list. One statement and one snapshot choose the visible page, mark it
-- and return it, so no row is marked without being returned or the reverse.
CREATE FUNCTION probe_received(m uuid, page_size int DEFAULT 20) RETURNS SETOF uuid LANGUAGE sql AS $$
  WITH page AS MATERIALIZED (
    SELECT id, sent_at, shown_at FROM dm_requests
    WHERE recipient_id = m AND state = 'PENDING' AND probe_open(m, sender_id)
    ORDER BY sent_at DESC, id DESC LIMIT page_size
  ), marked AS (
    UPDATE dm_requests r SET shown_at = coalesce(r.shown_at, clock_timestamp()) FROM page
    WHERE r.id = page.id AND page.shown_at IS NULL AND r.state = 'PENDING' RETURNING r.id
  )
  SELECT id FROM page WHERE shown_at IS NOT NULL OR id IN (SELECT id FROM marked) ORDER BY sent_at DESC, id DESC
$$;
CREATE FUNCTION probe_report(who uuid, about uuid, VARIADIC ids uuid[]) RETURNS text LANGUAGE plpgsql AS $$
DECLARE target uuid; found int;
BEGIN
  INSERT INTO dm_reports VALUES (gen_random_uuid(), who, about, 'OTHER', NULL, 'OPEN', clock_timestamp())
    ON CONFLICT (reporter_id, reported_id) WHERE state = 'OPEN' DO UPDATE SET state = 'OPEN' RETURNING id INTO target;
  INSERT INTO dm_report_evidence SELECT DISTINCT ON (s.id) target, s.id, s.sender_id, s.body, s.sent_at FROM (
      SELECT id, sender_id, body, sent_at, shown_at FROM dm_requests WHERE member_low = least(who, about) AND member_high = greatest(who, about)
      UNION ALL SELECT x.id, sender_id, body, sent_at, shown_at FROM dm_messages x JOIN dm_conversations c ON c.id = x.conversation_id
        WHERE member_low = least(who, about) AND member_high = greatest(who, about)) s
    WHERE s.id = ANY (ids) AND (s.sender_id = who OR s.shown_at IS NOT NULL) ORDER BY s.id ON CONFLICT DO NOTHING;
  SELECT count(*) INTO found FROM dm_report_evidence WHERE report_id = target AND source_id = ANY (ids);
  IF found <> cardinality(ids) THEN RAISE EXCEPTION 'UNAVAILABLE' USING ERRCODE = 'P0002'; END IF;
  RETURN 'OK';
END $$;
CREATE FUNCTION probe_ack(event uuid) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  UPDATE dm_outbox SET delivered_at = clock_timestamp() WHERE id = event AND delivered_at IS NULL AND cancelled_at IS NULL;
  RETURN CASE WHEN FOUND THEN 'DELIVERED' ELSE 'CANCELLED' END;
END $$;
`;

let one;
let two;
let admin;
before(async () => {
  if (!url) return;
  script(url, `CREATE DATABASE ${name}`);
  const migrations = new URL(
    "../../../../services/api/migrations/",
    import.meta.url,
  );
  for (const file of readdirSync(migrations)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const text = lf(readFileSync(new URL(file, migrations), "utf8"));
    script(
      target(),
      text.split("-- +goose Up")[1].split("-- +goose Down")[0],
      "-1",
    );
  }
  script(target(), read("./schema.sql"), "-1");
  script(target(), probe, "-1");
  [one, two, admin] = [connect(), connect(), connect()];
});
after(async () => {
  if (!url) return;
  await Promise.all(sessions.map((s) => s.close()));
  script(url, `DROP DATABASE ${name}`);
});

// Every case starts with four active members who may contact each other.
async function reset() {
  await admin.run(`TRUNCATE members, probe_contacts, dm_reports CASCADE`);
  await admin.run(`INSERT INTO members (id, handle, handle_normalized, display_name)
    SELECT i, h, h, 'Synthetic' FROM unnest(ARRAY['${[A, B, C, D].join("','")}']::uuid[], ARRAY['probe_a','probe_b','probe_c','probe_d']) x(i, h)`);
  await admin.run(
    `INSERT INTO probe_contacts SELECT x.id, y.id FROM members x JOIN members y ON x.id < y.id`,
  );
}
const call = (session, fn, ...values) =>
  session.run(
    `SELECT probe_${fn}(${values.map((v) => (typeof v === "string" ? `'${v}'` : v)).join(", ")})`,
  );
const ask = async (session, from, to, contacts = 100) => {
  const [request, event] = [next(), next()];
  const result = await call(
    session,
    "start",
    from,
    to,
    request,
    event,
    contacts,
  );
  return { request, event, result };
};
const answer = (session, who, request, state) =>
  call(session, "answer", who, request, state, next());
const revisions = (...members) =>
  Promise.all([]).then(async () => {
    const rows = [];
    for (const m of members)
      rows.push(
        Number(
          await admin.run(
            `SELECT revision FROM dm_mailboxes WHERE member_id = '${m}'`,
          ),
        ),
      );
    return rows;
  });

// Runs `first` and holds its transaction until PostgreSQL reports that `second`
// waits for a lock. Without an observed wait the case fails.
async function race(first, second) {
  const pid = await two.run("SELECT pg_backend_pid()");
  assert.equal(await one.run("BEGIN"), "");
  const results = [await first(one)];
  const pending = second(two);
  let waits = "";
  for (let i = 0; i < 200 && waits !== "Lock"; i++)
    waits = await admin.run(
      `SELECT pg_sleep(0.01)::text || coalesce(wait_event_type, '') FROM pg_stat_activity WHERE pid = ${pid}`,
    );
  await one.run("COMMIT");
  results.push(await pending);
  assert.equal(waits, "Lock", "the second transaction must have waited");
  return results;
}

test("constraints refuse what no command may store", options, async () => {
  await reset();
  const { request } = await ask(one, A, B);
  const requests =
    "INSERT INTO dm_requests (id, member_low, member_high, sender_id, body, state, sent_at) VALUES";
  assert.equal(
    await one.run(
      `${requests} ('${next()}', '${A}', '${B}', '${B}', 'x', 'PENDING', now())`,
    ),
    "SQLSTATE 23505",
  );
  assert.equal(
    await one.run(
      `${requests} ('${next()}', '${A}', '${C}', '${B}', 'x', 'PENDING', now())`,
    ),
    "SQLSTATE 23514",
  );
  assert.equal(await answer(one, B, request, "ACCEPTED"), "OK");
  const conversation = await one.run("SELECT id FROM dm_conversations");
  const refused = {
    "a second conversation": [
      `INSERT INTO dm_conversations VALUES ('${next()}', '${A}', '${B}', 'ACTIVE', 0)`,
      "23505",
    ],
    "a third participant": [
      `INSERT INTO dm_participants (conversation_id, member_low, member_high, member_id, last_activity_at) VALUES ('${conversation}', '${A}', '${B}', '${C}', now())`,
      "23514",
    ],
    "a third sender": [
      `INSERT INTO dm_messages VALUES ('${conversation}', 9, '${next()}', '${C}', 'x', now())`,
      "23503",
    ],
    "a reused position": [
      `INSERT INTO dm_messages VALUES ('${conversation}', 1, '${next()}', '${A}', 'x', now())`,
      "23505",
    ],
    "a pause for oneself": [
      `INSERT INTO dm_contact_pauses VALUES ('${A}', '${A}', now())`,
      "23514",
    ],
    "an unknown budget": [
      `INSERT INTO dm_budget_events (member_id, budget, occurred_at) VALUES ('${A}', 'OTHER', now())`,
      "23514",
    ],
    "a notice both delivered and cancelled": [
      "UPDATE dm_outbox SET delivered_at = now(), cancelled_at = now()",
      "23514",
    ],
  };
  for (const [what, [sql, state]] of Object.entries(refused))
    assert.equal(await one.run(sql), `SQLSTATE ${state}`, what);
});

test(
  "pauses of both directions coexist and only an acceptance removes them",
  options,
  async () => {
    for (const [x, y] of [
      [A, B],
      [B, A],
    ]) {
      await reset();
      for (const [from, to] of [
        [x, y],
        [y, x],
      ]) {
        const { request, result } = await ask(one, from, to);
        assert.equal(result, "OK");
        assert.equal(await answer(one, from, request, "WITHDRAWN"), "OK");
      }
      await call(one, "block", x, y, true);
      await call(one, "block", x, y, false);
      await call(one, "authorize", x, y, false);
      await call(one, "authorize", x, y, true);
      for (const [from, to] of [
        [x, y],
        [y, x],
      ])
        assert.equal((await ask(one, from, to)).result, "UNAVAILABLE");
      assert.equal(
        await one.run("SELECT count(*) FROM dm_contact_pauses"),
        "2",
      );
    }
    await reset();
    await answer(one, A, (await ask(one, A, B)).request, "WITHDRAWN");
    // A's withdrawal and B's own request meet. B waits and is not paused.
    const mine = (await ask(one, B, A)).request;
    assert.equal(await answer(one, A, mine, "ACCEPTED"), "OK");
    assert.equal(await one.run("SELECT count(*) FROM dm_contact_pauses"), "0");
    await call(one, "block", B, A, true);
    await call(one, "block", B, A, false);
    assert.equal((await ask(one, A, B)).result, "OK");
  },
);

test(
  "a withdrawal and a request from the other side serialize",
  options,
  async () => {
    await reset();
    const { request } = await ask(one, A, B);
    assert.deepEqual(
      await race(
        (s) => answer(s, A, request, "WITHDRAWN"),
        (s) => ask(s, B, A).then((r) => r.result),
      ),
      ["OK", "OK"],
    );
    assert.equal((await ask(one, A, B)).result, "ROUTE_CHANGED");
    assert.equal(await one.run("SELECT member_id FROM dm_contact_pauses"), A);
  },
);

test(
  "a withdrawal racing the received list leaves no unproven evidence",
  options,
  async () => {
    // The withdrawal commits first. The waiting read must not return the text.
    await reset();
    const early = (await ask(one, A, B)).request;
    assert.deepEqual(
      await race(
        (s) => answer(s, A, early, "WITHDRAWN"),
        (s) => call(s, "received", B),
      ),
      ["OK", ""],
    );
    assert.equal(await call(one, "report", B, A, early), "SQLSTATE P0002");
    assert.equal(await one.run("SELECT count(*) FROM dm_reports"), "0");
    // The read commits first. The text was shown and stays reportable.
    await reset();
    const late = (await ask(one, A, B)).request;
    assert.deepEqual(
      await race(
        (s) => call(s, "received", B),
        (s) => answer(s, A, late, "WITHDRAWN"),
      ),
      [late, "OK"],
    );
    const foreign = (await ask(one, C, B)).request;
    assert.equal(
      await call(one, "report", B, A, late, foreign),
      "SQLSTATE P0002",
    );
    assert.equal(await call(one, "report", C, A, late), "SQLSTATE P0002");
    assert.equal(await call(one, "report", B, A, late), "OK");
    assert.equal(await call(one, "report", B, A, late), "OK");
    assert.equal(
      await one.run(
        "SELECT count(*), min(source_id::text) FROM dm_report_evidence",
      ),
      `1|${late}`,
    );
  },
);

test(
  "a block moves each revision whose view it changes, with or without a conversation",
  options,
  async () => {
    const { rows } = JSON.parse(read("./examples.json")).blockRevisions;
    const steps = {
      "B accepts": (r) => answer(one, B, r, "ACCEPTED"),
      "B declines": (r) => answer(one, B, r, "DECLINED"),
      "A blocks B": () => call(one, "block", A, B, true),
      "A unblocks B": () => call(one, "block", A, B, false),
      "B blocks A": () => call(one, "block", B, A, true),
      "B unblocks A": () => call(one, "block", B, A, false),
    };
    for (const [[first, ...rest], a, b, state] of rows) {
      const label = [first, ...rest].join();
      await reset();
      assert.equal(first, "A requests B");
      const { request, event } = await ask(one, A, B);
      let before;
      for (const step of rest) {
        before = await revisions(A, B);
        assert.equal(await steps[step](request), "OK", step);
      }
      const after = await revisions(A, B);
      assert.deepEqual(
        [after[0] - before[0], after[1] - before[1]],
        [a, b],
        label,
      );
      assert.equal(
        await one.run("SELECT state FROM dm_requests"),
        state,
        label,
      );
      assert.equal(await call(one, "ack", event), "CANCELLED", label);
      if (label === "A requests B,A blocks B") {
        assert.equal(
          await one.run("SELECT count(*) FROM dm_conversations"),
          "0",
        );
        assert.equal(await call(one, "received", B), "");
        assert.equal(await call(one, "view", A, B), "");
      }
    }
    // Members who share nothing learn nothing.
    await call(one, "block", C, D, true);
    assert.deepEqual(await revisions(C, D), [0, 0]);
  },
);

test(
  "the received list marks exactly the visible page that it returns",
  options,
  async () => {
    const closes = {
      revocation: (s) => call(s, "authorize", C, B, false),
      "block by the sender": (s) => call(s, "block", C, B, true),
      "block by the recipient": (s) => call(s, "block", B, C, true),
      suspension: (s) => call(s, "status", C, "suspended"),
    };
    const marks = "SELECT count(*) FROM dm_requests WHERE shown_at IS NOT NULL";
    for (const [cause, close] of Object.entries(closes)) {
      // Closed before the list. Nothing is returned, marked or reportable.
      await reset();
      const hidden = (await ask(one, C, B)).request;
      await close(one);
      assert.equal(await call(one, "received", B), "", cause);
      assert.equal(await one.run(marks), "0", cause);
      assert.equal(await call(one, "report", B, C, hidden), "SQLSTATE P0002");
      assert.equal(
        await one.run("SELECT count(*) FROM dm_report_evidence"),
        "0",
      );

      // Listed before closing, one row per page. Only the returned text counts.
      await reset();
      const unlisted = (await ask(one, A, B)).request;
      const listed = (await ask(one, C, B)).request;
      assert.equal(await call(one, "received", B, 1), listed, cause);
      assert.equal(await one.run(marks), "1", cause);
      await close(one);
      await call(one, "authorize", A, B, false);
      assert.equal(await call(one, "received", B), "", cause);
      assert.equal(await one.run(marks), "1", cause);
      assert.equal(await call(one, "report", B, A, unlisted), "SQLSTATE P0002");
      assert.equal(await call(one, "report", B, C, listed), "OK", cause);
      assert.equal(
        await one.run("SELECT source_id FROM dm_report_evidence"),
        listed,
      );
    }

    // A list that reads before a revocation commits is ordered before it.
    await reset();
    const { request } = await ask(one, C, B);
    await one.run("BEGIN");
    await closes.revocation(one);
    assert.equal(await call(two, "received", B), request);
    await one.run("COMMIT");
    assert.equal(await call(two, "received", B), "");
    assert.equal(await call(two, "report", B, C, request), "OK");
  },
);

test(
  "a restored contact returns the lists and moves only the views that change",
  options,
  async () => {
    await reset();
    await ask(one, A, B);
    await call(one, "authorize", A, B, false);
    let before = await revisions(A, B);
    // Repeating the same state changes nothing.
    await call(one, "authorize", A, B, false);
    assert.deepEqual(await revisions(A, B), before);
    await call(one, "authorize", A, B, true);
    assert.deepEqual(
      await revisions(A, B),
      before.map((r) => r + 1),
    );
    before = await revisions(A, B);
    await call(one, "authorize", A, B, true);
    await call(one, "status", B, "active");
    assert.deepEqual(await revisions(A, B), before);
  },
);

test(
  "a revocation serializes with a send, moves both revisions and cancels its notices",
  options,
  async () => {
    for (const revokeFirst of [true, false]) {
      await reset();
      await answer(one, B, (await ask(one, A, B)).request, "ACCEPTED");
      await answer(one, C, (await ask(one, D, C)).request, "ACCEPTED");
      const before = await revisions(A, B, C, D);
      const event = next();
      const revoke = (s) => call(s, "authorize", A, B, false);
      const send = (s) => call(s, "send", A, B, next(), event, 100);
      const results = revokeFirst
        ? await race(revoke, send)
        : await race(send, revoke);
      assert.deepEqual(
        results,
        revokeFirst ? ["OK", "UNAVAILABLE"] : ["OK", "OK"],
      );
      const after = await revisions(A, B, C, D);
      const steps = revokeFirst ? 1 : 2;
      assert.deepEqual(after, [
        before[0] + steps,
        before[1] + steps,
        before[2],
        before[3],
      ]);
      assert.equal(
        await one.run(`SELECT count(*) FROM dm_outbox o JOIN dm_conversations c ON c.id = o.subject_id
        WHERE c.member_low = '${A}' AND o.cancelled_at IS NULL`),
        "0",
      );
      // Restored access gives the old notice no second life.
      await call(one, "authorize", A, B, true);
      assert.equal(await call(one, "ack", event), "CANCELLED");
    }
  },
);

test(
  "a suspension reaches every counterpart in the same transaction",
  options,
  async () => {
    await reset();
    await answer(one, B, (await ask(one, A, B)).request, "ACCEPTED");
    await ask(one, C, B);
    const before = await revisions(A, B, C);
    const missing = await one.run(
      `SELECT count(*) FROM dm_mailboxes WHERE member_id = '${D}'`,
    );
    await one.run("BEGIN");
    await call(one, "status", B, "suspended");
    assert.deepEqual(await revisions(A, B, C), before);
    await one.run("COMMIT");
    assert.deepEqual(
      await revisions(A, B, C),
      before.map((r) => r + 1),
    );
    assert.equal(
      await one.run(
        `SELECT count(*) FROM dm_mailboxes WHERE member_id = '${D}'`,
      ),
      missing,
    );
    assert.equal(
      await one.run(
        "SELECT count(*) FROM dm_outbox WHERE cancelled_at IS NULL",
      ),
      "0",
    );
  },
);

test(
  "a suspension and a reactivation move each side by its own view",
  options,
  async () => {
    const { rows } = JSON.parse(read("./examples.json")).statusRevisions;
    const answers = {
      "B accepts": [B, "ACCEPTED"],
      "B declines": [B, "DECLINED"],
      "A withdraws": [A, "WITHDRAWN"],
    };
    const views = async () => [
      await call(one, "view", A, B),
      await call(one, "view", B, A),
    ];
    for (const [[, ...steps], who, ...expected] of rows) {
      const label = `${steps.join() || "waiting"}, ${who}`;
      await reset();
      const { request } = await ask(one, A, B);
      for (const step of steps) {
        const [member, state] = answers[step];
        assert.equal(await answer(one, member, request, state), "OK", label);
      }
      const open = await views();
      if (steps[0] === "B declines") assert.deepEqual(open, [request, ""]);
      const added = [];
      for (const status of ["suspended", "active"]) {
        const before = await revisions(A, B);
        await call(one, "status", who === "A" ? A : B, status);
        const after = await revisions(A, B);
        added.push(after.map((r, i) => r - before[i]));
        assert.deepEqual(
          await views(),
          status === "active" ? open : ["", ""],
          label,
        );
        // Saying the same status again changes nothing.
        await call(one, "status", who === "A" ? A : B, status);
        assert.deepEqual(await revisions(A, B), after, label);
      }
      assert.deepEqual(added, expected, label);
    }

    // One suspension, two counterparts. B declined and C still waits.
    await reset();
    await answer(one, B, (await ask(one, A, B)).request, "DECLINED");
    await ask(one, A, C);
    for (const status of ["suspended", "active"]) {
      const before = await revisions(A, B, C);
      await call(one, "status", A, status);
      const after = await revisions(A, B, C);
      assert.deepEqual(
        after.map((r, i) => r - before[i]),
        [1, 0, 1],
        status,
      );
    }
  },
);

test(
  "a delayed worker cannot revive a notice after block, unblock and new consent",
  options,
  async () => {
    await reset();
    await answer(one, B, (await ask(one, A, B)).request, "ACCEPTED");
    const conversation = await one.run("SELECT id FROM dm_conversations");
    const old = next();
    assert.equal(await call(one, "send", A, B, next(), old, 100), "OK");
    // The worker acknowledges while the block is still uncommitted.
    assert.deepEqual(
      await race(
        (s) => call(s, "block", B, A, true),
        (s) => call(s, "ack", old),
      ),
      ["OK", "CANCELLED"],
    );
    await call(one, "block", B, A, false);
    await answer(one, B, (await ask(one, A, B)).request, "ACCEPTED");
    assert.equal(
      await one.run("SELECT id || state FROM dm_conversations"),
      `${conversation}ACTIVE`,
    );
    for (let i = 0; i < 2; i++)
      assert.equal(await call(one, "ack", old), "CANCELLED");
    const fresh = next();
    assert.equal(await call(one, "send", A, B, next(), fresh, 100), "OK");
    assert.equal(await call(one, "ack", fresh), "DELIVERED");
  },
);

test(
  "two devices share one budget and a refusal commits only its debit",
  options,
  async () => {
    await reset();
    assert.deepEqual(
      await race(
        (s) => ask(s, A, B, 1).then((r) => r.result),
        (s) => ask(s, A, C, 1).then((r) => r.result),
      ),
      ["OK", "RATE_LIMITED"],
    );
    assert.equal(
      await one.run(
        "SELECT string_agg(budget, ',' ORDER BY budget) FROM dm_budget_events",
      ),
      "CHECK,CONTACT",
    );
    assert.equal(await one.run("SELECT count(*) FROM dm_requests"), "1");
    assert.equal(await one.run("SELECT count(*) FROM dm_outbox"), "1");
    assert.equal(
      await one.run(
        `SELECT count(*) FROM dm_mailboxes WHERE member_id = '${C}'`,
      ),
      "0",
    );
    await answer(
      one,
      B,
      await one.run("SELECT id FROM dm_requests"),
      "ACCEPTED",
    );
    const send = (s) => call(s, "send", A, B, next(), next(), 1);
    assert.deepEqual(await race(send, send), ["OK", "RATE_LIMITED"]);
  },
);

test(
  "sustained sends, blocks and account changes finish without a deadlock",
  options,
  async () => {
    await reset();
    for (const [x, y] of [
      [A, B],
      [B, C],
      [A, C],
    ])
      await answer(one, y, (await ask(one, x, y)).request, "ACCEPTED");
    const loop = (body) =>
      connect().run(
        `DO $$ BEGIN FOR i IN 1..150 LOOP ${body} COMMIT; END LOOP; END $$`,
      );
    const send = (x, y) =>
      `PERFORM probe_send('${x}', '${y}', gen_random_uuid(), gen_random_uuid(), 1000000);`;
    const results = await Promise.all([
      loop(send(A, B)),
      loop(send(B, A)),
      loop(send(C, B)),
      loop(send(C, A)),
      loop(
        `PERFORM probe_status('${B}', CASE WHEN i % 2 = 0 THEN 'active' ELSE 'suspended' END);`,
      ),
      loop(
        `PERFORM probe_status('${C}', CASE WHEN i % 2 = 0 THEN 'active' ELSE 'suspended' END);`,
      ),
      loop(`PERFORM probe_authorize('${C}', '${A}', i % 2 = 0);`),
      loop(`PERFORM probe_block('${B}', '${A}', i % 2 = 1);`),
    ]);
    assert.deepEqual(
      results,
      results.map(() => ""),
    );
    assert.ok(Number(await one.run("SELECT count(*) FROM dm_messages")) > 3);
    // Nothing waits for a pair whose contact is closed, and positions have no gap.
    await call(one, "block", B, A, true);
    assert.equal(
      await one.run(`SELECT count(*) FROM dm_outbox o JOIN dm_conversations c ON c.id = o.subject_id
      WHERE o.cancelled_at IS NULL AND o.delivered_at IS NULL AND NOT probe_open(c.member_low, c.member_high)`),
      "0",
    );
    assert.equal(
      await one.run(`SELECT count(*) FROM dm_conversations c WHERE last_position <>
      (SELECT count(*) FROM dm_messages m WHERE m.conversation_id = c.id)`),
      "0",
    );
  },
);
