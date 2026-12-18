import { redactCredentials } from "@syncfusion/ai-contract";

/**
 * The text a tool result becomes, and whether it could be written as JSON.
 *
 * @see {@link SfRunner}
 */
export interface SerializedToolResult {
  /**
   * The model-facing text.
   */
  readonly text: string;
  /**
   * `false` when the value could not be written as JSON and `String(value)` was used. The caller
   * warns `tool_result_not_serializable`.
   */
  readonly serializable: boolean;
}

/**
 * Turns the value a tool handler returned into the text the model reads.
 *
 * `null` and `undefined` become `""`; a string is kept; a number or boolean becomes its JSON; a
 * `bigint` becomes its digits;
 * an `Error` becomes the JSON of its redacted `{ name, message }`; any other value becomes its
 * JSON, with a nested `bigint` as a string.
 *
 * @param value What the handler returned.
 * @returns The text, and `serializable: false` when the value had no JSON form (a circular value, a
 * function or a symbol).
 * @see {@link SfRunner}
 */
export function serializeToolResult(value: string | number | boolean | bigint | symbol | object | null | undefined): SerializedToolResult {
  if (value === null || value === undefined) return { text: "", serializable: true };
  if (typeof value === "string") return { text: value, serializable: true };
  if (typeof value === "bigint") return { text: value.toString(), serializable: true };
  if (value instanceof Error) {
    return { text: JSON.stringify({ name: value.name, message: redactCredentials(value.message) }), serializable: true };
  }
  try {
    const json = JSON.stringify(value, (_key, nested: string | number | boolean | bigint | object | null) => (typeof nested === "bigint" ? nested.toString() : nested));
    if (json !== undefined) return { text: json, serializable: true };
  } catch {
    // A circular value has no JSON form; fall through to String().
  }
  return { text: String(value), serializable: false };
}
