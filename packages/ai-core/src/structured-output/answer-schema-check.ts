/** Tests whether a model answer is valid JSON, matches an output schema, or was cut off. */
import type { JsonValue, ToolSchema } from "../tools/tool-input-schema.js";
import { validateToolInput } from "../tools/tool-input-schema.js";
import type { StructuredOutputSchema } from "./structured-schema.js";
import { stripAddedNulls } from "./output-spec.js";
import { tolerantSnapshot } from "./structured-stream.js";

/** @internal */
export function validateOutputSchema(text: unknown, schema: StructuredOutputSchema | undefined, isJson = false, isStrict = false) {
  if (!schema && !isJson) return true;
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(text ?? ""));
  } catch {
    return false;
  }
  if (!schema) return true;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
  const answer = isStrict ? stripAddedNulls(schema, parsed as JsonValue) : (parsed as JsonValue);
  return validateToolInput(schema as ToolSchema, answer).length === 0;
}

/**
 * True when the text starts a JSON object that has not closed, so the answer was cut off rather
 * than wrong.
 *
 * @internal
 */
export function isTruncatedJson(text: string | undefined): boolean {
  const snapshot = tolerantSnapshot(text ?? "");
  return snapshot !== null && !snapshot.completePaths.includes("");
}
