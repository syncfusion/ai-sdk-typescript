import { AIError } from "../errors/ai-error.js";
import type { ModelTokenCounts } from "../model/model-token-counts.js";

/**
 * What a million tokens of one model cost, in US dollars. A `ModelPricingTable` from
 * `@syncfusion/ai-diagnostics` fits.
 *
 * @see {@link estimateCostUsd}
 */
export interface TelemetryPricing {
  /**
   * The id of the model.
   */
  modelId: string;
  /**
   * The input cost per million tokens usd.
   */
  inputCostPerMillionTokensUsd: number;
  /**
   * The output cost per million tokens usd.
   */
  outputCostPerMillionTokensUsd: number;
  /**
   * Price of a million cached input tokens. Without it, cached tokens cost the input price.
   */
  cachedInputCostPerMillionTokensUsd?: number;
}

function validPrice(modelId: string, direction: "input" | "output" | "cached input", price: number): number {
  if (!Number.isFinite(price) || price < 0) {
    throw new AIError(`Price of the ${direction} tokens of model '${modelId}' must be a finite number of zero or more, got ${price}.`, { code: "pricing.invalid" });
  }
  return price;
}

/**
 * Checks the rows of a pricing table and indexes them by lower-case model id. A row without a model
 * id is skipped; a negative or non-finite price fails with `pricing.invalid`.
 *
 * @example
 * ```ts
 * import { indexPricing } from "@syncfusion/ai-contract";
 *
 * const prices = indexPricing([{
 *   modelId: "gpt-4o-mini",
 *   inputCostPerMillionTokensUsd: 0.15,
 *   outputCostPerMillionTokensUsd: 0.6,
 * }]);
 * console.log(prices.has("gpt-4o-mini")); // true
 * ```
 *
 * @param rows The pricing rows.
 * @returns The rows by lower-case model id.
 * @see {@link estimateCostUsd}
 */
export function indexPricing(rows: ReadonlyArray<TelemetryPricing> | undefined): Map<string, TelemetryPricing> {
  const index = new Map<string, TelemetryPricing>();
  for (const row of rows ?? []) {
    const id = String(row.modelId ?? "").toLowerCase();
    if (!id) continue;
    index.set(id, {
      modelId: row.modelId,
      inputCostPerMillionTokensUsd: validPrice(id, "input", Number(row.inputCostPerMillionTokensUsd ?? 0)),
      outputCostPerMillionTokensUsd: validPrice(id, "output", Number(row.outputCostPerMillionTokensUsd ?? 0)),
      ...(row.cachedInputCostPerMillionTokensUsd !== undefined ? { cachedInputCostPerMillionTokensUsd: validPrice(id, "cached input", Number(row.cachedInputCostPerMillionTokensUsd)) } : {}),
    });
  }
  return index;
}

/**
 * Estimates what a model call cost, in US dollars rounded to 8 decimals. Cached input tokens cost
 * the cached price when the row has one, else the input price. Live telemetry and the saved-run
 * export both use it, so they agree.
 *
 * @example
 * ```ts
 * import { indexPricing, estimateCostUsd } from "@syncfusion/ai-contract";
 *
 * const prices = indexPricing([{
 *   modelId: "gpt-4o-mini",
 *   inputCostPerMillionTokensUsd: 0.15,
 *   outputCostPerMillionTokensUsd: 0.6,
 * }]);
 * console.log(estimateCostUsd(prices, "gpt-4o-mini", { input: 1000, output: 500 }));
 * // 0.00045
 * ```
 *
 * @param prices The rows from {@link indexPricing}.
 * @param modelId The model, or `undefined`.
 * @param tokenCounts The tokens, or `undefined`.
 * @returns The cost, or `undefined` when the model has no price or the tokens are unknown.
 * @see {@link indexPricing}
 */
export function estimateCostUsd(
  prices: ReadonlyMap<string, TelemetryPricing>,
  modelId: string | null | undefined,
  tokenCounts: Partial<ModelTokenCounts> | null | undefined,
): number | undefined {
  if (!modelId || !tokenCounts) return undefined;
  const rate = prices.get(String(modelId).toLowerCase());
  if (!rate) return undefined;
  const input = Number(tokenCounts.input ?? 0);
  const output = Number(tokenCounts.output ?? 0);
  const cachedRate = rate.cachedInputCostPerMillionTokensUsd;
  const cached = cachedRate === undefined ? 0 : Math.min(input, Number(tokenCounts.cachedInput ?? 0));
  const cost =
    ((input - cached) / 1_000_000) * rate.inputCostPerMillionTokensUsd +
    (cached / 1_000_000) * (cachedRate ?? 0) +
    (output / 1_000_000) * rate.outputCostPerMillionTokensUsd;
  return Number(cost.toFixed(8));
}
