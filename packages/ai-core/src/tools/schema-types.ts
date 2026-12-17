/**
 * Maps a JSON value to its corresponding JSON Schema type string.
 *
 * JavaScript's `typeof` operator does not directly map to JSON Schema types for all values:
 * - Arrays are `"object"` in typeof but `"array"` in JSON Schema
 * - Integers are `"number"` in typeof but `"integer"` in JSON Schema
 * - `null` is `"object"` in typeof but `"null"` in JSON Schema
 *
 * This function provides the correct mapping for schema validation.
 *
 * @param value The JSON value to map to a type string
 * @returns The JSON Schema type string: "array", "integer", "null", "object", "number", "string",
 * or "boolean"
 *
 * @example
 * getJsonSchemaType([1, 2]) // "array"
 * getJsonSchemaType(42)      // "integer"
 * getJsonSchemaType(3.14)    // "number"
 * getJsonSchemaType(null)    // "null"
 * getJsonSchemaType({})      // "object"
 * getJsonSchemaType("text")  // "string"
 * getJsonSchemaType(true)    // "boolean"
 * @see {@link SfRunner}
 */
export function getJsonSchemaType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  const t = typeof value;
  // Check if numeric value is an integer
  if (t === "number" && Number.isInteger(value)) return "integer";
  return t; // "string", "number" (for floats), "boolean", "object"
}
