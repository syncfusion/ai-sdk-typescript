import type { ModelRequest } from "@syncfusion/ai-contract";

/**
 * Gemini's responseSchema accepts only an OpenAPI subset, so JSON Schema keywords it rejects are
 * removed.
 *
 * @internal
 */
export function toGeminiSchema(schema: ModelRequest["outputSchema"]): ModelRequest["outputSchema"] {
  return sanitizeGeminiSchemaNode(schema) as ModelRequest["outputSchema"];
}

export const GEMINI_STRIPPED_KEYWORDS = new Set([
  "$schema",
  "additionalProperties",
  "default",
  "examples",
  "$id",
  "$ref",
  "$defs",
  "definitions",
  "const",
  "title",
]);

type GeminiSchemaValue = ReturnType<typeof sanitizeGeminiSchemaNode>;

function copySanitizedKey(out: Record<string, GeminiSchemaValue>, key: string, value: GeminiSchemaValue): void {
  if (key === "type" && Array.isArray(value)) {
    const types = value.filter((t) => typeof t === "string" && t.length > 0);
    const hasNull = types.includes("null");
    const nonNull = types.filter((t) => t !== "null");
    out.type = nonNull[0] ?? "string";
    if (hasNull) out.nullable = true;
    return;
  }

  if (key === "required" && Array.isArray(value) && value.length === 0) {
    return;
  }

  if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
    const cleanProps: Record<string, unknown> = {};
    for (const [propName, propSchema] of Object.entries(value)) {
      cleanProps[propName] = sanitizeGeminiSchemaNode(propSchema);
    }
    out.properties = cleanProps;
    if (Object.keys(cleanProps).length === 0) {
      delete out.required;
    }
    return;
  }

  out[key] = sanitizeGeminiSchemaNode(value);
}

export function sanitizeGeminiSchemaNode(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map((item: unknown) => sanitizeGeminiSchemaNode(item));
  }
  if (!node || typeof node !== "object") {
    return node;
  }

  const out: Record<string, unknown> = {};
  const constValue = (node as { const?: unknown }).const;
  const hasConst = Object.prototype.hasOwnProperty.call(node, "const") && constValue !== undefined;

  for (const [key, value] of Object.entries(node)) {
    if (GEMINI_STRIPPED_KEYWORDS.has(key)) continue;
    copySanitizedKey(out, key, value);
  }

  if (hasConst && !Object.prototype.hasOwnProperty.call(out, "enum")) {
    out.enum = [constValue];
  }

  if (out.properties && typeof out.properties === "object" && Object.keys(out.properties).length === 0) {
    delete out.required;
  }

  return out;
}

/**
 * Prepares tool schemas and thought signatures for Gemini, which accepts a smaller subset of JSON
 * Schema than other providers.
 *
 * @example
 * ```js
 * import { ProviderGeminiSchemaSanitizer } from "@syncfusion/ai-providers";
 *
 * const schema = ProviderGeminiSchemaSanitizer.sanitize({ type: ["string", "null"],
 *   title: "Name" });
 * // { type: "string", nullable: true }
 * ```
 * @see {@link ProviderTokenRecord}
 */
export class ProviderGeminiSchemaSanitizer {
  /**
   * Removes the JSON Schema keywords Gemini does not accept.
   *
   * It drops `$schema`, `$id`, `$ref`, `$defs`, `definitions`, `additionalProperties`, `default`,
   * `examples` and `title`, turns `const` into a one-value `enum`, and turns a type list such as
   * `["string", "null"]` into one type with `nullable`.
   *
   * @param {object | string} schemaInput The schema, as an object or as JSON text.
   * @returns {object | string} The cleaned schema, in the same form it was given. An empty input
   * gives `{ type: "object" }`.
   * @see {@link ProviderTokenRecord}
   */
  static sanitize(schemaInput: unknown) {
    if (!schemaInput) return { type: "object" };
    const parsed = typeof schemaInput === "string" ? JSON.parse(schemaInput) : schemaInput;
    const sanitized = sanitizeGeminiSchemaNode(parsed);
    return typeof schemaInput === "string" ? JSON.stringify(sanitized) : sanitized;
  }

  /**
   * Copies a function call part and keeps the model's thought signature on it.
   *
   * Gemini requires the signature to be sent back with the call on the next turn.
   *
   * @param {object} functionCallPart The function call part.
   * @param {string} thoughtSignature The signature to keep.
   * @returns {object} A copy of the part, with `thoughtSignature` set when one was given.
   * @see {@link ProviderTokenRecord}
   */
  static preserveThoughtSignature(functionCallPart: object | null | undefined, thoughtSignature: string) {
    const clone: Record<string, unknown> =
      functionCallPart && typeof functionCallPart === "object" ? { ...functionCallPart } : {};
    if (thoughtSignature) {
      clone.thoughtSignature = String(thoughtSignature);
    }
    return clone;
  }

  /**
   * Reads the thought signature from a response part.
   *
   * @param {object} part A response part.
   * @returns {string | null} The signature, or `null` when there is none.
   * @see {@link ProviderTokenRecord}
   */
  static extractThoughtSignature(part: unknown) {
    const signature = part && typeof part === "object" ? (part as { thoughtSignature?: unknown }).thoughtSignature : null;
    return typeof signature === "string" ? signature : null;
  }
}
