// LEARN-R3 and LEARN-R5 against the complete live SDL,
// executed by graphql-js over the reference model.
//   pnpm install --frozen-lockfile
//   node --test docs/harness/proposals/learn-v1/graphql.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { LearnService } from "./reference.mjs";
import { answer, json, op, text, ticking } from "./support.mjs";

let graphql = null;
try {
  graphql = createRequire(new URL("../../../../apps/web/package.json", import.meta.url))("graphql");
} catch { /* Skipped below. */ }
const skip = graphql ? false : "graphql is not installed, run pnpm install --frozen-lockfile";

const live = "../../../../services/api/schema/";
const fixtures = json("./fixtures.json");
const { A } = fixtures.members;
const [sune, , secondLayer] = fixtures.lessons;
const [beginner, cfop] = fixtures.paths;

function splitProposal(proposal) {
  const roots = new Set(["learnAlgorithms", "learnLesson"]);
  const queries = proposal.definitions.filter((def) =>
    def.kind === graphql.Kind.OBJECT_TYPE_EXTENSION && def.name.value === "Query");
  assert.equal(queries.length, 1, "expected one approved Learn query extension");
  const [query] = queries;
  const catalogFields = query.fields.filter((field) => roots.has(field.name.value));
  assert.deepEqual(catalogFields.map((field) => field.name.value).sort(), [...roots].sort());

  // The catalog owns these two operations and their transitive proposal types.
  // Dependencies already defined by the live base (such as PageInfo) stay there.
  const types = new Map(proposal.definitions.filter(graphql.isTypeDefinitionNode).map((def) => [def.name.value, def]));
  const catalogTypes = new Set();
  function include(node) {
    graphql.visit(node, {
      NamedType({ name: { value } }) {
        const def = types.get(value);
        if (!def || catalogTypes.has(def)) return;
        catalogTypes.add(def);
        include(def);
      },
    });
  }
  for (const field of catalogFields) include(field);

  return {
    catalog: [...catalogTypes, { ...query, fields: catalogFields }],
    progress: proposal.definitions.filter((def) => !catalogTypes.has(def)).map((def) =>
      def === query ? { ...def, fields: def.fields.filter((field) => !roots.has(field.name.value)) } : def),
  };
}

function compose() {
  const files = readdirSync(new URL(live, import.meta.url)).filter((file) => file.endsWith(".graphql")).sort();
  const documents = new Map(files.map((file) => [file, graphql.parse(text(live + file))]));
  const { catalog, progress } = splitProposal(graphql.parse(text("./schema.graphql")));
  assert.ok(documents.has("learn.graphql"), "expected the live Learn catalog SDL");
  const printed = (definitions) => definitions.map(graphql.print).sort();
  assert.deepEqual(printed(documents.get("learn.graphql").definitions), printed(catalog),
    "live Learn catalog SDL differs from the approved proposal");
  assert.ok(documents.has("learn_progress.graphql"), "expected the live Learn progress SDL");
  assert.deepEqual(printed(documents.get("learn_progress.graphql").definitions), printed(progress),
    "live Learn progress SDL differs from the approved proposal");
  const definitions = [...documents.values()].flatMap((document) => document.definitions);
  const schema = graphql.buildASTSchema({ kind: graphql.Kind.DOCUMENT, definitions });
  assert.deepEqual(graphql.validateSchema(schema), []);
  return schema;
}

/** Every field of a type, so a value missing anywhere fails the query. */
function select(type) {
  const named = graphql.getNamedType(type);
  if (graphql.isLeafType(named)) return "";
  if (graphql.isUnionType(named))
    return `{ __typename ${named.getTypes().map((member) => `... on ${member.name} ${select(member)}`).join(" ")} }`;
  // Aliases, because the members of a union disagree on nullability.
  const fields = Object.values(named.getFields());
  return `{ ${fields.map((field) => `${named.name}_${field.name}: ${field.name} ${select(field.type)}`).join(" ")} }`;
}

