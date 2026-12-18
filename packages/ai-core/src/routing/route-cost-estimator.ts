/** Estimates the cost of a routed call. */
import { estimateTokens } from "../context/context-text.js";

/**
 * Estimates how many tokens a call will use and what it will cost, before and after the call.
 *
 * @example
 * ```js
 * const pricing = { inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 15 };
 * const reserved = RouteCostEstimator.estimateReservedCostUsd(pricing, 2000, 500);
 * ```
 * @see {@link SfRunner}
 */
export class RouteCostEstimator {
  /**
   * How many output tokens to reserve when the caller does not give a limit: `1024`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_OUTPUT_RESERVE_TOKENS = 1024;

  /**
   * Estimates the tokens in a text as its length divided by four, at least 1 for a non-empty text.
   *
   * @param {string} [text] The text.
   * @returns {number} The estimated tokens, `0` for an empty text.
   * @see {@link SfRunner}
   */
  static estimateTokens(text = "") {
    const s = String(text ?? "");
    return s.length === 0 ? 0 : Math.max(1, estimateTokens(s));
  }

  /**
   * Estimates the highest cost of a call, before it runs, so budget can be reserved.
   *
   * @param {{inputUsdPerMillionTokens?: number, outputUsdPerMillionTokens?: number}} pricing The
   * model's prices in US dollars per million tokens.
   * @param {number} promptTokens The tokens in the prompt.
   * @param {number | null} [maxTokens] The most output tokens the call can produce. The default
   * reserve is used when it is left out.
   * @returns {number} The cost in US dollars, rounded to 8 decimals.
   * @see {@link SfRunner}
   */
  static estimateReservedCostUsd(pricing: {inputUsdPerMillionTokens?: number, outputUsdPerMillionTokens?: number}, promptTokens: number, maxTokens: number | null = null) {
    const reservedOutput = maxTokens && maxTokens > 0 ? maxTokens : RouteCostEstimator.DEFAULT_OUTPUT_RESERVE_TOKENS;
    const inputCost = (Math.max(0, promptTokens) / 1_000_000) * (pricing?.inputUsdPerMillionTokens ?? 0);
    const outputCost = (reservedOutput / 1_000_000) * (pricing?.outputUsdPerMillionTokens ?? 0);
    return Number((inputCost + outputCost).toFixed(8));
  }

  /**
   * Calculates the real cost of a finished call.
   *
   * @param {{inputUsdPerMillionTokens?: number, outputUsdPerMillionTokens?: number}} pricing The
   * model's prices in US dollars per million tokens.
   * @param {number} promptTokens The tokens in the prompt.
   * @param {number} completionTokens The tokens in the answer.
   * @returns {number} The cost in US dollars, rounded to 8 decimals.
   * @see {@link SfRunner}
   */
  static calculateActualCostUsd(pricing: {inputUsdPerMillionTokens?: number, outputUsdPerMillionTokens?: number}, promptTokens: number, completionTokens: number) {
    const inputCost = (Math.max(0, promptTokens) / 1_000_000) * (pricing?.inputUsdPerMillionTokens ?? 0);
    const outputCost = (Math.max(0, completionTokens) / 1_000_000) * (pricing?.outputUsdPerMillionTokens ?? 0);
    return Number((inputCost + outputCost).toFixed(8));
  }
}
