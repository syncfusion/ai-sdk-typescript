/**
 * JSON Schema subset used for tool arguments and structured output.
 * Pattern checks live here, in Core. Do not import ai-governance.
 */
import type { SchemaNode } from "@syncfusion/ai-contract";

/**
 * The longest `pattern` the schema checker accepts.
 *
 * @see {@link ToolSchema}
 */
export const PATTERN_MAX_LENGTH = 256;
/**
 * The string match max length.
 *
 * @see {@link ToolSchema}
 */
export const STRING_MATCH_MAX_LENGTH = 10_000;
/**
 * The max violations.
 *
 * @see {@link ToolSchema}
 */
export const MAX_VIOLATIONS = 10;

const ANNOTATIONS = new Set([
  "description", "title", "examples", "default", "deprecated", "$schema", "$id", "$comment", "nullable",
]);

const SUPPORTED = new Set([
  "type", "properties", "required", "additionalProperties", "items", "prefixItems",
  "enum", "const", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum",
  "multipleOf", "minLength", "maxLength", "pattern", "format", "minItems", "maxItems",
  "uniqueItems", "oneOf", "anyOf", "allOf", "$ref", "$defs",
]);

const TYPE_NAMES = new Set(["object", "array", "string", "number", "integer", "boolean", "null"]);

/**
 * The schema keyword issue.
 *
 * @see {@link ToolSchema}
 */
export interface SchemaKeywordIssue {
  /**
   * The keyword.
   */
  keyword: string;
  /**
   * The pointer.
   */
  pointer: string;
}

/**
 * The tool input violation.
 *
 * @see {@link ToolSchema}
 */
export interface ToolInputViolation {
  /**
   * The keyword.
   */
  keyword: string;
  /**
   * The pointer.
   */
  pointer: string;
  /**
   * The message.
   */
  message: string;
}

/**
 * A JSON value. Tool arguments and structured output are JSON.
 *
 * @see {@link ToolSchema}
 */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export type { SchemaNode };

/**
 * The tool schema.
 *
 * @see {@link SchemaNode}
 */
export type ToolSchema = boolean | SchemaNode;

