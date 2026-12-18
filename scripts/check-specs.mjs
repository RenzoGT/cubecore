import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(path, "utf8");

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.isFile() && /\.(md|json)$/.test(path)) yield path;
  }
}

// Deliberately limited to inline links in the repository's Markdown format.
// No external requests, shell execution or evaluation of embedded snippets.
export function inspectMarkdown(base, file, content) {
  const errors = [];
  const issue = (line, message) =>
    errors.push(`${relative(base, file)}:${line} ${message}`);
  const cases = new Set();
  const feature = relative(base, file).split(sep);
  const isSpec =
    feature[0] === "specs" &&
    feature.length === 3 &&
    feature[2] === "README.md";
  let inAcceptance = false;
  let fence;
  let line = 0;
  for (const row of content.split(/\r?\n/)) {
    line++;
    if (fence) {
      if (row.trim() === "```") {
        if (fence.json) {
          try {
            JSON.parse(fence.body.join("\n"));
          } catch {
            issue(fence.line, "Invalid JSON example");
          }
        }
        fence = undefined;
      } else fence.body.push(row);
      continue;
    }
    if (row.startsWith("```")) {
      fence = { line, json: row.trim() === "```json", body: [] };
      continue;
    }
    if (isSpec && row.startsWith("## "))
      inAcceptance = row.trim() === "## Acceptance tests";
    if (inAcceptance) {
      const id = row.match(/^\|\s*([A-Z][A-Z0-9]*-\d{2,})\s*\|/)?.[1];
      if (id && cases.has(id)) issue(line, `Duplicate acceptance ID ${id}`);
      if (id) cases.add(id);
    }
    for (const [, href] of row.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:https?:|mailto:|#)/i.test(href)) continue;
      let path;
      try {
        path = decodeURIComponent(href.split(/[?#]/)[0]);
      } catch {
        issue(line, `Invalid link encoding: ${href}`);
        continue;
      }
      const target = resolve(dirname(file), path);
      const rel = relative(base, target);
      if (
        isAbsolute(path) ||
        isAbsolute(rel) ||
        rel === ".." ||
        rel.startsWith(".." + sep)
      ) {
        issue(line, `Link outside repository: ${href}`);
      } else if (!existsSync(target))
        issue(line, `Missing local target: ${href}`);
    }
  }
  if (fence) issue(fence.line, "Unclosed code block");
  if (isSpec && !cases.size)
    issue(1, "Add an Acceptance tests table with IDs such as AUTH-01");
  return { errors, cases: cases.size };
}

export function checkRepository(base) {
  const files = ["README.md", "AGENTS.md"].map((name) => join(base, name));
  for (const dir of ["docs", "specs"]) files.push(...walk(join(base, dir)));
  const errors = [];
  let cases = 0;
  for (const file of files) {
    const content = read(file);
    if (file.endsWith(".json")) {
      try {
        JSON.parse(content);
      } catch {
        errors.push(`${relative(base, file)}: invalid JSON`);
      }
    } else {
      const result = inspectMarkdown(base, file, content);
      errors.push(...result.errors);
      cases += result.cases;
    }
  }
  return { errors, cases, files: files.length };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { errors, cases, files } = checkRepository(root);
  console.log(`Checked ${files} files and ${cases} acceptance case IDs.`);
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  }
}
