/** Formats text for the assist view. */
/**
 * Formatting helpers for the assistant's screens: durations, cost and budget warnings, and text for
 * speech.
 *
 * @example
 * ```js
 * AssistViewFormatting.formatDuration(65000); // "1m 5s"
 * AssistViewFormatting.getBudgetWarningState(8, 10); // "warning"
 * ```
 *
 * @see {@link SfRunner}
 */
export class AssistViewFormatting {
  /**
   * Formats a duration for display.
   *
   * @param {number} durationMs The duration in milliseconds.
   * @returns {string} For example `850ms`, `2.5s` or `1m 5s`.
   * @see {@link SfRunner}
   */
  static formatDuration(durationMs: number | null | undefined): string {
    const ms = Number(durationMs ?? 0);
    if (ms < 1000) return `${ms}ms`;
    const seconds = ms / 1000;
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    const mins = Math.floor(seconds / 60);
    const remSec = Math.round(seconds % 60);
    return `${mins}m ${remSec}s`;
  }

  /**
   * Calculates the cost of a call from its tokens and the prices.
   *
   * @param {number} promptTokens The tokens in the prompt.
   * @param {number} completionTokens The tokens in the answer.
   * @param {number} inputPricePerMillion The price of a million input tokens.
   * @param {number} outputPricePerMillion The price of a million output tokens.
   * @returns {number} The cost, rounded to 6 decimals.
   * @see {@link SfRunner}
   */
  static calculateCost(promptTokens: number, completionTokens: number, inputPricePerMillion: number, outputPricePerMillion: number): number {
    return Number(
      (((promptTokens * inputPricePerMillion + completionTokens * outputPricePerMillion) / 1_000_000)).toFixed(6),
    );
  }

  /**
   * Tells how close spending is to a budget.
   *
   * @param {number} totalCost The amount spent.
   * @param {number} budget The budget. A budget of 0 or less gives `none`.
   * @returns {"none" | "warning" | "exceeded"} `warning` from 80% of the budget, and `exceeded`
   * from 100%.
   * @see {@link SfRunner}
   */
  static getBudgetWarningState(totalCost: number, budget: number): "none" | "warning" | "exceeded" {
    if (budget <= 0) return "none";
    const ratio = totalCost / budget;
    if (ratio >= 1.0) return "exceeded";
    if (ratio >= 0.8) return "warning";
    return "none";
  }
}
