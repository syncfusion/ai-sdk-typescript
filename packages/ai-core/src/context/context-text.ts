/** Counts tokens and scores the text overlap of context items. */

/**
 * Estimates how many tokens a text will use, without calling a tokenizer.
 *
 * Each CJK or emoji code point counts as one token; every other character counts a quarter token,
 * and that part is rounded up. It is rough but deterministic, and the .NET and TypeScript SDKs use
 * the same formula, so a context budget gives the same result in both.
 *
 * @param {string} text The text to measure. `null` and `undefined` count as empty.
 * @returns {number} The estimated token count.
 *
 * @example
 * ```js
 * // estimateTokens is exported by the context module of this package (src/context.js).
 * estimateTokens("Hello, world!"); // 4
 * ```
 * @see {@link SfRunner}
 */
export function estimateTokens(text: unknown): number {
  let wide = 0;
  let narrowUnits = 0;
  for (const char of String(text ?? "")) {
    const code = char.codePointAt(0)!;
    if (isWideCodePoint(code)) wide += 1;
    else narrowUnits += char.length;
  }
  return wide + Math.ceil(narrowUnits / 4);
}

// CJK scripts, fullwidth forms and emoji: about one token per code point.
function isWideCodePoint(code: number): boolean {
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x2600 && code <= 0x27bf) ||
    (code >= 0x1f000 && code <= 0x1faff) ||
    (code >= 0x20000 && code <= 0x2ffff)
  );
}

// Format-preserving mask: keep the last four characters of an alphanumeric value, star the rest,
// keep separators.
/** @internal */
export function isAsciiAlnum(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/** @internal */
export function recencyBoost(seconds: number | undefined): number {
  if (seconds === undefined) return 0;
  if (seconds <= 30) return 150;
  if (seconds <= 300) return 75;
  return 0;
}

// Normalized keyword overlap between the prompt and the item's name, description and field names,
// scaled to 0..200.
/** @internal */
export function extractWords(text: unknown): Set<string> {
  const out = new Set<string>();
  for (const word of String(text).toLowerCase().split(/[^a-z0-9]+/)) {
    if (word.length > 2) out.add(word);
  }
  return out;
}

/** @internal */
export function overlapScore(promptWords: Set<string>, itemWords: Set<string>): number {
  if (promptWords.size === 0 || itemWords.size === 0) return 0;
  let shared = 0;
  for (const word of itemWords) if (promptWords.has(word)) shared += 1;
  return Math.floor((200 * shared) / itemWords.size);
}

/**
 * The score of two embedding vectors; `0` when either is not a vector or they differ in length, so
 * a bad embedder never fails a run.
 *
 * @internal
 */
export function vectorSimilarity(a: unknown, b: unknown): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as number;
    const y = b[i] as number;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  return normA === 0 || normB === 0 ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
