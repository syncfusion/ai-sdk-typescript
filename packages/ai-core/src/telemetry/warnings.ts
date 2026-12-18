/**
 * Adds a warning code to the `sf.ai.warning` value of a span: a sorted, comma-joined list without
 * duplicates.
 *
 * @param {string | undefined} existing The current value, or `undefined`.
 * @param {string} code The code to add, such as `tool_choice_unsupported`.
 * @returns {string} The new value.
 * @see {@link SfRunner}
 */
export function appendWarning(existing: string | undefined, code: string): string {
  const codes = new Set((existing ?? "").split(",").filter((item) => item.length > 0));
  codes.add(code);
  return [...codes].sort().join(",");
}
