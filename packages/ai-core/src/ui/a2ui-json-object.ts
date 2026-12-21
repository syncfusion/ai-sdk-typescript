/** A JSON object of an A2UI message and the check for one. */
/**
 * A JSON object whose members have not been checked yet.
 *
 * @see {@link SfRunner}
 */
export type A2UiJsonObject = Record<string, unknown>;

/**
 * Whether a value is a non-null object whose members have not been checked.
 *
 * @internal
 */
export function isJsonObject(value: unknown): value is A2UiJsonObject {
  return typeof value === "object" && value !== null;
}