function client(learn = new LearnService(fixtures, ticking())) {
  const schema = compose();
  const run = async (kind, field, variables) => {
    const root = kind === "query" ? schema.getQueryType() : schema.getMutationType();
    const { args, type } = root.getFields()[field];
    const used = args.filter((arg) => arg.name in variables);
    const declared = used.map((arg) => `$${arg.name}: ${arg.type}`).join(", ");
    const passed = used.map((arg) => `${arg.name}: $${arg.name}`).join(", ");
    const document = graphql.parse(`${kind} (${declared}) { ${field}(${passed}) ${select(type)} }`);
    assert.deepEqual(graphql.validate(schema, document), []);
    const api = learn.as(A);
    const rootValue = {
      [field]: (input) => {
        try { return api[field](input); } catch (error) {
          throw new graphql.GraphQLError(error.message, { extensions: error.extensions });
        }
      },
    };
    return JSON.parse(JSON.stringify(await graphql.execute({ schema, document, rootValue, variableValues: variables })));
  };
  return { learn, query: (...args) => run("query", ...args), mutate: (...args) => run("mutation", ...args) };
}
const ok = ({ data, errors }) => { assert.equal(errors, undefined, JSON.stringify(errors)); return data; };

test("published fixtures fill every field of the composed schema", { skip }, async () => {
  const { learn, query, mutate } = client();
  const readAll = async () => {
    for (const locale of ["PT_BR", "EN"]) {
      for (const { id, currentRevision } of fixtures.lessons)
        if (currentRevision) ok(await query("learnLesson", { id, locale }));
      for (const { id } of fixtures.paths) ok(await query("learnPath", { id, locale }));
      ok(await query("learnLesson", { slug: secondLayer.slug, locale }));
      ok(await query("learnAlgorithms", { locale, category: "OLL", search: "sune" }));
      ok(await query("learnPaths", { locale }));
      ok(await query("learnResume", { locale }));
    }
  };
  await readAll();
  const step = { pathId: cfop.id, stepId: cfop.steps[1].id };
  ok(await mutate("saveLearnPosition", { input: { operationId: op(), ...step, expectedRevision: 0, lessonRevision: 1, variantKey: "left-hand", moveIndex: 7 } }));
  ok(await mutate("setLearnStepDone", { input: { operationId: op(), ...step, expectedRevision: 1, done: true } }));
  ok(await mutate("setLearnMark", { input: { operationId: op(), lessonId: sune.id, expectedRevision: 0, mark: "LEARNED" } }));
  await readAll();
  learn.withdraw(sune.id, 1);
  await readAll();
});

test("content that slips past the gate fails in the composed schema", { skip }, async () => {
  const { learn, query } = client();
  const [row] = learn.db.lessons.get(sune.id).revisions;
  const good = row.content;
  for (const change of [
    (c) => { c.texts.EN.variants[0].label = undefined; },
    (c) => { c.diagram.kind = "UNKNOWN"; },
    (c) => { c.variants[1].startFacelets = undefined; },
  ]) {
    row.content = structuredClone(good);
    change(row.content);
    assert.ok((await query("learnLesson", { id: sune.id, locale: "EN" })).errors);
  }
});

test("omitted and null variables are one write through GraphQL", { skip }, async () => {
  const { mutate, query } = client();
  const save = {
    operationId: op(), pathId: beginner.id, stepId: beginner.steps[0].id,
    expectedRevision: 0, lessonRevision: 1, moveIndex: 0,
  };
  const first = ok(await mutate("saveLearnPosition", { input: save }));
  assert.deepEqual(ok(await mutate("saveLearnPosition", { input: { ...save, variantKey: null } })), first);
  const mark = { operationId: op(), lessonId: sune.id, expectedRevision: 0 };
  const cleared = ok(await mutate("setLearnMark", { input: { ...mark, mark: null } }));
  assert.deepEqual(ok(await mutate("setLearnMark", { input: mark })), cleared);
  assert.deepEqual(
    ok(await query("learnAlgorithms", { locale: "EN", first: null })),
    ok(await query("learnAlgorithms", { locale: "EN" })),
  );
});

test("errors have the recorded shape", { skip }, async () => {
  const { mutate, query } = client();
  const save = (expectedRevision) => mutate("saveLearnPosition", {
    input: {
      operationId: op(), pathId: beginner.id, stepId: beginner.steps[0].id,
      expectedRevision, lessonRevision: 1, moveIndex: 0,
    },
  });
  ok(await save(0));
  ok(await save(1));
  const stale = await save(0);
  const errors = stale.errors.map(({ message, path, extensions }) => ({ message, path, extensions }));
  assert.deepEqual({ data: stale.data, errors }, fixtures.staleRevision);
  const missing = await query("learnLesson", { id: fixtures.lessons[4].id, locale: "EN" });
  const [recorded] = answer("lesson unknown or never published").body.errors;
  assert.equal(missing.data.learnLesson, null);
  assert.deepEqual([missing.errors[0].path, missing.errors[0].extensions], [recorded.path, recorded.extensions]);
});
