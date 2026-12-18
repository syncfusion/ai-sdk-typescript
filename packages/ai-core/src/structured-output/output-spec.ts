import { isStandardSchema, standardSchemaToJsonSchema } from "@syncfusion/ai-contract";
import type { JsonValue, SchemaNode, StandardSchemaLike } from "@syncfusion/ai-contract";

/**
 * Which Vercel `Output` helper made a spec.
 *
 * @see {@link OutputSchema}
 */
export type OutputKind = "text" | "object" | "array" | "choice" | "json";

/**
 * What a run's final answer must be. Build one with {@link Output}. `T` is the type of the final
 * value; `JsonValue` when the schema is a plain JSON Schema.
 *
 * @see {@link OutputKind}
 * @see {@link SchemaNode}
 * @see {@link SfRunner}
 */
export interface OutputSchema<T = JsonValue> {
  /**
   * The helper that made the spec.
   */
  readonly kind: OutputKind;
  /**
   * The schema name sent to providers that take one. Default: `structured_output`.
   */
  readonly name?: string;
  /**
   * What the answer is, sent to the provider with the schema. Default: none.
   */
  readonly description?: string;
  /**
   * The JSON Schema that is sent, with the `elements` or `result` wrapper when there is one. Absent
   * for `text` and `json`.
   */
  readonly schema?: SchemaNode;
  /**
   * The key of the wrapper object that `RunResult.output` unwraps. Absent when the answer is not
   * wrapped.
   */
  readonly unwrapKey?: "elements" | "result";
  /**
   * `true` when the run asked for strict structured output (`isStrictOutput: true`). Set by the
   * runner, not by the helpers.
   */
  readonly strict?: boolean;
  /** Type-only carrier of `T`. Not present at runtime. */
  readonly types?: {
    /**
     * Type-only member that carries `T`. Never called.
     *
     * @param value Unused.
     */
    setOutput(value: T): void;
  };
  /**
   * Checks the final value (unwrapped) with the Standard Schema validator the spec came from.
   * Absent for a plain JSON Schema.
   */
  readonly validate?: (answer: JsonValue) => Promise<boolean>;
}

/**
 * What `Output.object` and the element of `Output.array` take: a Standard Schema validator (Zod
 * and others) or a JSON Schema.
 *
 * @see {@link Output}
 * @see {@link SchemaNode}
 */
export type OutputSchemaInput<T = JsonValue> = StandardSchemaLike<T> | SchemaNode;

function toJsonSchema(schema: OutputSchemaInput<JsonValue>, helper: string): SchemaNode {
  if (!isStandardSchema(schema)) return schema as SchemaNode;
  const emitted = standardSchemaToJsonSchema(schema);
  if (!emitted || typeof emitted !== "object") throw new TypeError(`${helper} got a validator that cannot produce a JSON Schema.`);
  return emitted as SchemaNode;
}

async function passes(schema: StandardSchemaLike<JsonValue>, value: JsonValue): Promise<boolean> {
  const result = await schema["~standard"].validate(value);
  return !("issues" in result && result.issues !== undefined);
}

/**
 * Removes the `null` values that strict mode added: a `null` property that the caller's schema does
 * not list in `required`
 * and does not allow to be `null`.
 *
 * @param {SchemaNode | boolean | undefined} schema The caller's schema.
 * @param {JsonValue} value The parsed answer.
 * @returns {JsonValue} A copy of the answer without the added `null` values.
 * @see {@link SchemaNode}
 */
