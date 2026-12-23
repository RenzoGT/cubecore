// One psql process per connection, for tables.test.mjs.
import { spawn } from "node:child_process";

/** `docker exec -i pg psql -U postgres`, or a JSON array when a part has spaces. */
export const command = (setting) =>
  !setting ? null : setting.trim().startsWith("[") ? JSON.parse(setting) : setting.trim().split(/\s+/);

/**
 * Native psql on Windows ends its lines with CRLF. Only that pair changes, once
 * the whole answer is here, so a pair split between two reads is still one. A
 * lone carriage return is data and stays.
 */
export const lines = (output) => output.replaceAll("\r\n", "\n");

export const open = new Set();
/** One connection, which keeps its transaction open between calls. */
export class Session {
  constructor(psql, database = "postgres") {
    this.psql = spawn(psql[0], [...psql.slice(1), "-XqAt", "-d", database], { stdio: "pipe" });
    this.out = { stdout: "", stderr: "" };
    this.turn = Promise.resolve();
    this.marks = 0;
    for (const name of ["stdout", "stderr"])
      this.psql[name].setEncoding("utf8").on("data", (data) => { this.out[name] += data; this.check?.(); });
    this.psql.on("close", () => { this.closed = true; this.check?.(); });
    open.add(this);
    // Real waits last milliseconds. A failed test that kept a lock must not
    // hang the ones after it.
    this.psql.stdin.write("SET lock_timeout = '10s';\n");
  }

  /** Rows as text, joined by LF on every system. Throws with `sqlstate` when any statement failed. */
  run(sql) {
    this.turn = this.turn.catch(() => {}).then(() => new Promise((resolve, reject) => {
      const mark = `--done-${++this.marks}--`;
      this.check = () => {
        const { stdout, stderr } = this.out;
        if (!this.closed && !(stdout.includes(mark) && stderr.includes(mark))) return;
        this.check = null;
        this.raw = this.out;
        this.out = { stdout: "", stderr: "" };
        const [, sqlstate, message] = lines(stderr).match(/ERROR: {2}(\w{5}): (.*)/) ?? [];
        if (sqlstate) reject(Object.assign(new Error(message), { sqlstate }));
        else if (this.closed) reject(new Error(`psql ended: ${lines(stderr)}`));
        else resolve(lines(stdout).split(mark)[0].trim());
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
