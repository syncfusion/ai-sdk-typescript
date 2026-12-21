// Cosine similarity, with Vercel's rules (packages/ai/src/util/cosine-similarity.ts).

/**
 * Measures how alike two vectors point, from `-1` (opposite) to `1` (the same direction).
 *
 * @example
 * ```ts
 * import { cosineSimilarity } from "@syncfusion/ai-providers";
 *
 * console.log(cosineSimilarity([1, 0], [1, 0])); // 1
 * console.log(cosineSimilarity([1, 0], [0, 1])); // 0
 * ```
 *
 * @param a The first vector.
 * @param b The second vector.
 * @returns The cosine of the angle between them, or `0` when either vector has zero length.
 * @throws {RangeError} When the vectors differ in length.
 * @see {@link embedMany}
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new RangeError(`Vectors must have the same length (a: ${a.length}, b: ${b.length}).`);
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  return normA === 0 || normB === 0 ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
