import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  buildSchema,
  isEnumType,
  isInputObjectType,
  isListType,
  isNonNullType,
  Kind,
  parse,
  print,
  separateOperations,
  stripIgnoredCharacters,
  typeFromAST,
  validate,
} from "graphql";

const schemaDir = fileURLToPath(
  new URL("../../../services/api/schema/", import.meta.url),
);
const feature = fileURLToPath(
  new URL("../features/social/data/", import.meta.url),
);
const schema = buildSchema(
  readdirSync(schemaDir)
    .filter((name) => name.endsWith(".graphql"))
    .sort()
    .map((name) => readFileSync(join(schemaDir, name), "utf8"))
    .join("\n"),
);
const document = parse(readFileSync(join(feature, "social.graphql"), "utf8"));
const errors = validate(schema, document);
if (errors.length)
  throw new Error(errors.map((error) => error.message).join("\n"));

const fragments = new Map(
  document.definitions
    .filter((node) => node.kind === Kind.FRAGMENT_DEFINITION)
    .map((node) => [node.name.value, node]),
);
const scalars = {
  String: ["string", "text"],
  ID: ["string", "id"],
  DateTime: ["string", "timestamp"],
  Boolean: ["boolean", "boolean"],
  Int: ["number", "integer"],
  // The selected BE4 Float fields are integer-valued milliseconds.
  Float: ["number", "milliseconds"],
};
const enums = new Map();
const inputs = new Map();
const inputDecoders = new Map();

function enumName(type) {
  enums.set(
    type.name,
    type
      .getValues()
      .map(({ name }) => JSON.stringify(name))
      .join(", "),
  );
  return type.name;
}

function inputType(type) {
  if (!isNonNullType(type)) return inputValue(type) + " | null";
  return inputValue(type.ofType);
}

function inputValue(type) {
  if (isListType(type)) return "Array<" + inputType(type.ofType) + ">";
  if (scalars[type.name]) return scalars[type.name][0];
  if (isEnumType(type)) return enumName(type);
  if (!isInputObjectType(type))
    throw new Error("Unsupported input " + type.name);
  if (!inputs.has(type.name)) {
    const fields = Object.values(type.getFields());
    inputs.set(
      type.name,
      fields.map((field) =>
        property(field.name, field.type, field.defaultValue !== undefined),
      ),
    );
    inputDecoders.set(
      type.name,
      fields.map((field) =>
        encoderProperty(
          field.name,
          field.type,
          field.defaultValue !== undefined,
        ),
      ),
    );
  }
  return type.name;
}

function property(name, type, hasDefault) {
  return (
    "  " +
    name +
    (!isNonNullType(type) || hasDefault ? "?" : "") +
    ": " +
    inputType(type) +
    ";"
  );
}

function encoderProperty(name, type, hasDefault) {
  const encode = inputDecoder(type);
  return (
    "  " +
    name +
    ": " +
    (!isNonNullType(type) || hasDefault ? "optional(" + encode + ")" : encode) +
    ","
  );
}

function inputDecoder(type) {
  const nullable = !isNonNullType(type);
  const value = nullable ? type : type.ofType;
  let decode;
  if (isListType(value)) decode = "list(" + inputDecoder(value.ofType) + ")";
  else if (isInputObjectType(value)) decode = value.name + "Encoder";
  else decode = decodeValue(value, undefined, 0);
  return nullable ? "nullable(" + decode + ")" : decode;
}

function expandedCount(selectionSet) {
  return selectionSet.selections.reduce((count, item) => {
    if (item.kind === Kind.FRAGMENT_SPREAD)
      return count + expandedCount(fragments.get(item.name.value).selectionSet);
    if (item.kind !== Kind.FIELD || item.alias || item.directives?.length)
      throw new Error("Expected unconditional, unaliased selections");
    return (
      count + 1 + (item.selectionSet ? expandedCount(item.selectionSet) : 0)
    );
  }, 0);
}

function decoder(type, selection, depth = 0) {
  const nullable = !isNonNullType(type);
  const value = decodeValue(nullable ? type : type.ofType, selection, depth);
  return nullable ? "nullable(" + value + ")" : value;
}

