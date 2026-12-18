import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { inspectMarkdown } from "./check-specs.mjs";

const root = process.cwd();
const check = (source, path = "docs/test.md") =>
  inspectMarkdown(root, resolve(root, path), source);

test("relative links resolve from their source, even with fragments", () => {
  assert.deepEqual(
    check("[root](../package.json#scripts) [local](#title)").errors,
    [],
  );
  assert.match(check("[wrong](missing.md)").errors[0], /Missing local target/);
  assert.match(
    check("[escape](../../outsider)").errors[0],
    /outside repository/,
  );
  assert.match(check("[bad](bad%file)").errors[0], /Invalid link encoding/);
});

test("fenced examples are inert but JSON must parse", () => {
  assert.equal(check("```js\n[x](bad)\n```").errors.length, 0);
  assert.match(check("```json\n{\n```").errors[0], /Invalid JSON/);
  assert.match(check("```ts\n").errors[0], /Unclosed/);
});

test("feature specs contain identifiable acceptance cases", () => {
  const path = "specs/example/README.md";
  const header = "## Acceptance tests\n";
  const row = "| DEMO-01 | Reload | History survives |\n";
  assert.equal(check(header + row, path).cases, 1);
  assert.match(check(header + row + row, path).errors[0], /Duplicate/);
  assert.match(check(row, path).errors[0], /Acceptance tests/);
});