export function stripAddedNulls(schema: SchemaNode | boolean | undefined, value: JsonValue): JsonValue {
  if (typeof schema !== "object" || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return typeof schema.items === "object" ? value.map((item) => stripAddedNulls(schema.items as SchemaNode, item)) : value;
  const out: Record<string, JsonValue> = {};
  for (const [key, child] of Object.entries(value)) {
    const property = schema.properties?.[key];
    const allowsNull = typeof property === "object" && (property.type === "null" || (Array.isArray(property.type) && property.type.includes("null")));
    if (child === null && property !== undefined && !(schema.required ?? []).includes(key) && !allowsNull) continue;
    out[key] = stripAddedNulls(property, child);
  }
  return out;
}

interface OutputLabels {
  /**
   * The schema name sent to providers that take one.
   */
  name?: string;
  /**
   * What the answer is.
   */
  description?: string;
}

function labels(options: OutputLabels): { name?: string; description?: string } {
  return { ...(options.name !== undefined ? { name: options.name } : {}), ...(options.description !== undefined ? { description: options.description } : {}) };
}

/**
 * What a run result needs to read `output`: whether the answer is parsed, and the wrapper key to
 * unwrap.
 *
 * @see {@link OutputKind}
 */
export interface OutputShape {
  /**
   * `true` when the run had an output spec other than text.
   */
  hasOutputSchema: boolean;
  /**
   * The wrapper key to unwrap. Absent when the answer is not wrapped.
   */
  outputKey?: "elements" | "result";
  /**
   * Strict output: removes the `null` values it added before the answer is unwrapped.
   */
  outputTransform?: (parsed: JsonValue) => JsonValue;
}

function outputObject<T>(options: OutputLabels & { schema: StandardSchemaLike<T> }): OutputSchema<T>;
function outputObject(options: OutputLabels & { schema: SchemaNode }): OutputSchema;
function outputObject(options: OutputLabels & { schema: OutputSchemaInput<JsonValue> }): OutputSchema<JsonValue> {
  if (!options || typeof options.schema !== "object" || options.schema === null) throw new TypeError("Output.object() needs { schema }.");
  const schema = toJsonSchema(options.schema, "Output.object()");
  const standard = isStandardSchema(options.schema) ? options.schema : undefined;
  return { kind: "object", ...labels(options), schema, ...(standard ? { validate: (answer: JsonValue) => passes(standard, answer) } : {}) };
}

function outputArray<T>(options: OutputLabels & { element: StandardSchemaLike<T> }): OutputSchema<T[]>;
function outputArray(options: OutputLabels & { element: SchemaNode }): OutputSchema<JsonValue[]>;
function outputArray(options: OutputLabels & { element: OutputSchemaInput<JsonValue> }): OutputSchema<JsonValue[]> {
  if (!options || typeof options.element !== "object" || options.element === null) throw new TypeError("Output.array() needs { element }.");
  const element = toJsonSchema(options.element, "Output.array()");
  const standard = isStandardSchema(options.element) ? options.element : undefined;
  return {
    kind: "array",
    ...labels(options),
    unwrapKey: "elements",
    schema: { type: "object", properties: { elements: { type: "array", items: element } }, required: ["elements"], additionalProperties: false },
    ...(standard ? { validate: async (answer: JsonValue) => Array.isArray(answer) && (await Promise.all(answer.map((item) => passes(standard, item)))).every(Boolean) } : {}),
  };
}

/**
 * The Vercel `Output` specs: what a run's final answer must be.
 *
 * @see {@link OutputSchema}
 * @see {@link SchemaNode}
 * @see {@link RunnerOptions}
 */
export const Output = {
  /**
   * A plain-text answer. This is the default.
   */
  text(): OutputSchema {
    return { kind: "text" };
  },

  /**
   * An object that matches a JSON Schema. `RunResult.output` is the parsed object.
   *
   * @param options The `schema` (a Standard Schema validator such as Zod, or a JSON Schema), and an
   * optional `name` and `description`.
   * @throws {TypeError} When the schema is missing, or a validator cannot produce a JSON Schema.
   */
  object: outputObject,

  /**
   * An array whose items match `element`. The model answers `{ "elements": [...] }`;
   * `RunResult.output` is the array.
   *
   * @param options The `element` schema (a Standard Schema validator or a JSON Schema), and an
   * optional `name` and `description`.
   * @throws {TypeError} When the element is missing, or a validator cannot produce a JSON Schema.
   */
  array: outputArray,

  /**
   * One of a fixed list of strings. The model answers `{ "result": "<option>" }`;
   * `RunResult.output` is the string.
   *
   * @param options The `options`, and an optional `name` and `description`.
   */
  choice(options: OutputLabels & { options: readonly string[] }): OutputSchema<string> {
    if (!options || !Array.isArray(options.options) || options.options.length === 0) throw new TypeError("Output.choice() needs a non-empty { options }.");
    return {
      kind: "choice",
      ...labels(options),
      unwrapKey: "result",
      schema: { type: "object", properties: { result: { type: "string", enum: [...options.options] } }, required: ["result"], additionalProperties: false },
    };
  },

  /**
   * Any JSON value, with no schema. `RunResult.output` is the parsed value.
   *
   * @param options An optional `name` and `description`.
   */
  json(options: OutputLabels = {}): OutputSchema {
    return { kind: "json", ...labels(options) };
  },
};