function decodeValue(type, selection, depth) {
  if (isListType(type))
    return "list(" + decoder(type.ofType, selection, depth) + ")";
  if (scalars[type.name]) return scalars[type.name][1];
  if (isEnumType(type)) return "oneOf(" + enumName(type) + "Values)";
  if (!selection) throw new Error("Missing selection on " + type.name);
  const [first, ...rest] = selection.selections;
  if (first.kind === Kind.FRAGMENT_SPREAD && !rest.length)
    return first.name.value + "Decoder";
  const indent = "  ".repeat(depth);
  const fields = selection.selections.map((item) => {
    if (item.kind !== Kind.FIELD)
      throw new Error("Use a single fragment spread or fields");
    const name = item.name.value;
    return (
      indent +
      "  " +
      name +
      ": " +
      decoder(type.getFields()[name].type, item.selectionSet, depth + 1) +
      ","
    );
  });
  return ["record({", ...fields, indent + "})"].join("\n");
}

const projections = [];
for (const [name, fragment] of fragments) {
  const type = schema.getType(fragment.typeCondition.name.value);
  projections.push(
    "const " +
      name +
      "Decoder = " +
      decodeValue(type, fragment.selectionSet, 0) +
      ";",
    "export type " + name + " = ReturnType<typeof " + name + "Decoder>;",
    "",
  );
}

const bindings = [];
const registry = [];
for (const [name, operationDocument] of Object.entries(
  separateOperations(document),
)) {
  const [node] = operationDocument.definitions.filter(
    (definition) => definition.kind === Kind.OPERATION_DEFINITION,
  );
  const [root, ...extra] = node.selectionSet.selections;
  if (extra.length || root.kind !== Kind.FIELD)
    throw new Error("Expected one root field in " + name);
  const rootName = root.name.value;
  if (name !== rootName[0].toUpperCase() + rootName.slice(1))
    throw new Error("Operation name must match root field " + rootName);
  const count = expandedCount(node.selectionSet);
  if (count > 128) throw new Error(name + " exceeds 128 expanded fields");
  const mutation = node.operation === "mutation";
  const rootType = mutation ? schema.getMutationType() : schema.getQueryType();
  const rootField = rootType.getFields()[rootName];
  if (
    rootField.args.length !== root.arguments.length ||
    root.arguments.some(
      (arg) =>
        arg.value.kind !== Kind.VARIABLE ||
        arg.value.name.value !== arg.name.value,
    )
  )
    throw new Error("Use named root arguments as variables in " + name);
  const variables = node.variableDefinitions.map((variable) =>
    property(
      variable.variable.name.value,
      typeFromAST(schema, variable.type),
      Boolean(variable.defaultValue),
    ),
  );
  const encoders = node.variableDefinitions.map((variable) =>
    encoderProperty(
      variable.variable.name.value,
      typeFromAST(schema, variable.type),
      Boolean(variable.defaultValue),
    ),
  );
  const query = stripIgnoredCharacters(print(operationDocument));
  bindings.push(
    "export type " + name + "Variables = {",
    ...variables,
    "};",
    "const " + name + "Encoder = inputRecord({",
    ...encoders,
    "});",
    "const " +
      name +
      "Decoder = " +
      decoder(rootField.type, root.selectionSet) +
      ";",
    "export type " +
      name +
      "Data = { " +
      rootName +
      ": ReturnType<typeof " +
      name +
      "Decoder> };",
    "export const " + name + "Document = " + JSON.stringify(query) + ";",
    "",
  );
  registry.push(
    "  " +
      rootName +
      ": { field: " +
      JSON.stringify(rootName) +
      ", name: " +
      JSON.stringify(name) +
      ", query: " +
      name +
      "Document, mutation: " +
      mutation +
      ", selectionCount: " +
      count +
      ", encode: " +
      name +
      "Encoder, decode: " +
      name +
      "Decoder },",
  );
}
const output = [
  "// Generated by scripts/generate-social.mjs from services/api/schema/*.graphql.",
  'import { boolean, id, inputRecord, integer, list, milliseconds, nullable, oneOf, optional, record, text, timestamp } from "./decode.ts";',
  "",
  ...Array.from(
    enums,
    ([name, values]) =>
      "const " +
      name +
      "Values = [" +
      values +
      "] as const;\n" +
      "export type " +
      name +
      " = (typeof " +
      name +
      "Values)[number];",
  ),
  ...Array.from(inputs, ([name, fields]) =>
    ["export type " + name + " = {", ...fields, "};"].join("\n"),
  ),
  ...Array.from(inputDecoders, ([name, fields]) =>
    ["const " + name + "Encoder = inputRecord({", ...fields, "});"].join("\n"),
  ),
  "",
  ...projections,
  ...bindings,
  "export const socialOperations = {",
  ...registry,
  "} as const;",
  "",
].join("\n");
const target = join(feature, "generated", "social.ts");
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== output)
    throw new Error("Social operations need regeneration");
} else {
  mkdirSync(join(feature, "generated"), { recursive: true });
  writeFileSync(target, output);
}
