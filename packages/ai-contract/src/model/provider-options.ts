import type { JsonValue } from "../canonical/json-value.js";

/**
 * Settings that only one provider understands, keyed by provider kind (`openai`, `anthropic`, ...).
 * JSON only; never recorded.
 *
 * @see {@link JsonValue}
 * @see {@link ModelCallSettings}
 * @see {@link AIProvider}
 */
export type ProviderOptions = Readonly<Record<string, Readonly<Record<string, JsonValue>>>>;

/**
 * A JSON object: string keys with {@link JsonValue} values.
 *
 * @see {@link JsonValue}
 */
export type JsonObject = { [key: string]: JsonValue };

const FORBIDDEN_KEYS = ["__proto__", "constructor", "prototype"];

/**
 * Deepest nesting `providerOptions.<kind>` may have. The merge recurses, so this bounds the stack.
 *
 * @see {@link JsonObject}
 */
export const MAX_PROVIDER_OPTIONS_DEPTH = 32;

const REPLACEMENTS: Readonly<Record<string, string>> = {
  tools: "tools registered on the runner",
  tool_choice: "toolChoice",
  toolConfig: "toolChoice",
  stream: "the streaming API",
  stream_options: "the streaming API",
  model: "the provider descriptor's model",
  messages: "the run input",
  contents: "the run input",
  system: "instructions",
  systemInstruction: "instructions",
};

function isObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertSafe(value: JsonValue, kind: string, depth = 0): void {
  if (depth > MAX_PROVIDER_OPTIONS_DEPTH) {
    throw new RangeError(`providerOptions.${kind} is nested deeper than ${MAX_PROVIDER_OPTIONS_DEPTH} levels.`);
  }
  if (Array.isArray(value)) {
    for (const item of value) assertSafe(item, kind, depth + 1);
    return;
  }
  if (!isObject(value)) return;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.includes(key)) {
      throw new RangeError(`providerOptions.${kind} must not contain the key "${key}".`);
    }
    assertSafe(value[key], kind, depth + 1);
  }
}

function clone(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(clone);
  if (isObject(value)) {
    const out: JsonObject = {};
    for (const key of Object.keys(value)) out[key] = clone(value[key]);
    return out;
  }
  return value;
}

function deepMerge(target: JsonObject, source: JsonObject): void {
  for (const key of Object.keys(source)) {
    const incoming = source[key];
    const existing = target[key];
    if (isObject(existing) && isObject(incoming)) deepMerge(existing, incoming);
    else target[key] = clone(incoming);
  }
}

/**
 * Deep-merges the options for one provider kind into a request body. Objects merge, arrays and
 * scalars replace.
 * `aliases` are other kinds read first, so the provider's own key wins. A reserved key throws
 * `RangeError`.
 * Returns a new body; the inputs are not changed.
 *
 * @param kind The provider kind whose options to merge, such as `openai`.
 * @param body The request body to merge into. It is not changed.
 * @param options The caller's provider options, keyed by provider kind. Nothing is merged when
 * absent.
 * @param reservedKeys Keys of the request body that the SDK owns; an option with one of these names
 * is refused.
 * @param aliases Other kinds to read first, so the provider's own key wins. Defaults to none.
 * @returns A new body with the options merged in.
 * @throws {RangeError} When an option uses a reserved key.
 *
 * @example
 * ```ts
 * import { mergeProviderOptions } from "@syncfusion/ai-contract";
 *
 * const body = { model: "gpt-4.1", messages: [] };
 * const merged = mergeProviderOptions("openai", body, { openai: { user: "u-42" },
 *   anthropic: { top_k: 5 } }, ["model", "messages"]);
 * console.log(JSON.stringify(merged));
 * try {
 *   mergeProviderOptions("openai", body, { openai: { model: "other" } }, ["model", "messages"]);
 * } catch (error) {
 *   console.log(`${(error as Error).name}: ${(error as Error).message}`);
 * }
 * ```
 * @see {@link JsonValue}
 * @see {@link ProviderOptions}
 */
export function mergeProviderOptions(
  kind: string,
  body: Record<string, JsonValue>,
  options: ProviderOptions | undefined,
  reservedKeys: ReadonlyArray<string>,
  aliases: ReadonlyArray<string> = [],
): Record<string, JsonValue> {
  const result = clone(body) as JsonObject;
  if (!options) return result;
  for (const source of [...aliases, kind]) {
    if (!Object.prototype.hasOwnProperty.call(options, source)) continue;
    const fragment = options[source];
    assertSafe(fragment, source);
    for (const key of Object.keys(fragment)) {
      if (reservedKeys.includes(key)) {
        const use = REPLACEMENTS[key];
        throw new RangeError(
          `providerOptions.${source}.${key} is reserved by the SDK` + (use ? `; use ${use} instead.` : "."),
        );
      }
    }
    deepMerge(result, fragment as JsonObject);
  }
  return result;
}
