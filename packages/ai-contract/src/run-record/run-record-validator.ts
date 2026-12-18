// Checks a value against run.schema.json with no dependencies(the trace command skips
// records that do not
// validate). It interprets only the keywords run.schema.json uses; a test checks that it agrees
// with ajv on every
// contract fixture and fails on any keyword it does not know.
import { RUN_SCHEMA } from "./run-schema.js";
import type { JsonValue } from "../canonical/json-value.js";
import type { JsonSchema } from "./json-schema.js";

const typeOf = (value: JsonValue): string =>
  value === null ? "null" : Array.isArray(value) ? "array" : typeof value === "number" && Number.isInteger(value) ? "integer" : typeof value;

const sameJson = (a: JsonValue | undefined, b: JsonValue): boolean => JSON.stringify(a) === JSON.stringify(b);

function checkRef(value: JsonValue, ref: string, root: JsonSchema, path: string, problems: string[]): void {
  const name = ref.replace("#/$defs/", "");
  const target = root.$defs?.[name];
  if (!target) throw new Error(`run.schema.json: unknown $ref ${ref}`);
  check(value, target, root, path, problems);
}

function checkType(value: JsonValue, type: NonNullable<JsonSchema["type"]>, path: string, problems: string[]): boolean {
  const allowed = Array.isArray(type) ? type : [type];
  const actual = typeOf(value);
  if (!allowed.includes(actual) && !(actual === "integer" && allowed.includes("number"))) {
    problems.push(`${path || "/"}: must be ${allowed.join(" or ")}`);
    return false;
  }
  return true;
}

function checkString(value: string, schema: JsonSchema, path: string, problems: string[]): void {
  const length = [...value].length;
  if (schema.minLength !== undefined && length < schema.minLength) problems.push(`${path}: too short`);
  if (schema.maxLength !== undefined && length > schema.maxLength) problems.push(`${path}: too long`);
  if (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(value)) problems.push(`${path}: does not match ${schema.pattern}`);
}

function checkNumber(value: number, schema: JsonSchema, path: string, problems: string[]): void {
  if (schema.minimum !== undefined && value < schema.minimum) problems.push(`${path}: below ${schema.minimum}`);
  if (schema.maximum !== undefined && value > schema.maximum) problems.push(`${path}: above ${schema.maximum}`);
}

function checkArray(value: JsonValue[], schema: JsonSchema, root: JsonSchema, path: string, problems: string[]): void {
  if (schema.minItems !== undefined && value.length < schema.minItems) problems.push(`${path}: too few items`);
  if (schema.maxItems !== undefined && value.length > schema.maxItems) problems.push(`${path}: too many items`);
  if (schema.items) value.forEach((item, index) => check(item, schema.items as JsonSchema, root, `${path}/${index}`, problems));
}

function checkObject(value: object, schema: JsonSchema, root: JsonSchema, path: string, problems: string[]): void {
  for (const key of schema.required ?? []) if (!(key in value)) problems.push(`${path || "/"}: missing ${key}`);
  for (const [key, item] of Object.entries(value)) {
    const known = schema.properties?.[key];
    if (known) check(item, known, root, `${path}/${key}`, problems);
    else if (schema.additionalProperties === false) problems.push(`${path || "/"}: unknown property ${key}`);
    else if (typeof schema.additionalProperties === "object") check(item, schema.additionalProperties, root, `${path}/${key}`, problems);
  }
}

function checkEnumAndConst(value: JsonValue, schema: JsonSchema, path: string, problems: string[]): void {
  if (schema.enum && !schema.enum.some((option) => sameJson(value, option))) problems.push(`${path || "/"}: must be one of ${JSON.stringify(schema.enum)}`);
  if (schema.const !== undefined && !sameJson(value, schema.const)) problems.push(`${path || "/"}: must be ${JSON.stringify(schema.const)}`);
}

function checkConditional(value: JsonValue, condition: JsonSchema, schema: JsonSchema, root: JsonSchema, path: string, problems: string[]): void {
  const failed: string[] = [];
  check(value, condition, root, path, failed);
  if (failed.length === 0 && schema.then) check(value, schema.then, root, path, problems);
}

function check(value: JsonValue, schema: JsonSchema, root: JsonSchema, path: string, problems: string[]): void {
  if (schema.$ref) checkRef(value, schema.$ref, root, path, problems);
  if (schema.type !== undefined && !checkType(value, schema.type, path, problems)) return;
  checkEnumAndConst(value, schema, path, problems);
  if (typeof value === "string") checkString(value, schema, path, problems);
  if (typeof value === "number") checkNumber(value, schema, path, problems);
  if (Array.isArray(value)) checkArray(value, schema, root, path, problems);
  else if (value !== null && typeof value === "object") checkObject(value, schema, root, path, problems);
  for (const part of schema.allOf ?? []) check(value, part, root, path, problems);
  if (schema.if) checkConditional(value, schema.if, schema, root, path, problems);
}

/**
 * Lists why a parsed JSON value is not a valid `RunRecord` under `run.schema.json`. An empty list
 * means it is valid.
 *
 * @param value The parsed JSON to check.
 * @returns One message per problem, each starting with the path of the value; empty when the value
 * is valid.
 * @example
 * ```ts
 * import { getRunRecordProblems } from "@syncfusion/ai-contract";
 *
 * const problems = getRunRecordProblems({ schemaVersion: 1, id: "run-42" });
 * console.log(`Problems found: ${problems.length > 0}`);
 * console.log(`First problem: ${problems[0]}`);
 * ```
 * @see {@link JsonValue}
 */
export function getRunRecordProblems(value: JsonValue | object): string[] {
  const problems: string[] = [];
  check(value as JsonValue, RUN_SCHEMA, RUN_SCHEMA, "", problems);
  return problems;
}
