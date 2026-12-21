import { sha256Hex } from "./sha256.js";

/**
 * Serializes a value to canonical JSON, so equal values always produce the same text.
 *
 * Canonical JSON follows RFC 8785 (JCS): object keys are sorted by UTF-16 code units, there is
 * no extra whitespace, and strings and numbers are written the way `JSON.stringify` writes them.
 * Properties whose value is `undefined` are skipped. Because the text is stable, it is safe to
 * hash or compare, and it is the one definition behind `contextFingerprint` and
 * `canonicalKeyHash`. Shared test vectors live in `contract/schema/canonical-vectors.json`.
 *
 * @param {unknown} value A JSON-compatible value.
 * @returns {string} The canonical JSON text.
 *
 * @example
 * ```js
 * import { canonicalizeJson } from "@syncfusion/ai-contract";
 *
 * canonicalizeJson({ b: 1, a: [true, null] }); // '{"a":[true,null],"b":1}'
 * ```
 *
 * @see {@link computeCanonicalSha256}
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalizeJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).filter((key) => record[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`).join(",")}}`;
}

/**
 * Computes a stable fingerprint of a value: the SHA-256 of its canonical JSON.
 *
 * Two values that are equal as JSON always get the same fingerprint, whatever order their keys
 * were written in.
 *
 * @param {unknown} value A JSON-compatible value.
 * @returns {string} The SHA-256 digest as 64 lowercase hex characters.
 *
 * @example
 * ```js
 * import { computeCanonicalSha256 } from "@syncfusion/ai-contract";
 *
 * computeCanonicalSha256({ a: 1, b: 2 }) === computeCanonicalSha256({ b: 2, a: 1 }); // true
 * ```
 *
 * @see {@link canonicalizeJson}
 */
export function computeCanonicalSha256(value: unknown): string {
  return sha256Hex(canonicalizeJson(value));
}