function isRecord(value: JsonValue | ToolSchema | undefined): value is Record<string, JsonValue> & SchemaNode {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asJson(value: JsonValue | undefined): JsonValue {
  return value ?? null;
}

function escapePointer(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

function pointerOf(base: string, token: string): string {
  return `${base}/${escapePointer(token)}`;
}

function renderValue(value: JsonValue): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

function typeName(value: JsonValue): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

function matchesType(value: JsonValue, expected: string): boolean {
  const actual = typeName(value);
  if (actual === expected) return true;
  return actual === "integer" && expected === "number";
}

function typeList(schemaType: SchemaNode["type"]): string[] | null {
  if (typeof schemaType === "string") return [schemaType];
  if (Array.isArray(schemaType) && schemaType.every((item) => typeof item === "string")) return schemaType;
  return null;
}

function formatTypeList(types: string[]): string {
  if (types.length <= 1) return types[0] ?? "";
  if (types.length === 2) return `${types[0]} or ${types[1]}`;
  return `${types.slice(0, -1).join(", ")} or ${types[types.length - 1]}`;
}

function isQuantifierAt(pattern: string, index: number): number {
  const ch = pattern[index];
  if (ch === "*" || ch === "+" || ch === "?") return index + 1;
  if (ch !== "{") return -1;
  const close = pattern.indexOf("}", index);
  if (close === -1 || !/^\{\d+(,\d*)?\}$/.test(pattern.slice(index, close + 1))) return -1;
  return close + 1;
}

/**
 * A repeated group whose alternatives can start with the same character, such as `(a|a)*` or
 * `(a|ab)+`, backtracks exponentially. `(foo|bar)+` is accepted: its alternatives start
 * differently.
 * A class, `.` or a class escape such as `\w` as the first atom counts as overlapping.
 *
 * @param pattern The pattern.
 */
function hasOverlappingAlternation(pattern: string): boolean {
  const stack: { bodyStart: number; alternatives: number[] }[] = [];
  const n = pattern.length;
  for (let i = 0; i < n; i++) {
    const ch = pattern[i];
    if (ch === "\\") { i += 1; continue; }
    if (ch === "[") {
      i += 1;
      if (pattern[i] === "^") i += 1;
      if (pattern[i] === "]") i += 1;
      while (i < n && pattern[i] !== "]") i += pattern[i] === "\\" ? 2 : 1;
      continue;
    }
    if (ch === "(") {
      let bodyStart = i + 1;
      if (pattern[bodyStart] === "?" && pattern[bodyStart + 1] === ":") bodyStart += 2;
      stack.push({ bodyStart, alternatives: [bodyStart] });
    } else if (ch === "|") {
      stack[stack.length - 1]?.alternatives.push(i + 1);
    } else if (ch === ")") {
      const group = stack.pop();
      if (!group || group.alternatives.length < 2) continue;
      const after = isQuantifierAt(pattern, i + 1);
      if (after === -1 || pattern[i + 1] === "?") continue;
      const atoms = group.alternatives.map((start) => firstAtom(pattern, start));
      if (atoms.some((atom) => atom === null) || new Set(atoms).size < atoms.length) return true;
    }
  }
  return false;
}

/** The first character of an alternative as a literal, or null when it is not a plain literal. */
function firstAtom(pattern: string, start: number): string | null {
  const ch = pattern[start];
  if (ch === undefined || ch === "|" || ch === ")" || ch === "." || ch === "[" || ch === "(") return null;
  if (ch === "\\") {
    const next = pattern[start + 1];
    return next === undefined || /[dDwWsSbB0-9]/.test(next) ? null : `\\${next}`;
  }
  return ch;
}

/**
 * A nested quantifier is a quantifier applied to a group that itself contains a quantifier.
 *
 * @param pattern The pattern.
 * @see {@link ToolSchema}
 */
export function hasNestedQuantifier(pattern: string): boolean {
  let i = 0;
  const n = pattern.length;
  function scan(end: string): { nested: boolean; quantifier: boolean } {
    let quantifier = false;
    let nested = false;
    while (i < n) {
      const ch = pattern[i];
      if (ch === "\\") { i += 2; continue; }
      if (ch === "[") {
        i += 1;
        if (pattern[i] === "^") i += 1;
        if (pattern[i] === "]") i += 1;
        while (i < n && pattern[i] !== "]") {
          if (pattern[i] === "\\") i += 2;
          else i += 1;
        }
        i += 1;
        continue;
      }
      if (ch === "(") {
        i += 1;
        const inner = scan(")");
        const after = isQuantifierAt(pattern, i);
        if (after !== -1) {
          i = after;
          if (pattern[i] === "?" ) i += 1;
          if (inner.quantifier) nested = true;
          quantifier = true;
        } else if (inner.nested) {
          nested = true;
        }
        continue;
      }
      if (end && ch === end) { i += 1; return { nested, quantifier }; }
      const after = isQuantifierAt(pattern, i);
      if (after !== -1) {
        i = after;
        if (pattern[i] === "?") i += 1;
        quantifier = true;
        continue;
      }
      i += 1;
    }
    return { nested, quantifier };
  }
  return scan("").nested;
}

const compiledPatterns = new Map<string, RegExp | null>();

/**
 * The compiled pattern, cached; null when it does not compile.
 */
function compilePattern(pattern: string): RegExp | null {
  const cached = compiledPatterns.get(pattern);
  if (cached !== undefined) return cached;
  let compiled: RegExp | null;
  try {
    compiled = new RegExp(pattern);
  } catch {
    compiled = null;
  }
  compiledPatterns.set(pattern, compiled);
  return compiled;
}

/**
 * Returns the pattern rejected.
 *
 * @param pattern The pattern.
 * @returns `true` when it succeeds, otherwise `false`.
 * @see {@link ToolSchema}
 */
export function patternRejected(pattern: string): boolean {
  if (pattern.length > PATTERN_MAX_LENGTH || hasNestedQuantifier(pattern) || hasOverlappingAlternation(pattern)) return true;
  return compilePattern(pattern) === null;
}

function walkPatterns(schema: ToolSchema | undefined, pointer: string, issues: SchemaKeywordIssue[]): void {
  if (!isRecord(schema)) return;
  if (typeof schema.pattern === "string" && patternRejected(schema.pattern)) {
    issues.push({ keyword: "pattern", pointer: `${pointer}/pattern` });
  }
  for (const [name, child] of Object.entries(schema.properties ?? {})) {
    walkPatterns(child, `${pointer}/properties/${escapePointer(name)}`, issues);
  }
  for (const [name, child] of Object.entries(schema.$defs ?? {})) {
    walkPatterns(child, `${pointer}/$defs/${escapePointer(name)}`, issues);
  }
  if (schema.items !== undefined) walkPatterns(schema.items, pointer + "/items", issues);
  if (typeof schema.additionalProperties !== "boolean" && schema.additionalProperties !== undefined) {
    walkPatterns(schema.additionalProperties, pointer + "/additionalProperties", issues);
  }
  for (const key of ["prefixItems", "oneOf", "anyOf", "allOf"] as const) {
    schema[key]?.forEach((child, index) => walkPatterns(child, `${pointer}/${key}/${index}`, issues));
  }
}

function childSchema(value: SchemaNode | boolean | undefined): ToolSchema | undefined {
  return value;
}

function walkKeywords(schema: ToolSchema | undefined, pointer: string, issues: SchemaKeywordIssue[]): void {
  if (!isRecord(schema)) return;
  const node = schema;
  for (const key of Object.keys(node)) {
    if (ANNOTATIONS.has(key) || SUPPORTED.has(key)) continue;
    issues.push({ keyword: key, pointer: `${pointer}/${key}` });
  }
  if (typeof node.$ref === "string" && !node.$ref.startsWith("#/")) {
    issues.push({ keyword: "$ref", pointer });
  }
  const recurse = (child: ToolSchema | undefined, next: string) => walkKeywords(child, next, issues);
  if (isRecord(node.properties)) {
    for (const [name, child] of Object.entries(node.properties)) recurse(child, `${pointer}/properties/${escapePointer(name)}`);
  }
  if (isRecord(node.$defs)) {
    for (const [name, child] of Object.entries(node.$defs)) recurse(child, `${pointer}/$defs/${escapePointer(name)}`);
  }
  if (node.items !== undefined) recurse(node.items, `${pointer}/items`);
  if (node.additionalProperties !== undefined && typeof node.additionalProperties !== "boolean") {
    recurse(node.additionalProperties, `${pointer}/additionalProperties`);
  }
  for (const key of ["prefixItems", "oneOf", "anyOf", "allOf"] as const) {
    const list = node[key];
    if (Array.isArray(list)) list.forEach((child, index) => recurse(child, `${pointer}/${key}/${index}`));
  }
}

/**
 * Unsupported keywords and rejected patterns. Empty when the schema may be registered.
 *
 * @param schema The schema.
 * @see {@link ToolSchema}
 */
export function unsupportedSchemaKeywords(schema: ToolSchema): SchemaKeywordIssue[] {
  const issues: SchemaKeywordIssue[] = [];
  walkKeywords(schema, "", issues);
  walkPatterns(schema, "", issues);
  return issues;
}

function decimalScale(value: number): number {
  const text = String(value);
  const exp = text.match(/e([+-]?\d+)$/i);
  if (exp) return Math.max(0, -Number(exp[1]));
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

function isMultipleOf(value: number, divisor: number): boolean {
  if (!Number.isFinite(value) || !Number.isFinite(divisor) || divisor === 0) return false;
  const scale = 10 ** Math.max(decimalScale(value), decimalScale(divisor));
  const scaledValue = Math.round(value * scale);
  const scaledDivisor = Math.round(divisor * scale);
  if (scaledDivisor === 0) return false;
  return scaledValue % scaledDivisor === 0;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URI = /^[A-Za-z][A-Za-z0-9+.-]*:\S+$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function realDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

function formatOk(format: string, value: string): boolean | null {
  if (format === "date") {
    const match = DATE.exec(value);
    if (!match) return false;
    return realDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  if (format === "date-time") {
    const match = DATE_TIME.exec(value);
    if (!match) return false;
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6]);
    if (hour > 23 || minute > 59 || second > 59) return false;
    return realDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  if (format === "email") return EMAIL.test(value);
  if (format === "uri") return URI.test(value);
  if (format === "uuid") return UUID.test(value);
  return null;
}

function resolveRef(root: ToolSchema, ref: string): ToolSchema | undefined {
  if (!ref.startsWith("#/")) return undefined;
  const parts = ref.slice(2).split("/").map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cursor: ToolSchema = root;
  for (const part of parts) {
    if (!isRecord(cursor)) return undefined;
    const fields = cursor as Record<string, ToolSchema | undefined>;
    const next = fields[part];
    if (next === undefined) return undefined;
    cursor = next;
  }
  return cursor;
}

/**
 * Keyword order of the contract `messages` list (x-syncfusion violationOrder tie-break).
 */
const KEYWORD_ORDER = [
  "type", "required", "additionalProperties", "enum", "const", "minimum", "exclusiveMinimum", "maximum",
  "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "pattern", "patternTooLongToCheck", "format",
  "minItems", "maxItems", "uniqueItems", "oneOf", "anyOf", "refMissing", "booleanFalse",
];

function sortViolations(items: ToolInputViolation[]): ToolInputViolation[] {
  return [...items].sort((left, right) => {
    if (left.pointer < right.pointer) return -1;
    if (left.pointer > right.pointer) return 1;
    return KEYWORD_ORDER.indexOf(left.keyword) - KEYWORD_ORDER.indexOf(right.keyword);
  });
}

interface CheckContext {
  root: ToolSchema;
  seen: Set<string>;
}

function check(schema: ToolSchema | undefined, value: JsonValue, pointer: string, ctx: CheckContext, out: ToolInputViolation[]): void {
  if (schema === true || schema == null) return;
  if (schema === false) {
    out.push({ keyword: "booleanFalse", pointer, message: `${pointer || "/"} must not match` });
    return;
  }
  if (!isRecord(schema)) return;

  if (typeof schema.$ref === "string") {
    const key = `${schema.$ref}@${pointer}`;
    if (ctx.seen.has(key)) return;
    const target = resolveRef(ctx.root, schema.$ref);
    if (target === undefined) {
      out.push({ keyword: "refMissing", pointer, message: `${pointer || "/"} $ref ${schema.$ref} is not defined` });
      return;
    }
    ctx.seen.add(key);
    check(target, value, pointer, ctx, out);
    ctx.seen.delete(key);
    return;
  }

  const types = typeName(value);
  const expected = typeList(schema.type);
  if (expected && !expected.some((item) => TYPE_NAMES.has(item) && matchesType(value, item))) {
    out.push({ keyword: "type", pointer, message: `${pointer || "/"} must be ${formatTypeList(expected)}` });
    return;
  }

  if (Object.hasOwn(schema, "const")) {
    const expected = schema.const ?? null;
    if (JSON.stringify(value) !== JSON.stringify(expected)) {
      out.push({ keyword: "const", pointer, message: `${pointer || "/"} must be ${renderValue(expected)}` });
    }
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => JSON.stringify(item) === JSON.stringify(value))) {
    const values = schema.enum.map(renderValue).join(", ");
    out.push({ keyword: "enum", pointer, message: `${pointer || "/"} must be one of${values ? ` ${values}` : ""}` });
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      out.push({ keyword: "minimum", pointer, message: `${pointer || "/"} must be >= ${schema.minimum}` });
    }
    if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum) {
      out.push({ keyword: "exclusiveMinimum", pointer, message: `${pointer || "/"} must be > ${schema.exclusiveMinimum}` });
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      out.push({ keyword: "maximum", pointer, message: `${pointer || "/"} must be <= ${schema.maximum}` });
    }
    if (typeof schema.exclusiveMaximum === "number" && value >= schema.exclusiveMaximum) {
      out.push({ keyword: "exclusiveMaximum", pointer, message: `${pointer || "/"} must be < ${schema.exclusiveMaximum}` });
    }
    if (typeof schema.multipleOf === "number" && !isMultipleOf(value, schema.multipleOf)) {
      out.push({ keyword: "multipleOf", pointer, message: `${pointer || "/"} must be a multiple of ${schema.multipleOf}` });
    }
  }

  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) {
      out.push({ keyword: "minLength", pointer, message: `${pointer || "/"} must have length >= ${schema.minLength}` });
    }
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) {
      out.push({ keyword: "maxLength", pointer, message: `${pointer || "/"} must have length <= ${schema.maxLength}` });
    }
    if (typeof schema.pattern === "string") {
      if (value.length > STRING_MATCH_MAX_LENGTH) {
        out.push({ keyword: "patternTooLongToCheck", pointer, message: `${pointer || "/"} must have length <= ${STRING_MATCH_MAX_LENGTH} to check pattern` });
      } else if (!(compilePattern(schema.pattern)?.test(value) ?? false)) {
        out.push({ keyword: "pattern", pointer, message: `${pointer || "/"} must match ${schema.pattern}` });
      }
    }
    if (typeof schema.format === "string") {
      const ok = formatOk(schema.format, value);
      if (ok === false) out.push({ keyword: "format", pointer, message: `${pointer || "/"} must be ${schema.format}` });
    }
  }

  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      out.push({ keyword: "minItems", pointer, message: `${pointer || "/"} must have length >= ${schema.minItems}` });
    }
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
      out.push({ keyword: "maxItems", pointer, message: `${pointer || "/"} must have length <= ${schema.maxItems}` });
    }
    if (schema.uniqueItems === true) {
      const seen = new Set<string>();
      const duplicate = value.some((item) => {
        const key = JSON.stringify(item);
        if (seen.has(key)) return true;
        seen.add(key);
        return false;
      });
      if (duplicate) out.push({ keyword: "uniqueItems", pointer, message: `${pointer || "/"} must have unique items` });
    }
    const prefix = Array.isArray(schema.prefixItems) ? schema.prefixItems : [];
    prefix.forEach((child, index) => {
      if (index < value.length) check(child, value[index], pointerOf(pointer, String(index)), ctx, out);
    });
    if (schema.items !== undefined) {
      for (let index = prefix.length; index < value.length; index += 1) {
        check(schema.items, value[index], pointerOf(pointer, String(index)), ctx, out);
      }
    }
  }

  if (isRecord(value) && (schema.properties || schema.required || schema.additionalProperties !== undefined || types === "object")) {
    const properties = isRecord(schema.properties) ? schema.properties : {};
    const required = Array.isArray(schema.required) ? schema.required.filter((item): item is string => typeof item === "string") : [];
    for (const key of required) {
      if (!Object.hasOwn(value, key)) out.push({ keyword: "required", pointer: pointerOf(pointer, key), message: `${pointerOf(pointer, key)} is required` });
    }
    for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) {
        check(properties[key], child, pointerOf(pointer, key), ctx, out);
      } else if (schema.additionalProperties === false) {
        out.push({ keyword: "additionalProperties", pointer: pointerOf(pointer, key), message: `${pointerOf(pointer, key)} is not allowed` });
      } else if (schema.additionalProperties !== undefined) {
        check(schema.additionalProperties, child, pointerOf(pointer, key), ctx, out);
      }
    }
  }

  if (Array.isArray(schema.allOf)) {
    for (const child of schema.allOf) check(child, value, pointer, ctx, out);
  }
  if (Array.isArray(schema.anyOf)) {
    const matched = schema.anyOf.some((child) => checkQuiet(child, value, ctx));
    if (!matched) out.push({ keyword: "anyOf", pointer, message: `${pointer || "/"} must match at least one schema` });
  }
  if (Array.isArray(schema.oneOf)) {
    const matched = schema.oneOf.filter((child) => checkQuiet(child, value, ctx)).length;
    if (matched !== 1) out.push({ keyword: "oneOf", pointer, message: `${pointer || "/"} must match exactly one schema` });
  }
}

function checkQuiet(schema: ToolSchema | undefined, value: JsonValue, ctx: CheckContext): boolean {
  const local: ToolInputViolation[] = [];
  check(schema, value, "", { root: ctx.root, seen: new Set(ctx.seen) }, local);
  return local.length === 0;
}

/**
 * Violations for one instance, sorted and capped at 10.
 *
 * @param schema The schema.
 * @param value The value.
 * @see {@link ToolSchema}
 */
export function validateToolInput(schema: ToolSchema, value: JsonValue): string[] {
  const out: ToolInputViolation[] = [];
  check(schema, value, "", { root: schema, seen: new Set() }, out);
  return sortViolations(out).slice(0, MAX_VIOLATIONS).map((item) => item.message);
}

/**
 * Returns the schema to send to a provider. A root with `properties` and no `type` gets
 * `type: "object"`, as Azure requires.
 * The change is made on a deep copy, so the caller's object stays as it was.
 * @param schema The output schema the caller gave.
 * @see {@link SchemaNode}
 */
export function normalizeOutputSchema(schema: SchemaNode): SchemaNode {
  const copy = structuredClone(schema);
  if (copy.properties !== undefined && copy.type === undefined) copy.type = "object";
  return copy;
}
