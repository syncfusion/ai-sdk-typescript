/** Ranks model aliases for a request. */
import type { RouteModelCandidate } from "./route-types.js";

/**
 * Ranks models for a goal such as the cheapest, the fastest or the best.
 *
 * @example
 * ```js
 * const ranked = RouteAliasRanker.rank("cheap", [
 *   { id: "small", provider: "a", inputPricePerMTok: 0.1 },
 *   { id: "large", provider: "a", inputPricePerMTok: 3 },
 * ]);
 * // ranked[0].id === "small"
 * ```
 * @see {@link SfRunner}
 */
export class RouteAliasRanker {
  /**
   * Orders models by a goal.
   *
   * @param {"cheap" | "fast" | "best"} objective `cheap` sorts by input price, `fast` by measured
   * average
   *   latency, `best` by quality score.
   * @param {Array<{id: string, provider: string, inputPricePerMTok?: number, outputPricePerMTok?:
   * number, latencyEwmaMs?: number, latencySampleCount?: number, qualityScore?: number}>} [models]
   *   The candidates. A model with no data for the goal is left out.
   * @returns {Array<{id: string, provider: string, score: number, reason: string}>} The ranked
   * models,
   *   each with a short reason. An unknown objective gives an empty list.
   * @see {@link SfRunner}
   */
  static rank(objective: "cheap" | "fast" | "best", models: RouteModelCandidate[] = []) {
    const obj = String(objective ?? "").trim().toLowerCase();
    const list = [...models];
    if (obj === "cheap") {
      return list
        .filter((m): m is RouteModelCandidate & { inputPricePerMTok: number } => m.inputPricePerMTok !== undefined && m.inputPricePerMTok !== null)
        .sort(
          (a, b) =>
            a.inputPricePerMTok - b.inputPricePerMTok ||
            (a.outputPricePerMTok ?? Number.MAX_SAFE_INTEGER) - (b.outputPricePerMTok ?? Number.MAX_SAFE_INTEGER),
        )
        .map((m) => ({
          id: m.id,
          provider: m.provider,
          score: m.inputPricePerMTok,
          reason: `cheapest: input $${Number(m.inputPricePerMTok).toFixed(2)}/MTok (source: ${m.inputPriceSource ?? "catalog"})`,
        }));
    }
    if (obj === "fast") {
      return list
        .filter((m): m is RouteModelCandidate & { latencyEwmaMs: number } => m.latencyEwmaMs !== undefined && m.latencyEwmaMs !== null && (m.latencySampleCount ?? 0) > 0)
        .sort((a, b) => a.latencyEwmaMs - b.latencyEwmaMs)
        .map((m) => ({
          id: m.id,
          provider: m.provider,
          score: m.latencyEwmaMs,
          reason: `fastest: ${Math.round(m.latencyEwmaMs)} ms EWMA over ${m.latencySampleCount} observations (measured)`,
        }));
    }
    if (obj === "best") {
      return list
        .filter((m): m is RouteModelCandidate & { qualityScore: number } => m.qualityScore !== undefined && m.qualityScore !== null)
        .sort((a, b) => b.qualityScore - a.qualityScore)
        .map((m) => ({
          id: m.id,
          provider: m.provider,
          score: m.qualityScore,
          reason: `highest quality: ${Number(m.qualityScore).toFixed(1)}/10 (source: ${m.qualityScoreSource ?? "catalog"})`,
        }));
    }
    return [];
  }
}
