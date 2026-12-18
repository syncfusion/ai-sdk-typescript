const KEY_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)[-_][A-Za-z0-9_-]{12,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/g,
  /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
];

/**
 * Removes the given credential values and anything shaped like a provider key from text, such as a
 * provider's error
 * body that echoes the key it was sent.
 *
 * @example
 * ```ts
 * import { redactCredentials } from "@syncfusion/ai-contract";
 *
 * const text = "The key sk-abc123 was rejected.";
 * console.log(redactCredentials(text, ["sk-abc123"])); // The key [REDACTED:SECRET] was rejected.
 * ```
 *
 * @param text The text to clean.
 * @param credentials Credential values to remove. Values shorter than 8 characters are ignored.
 * Defaults to none.
 * @returns The text with each match replaced by `[REDACTED:SECRET]`.
 * @see {@link AIError}
 */
export function redactCredentials(text: string, credentials: ReadonlyArray<string | null | undefined> = []): string {
  let result = text;
  for (const value of credentials) {
    if (value && value.length >= 8) result = result.split(value).join("[REDACTED:SECRET]");
  }
  for (const pattern of KEY_PATTERNS) result = result.replace(pattern, "[REDACTED:SECRET]");
  return result;
}
