import { AIError } from "@syncfusion/ai-contract";

/**
 * The price of one model: what a million input tokens and a million output tokens cost, in US
 * dollars.
 *
 * @example
 * ```js
 * const rate = new ModelPricingTable("<model-id>", 2.5, 10);
 * ```
 * @see {@link SfOtelExporter}
 */
export class ModelPricingTable {
  /**
   * Price of a million input tokens, in US dollars.
   *
   * @see {@link ModelPricingTable}
   */
  inputCostPerMillionTokensUsd: number;
  /**
   * The model the prices apply to.
   *
   * @see {@link ModelPricingTable}
   */
  modelId: string;
  /**
   * Price of a million output tokens, in US dollars.
   *
   * @see {@link ModelPricingTable}
   */
  outputCostPerMillionTokensUsd: number;
  /**
   * Price of a million cached input tokens, when it differs from the input price.
   *
   * @see {@link ModelPricingTable}
   */
  cachedInputCostPerMillionTokensUsd?: number;
  /**
   * @param {string} modelId The model.
   * @param {number} inputCostPerMillionTokensUsd The price of a million input tokens.
   * @param {number} outputCostPerMillionTokensUsd The price of a million output tokens.
   * @param {number} [cachedInputCostPerMillionTokensUsd] The price of a million cached input
   * tokens. Default: the input price.
   * @see {@link ModelPricingTable}
   */
  constructor(modelId: string, inputCostPerMillionTokensUsd: number | string, outputCostPerMillionTokensUsd: number | string, cachedInputCostPerMillionTokensUsd?: number | string) {
    this.modelId = String(modelId);
    this.inputCostPerMillionTokensUsd = validPrice(modelId, "input", Number(inputCostPerMillionTokensUsd));
    this.outputCostPerMillionTokensUsd = validPrice(modelId, "output", Number(outputCostPerMillionTokensUsd));
    if (cachedInputCostPerMillionTokensUsd !== undefined) this.cachedInputCostPerMillionTokensUsd = validPrice(modelId, "cached input", Number(cachedInputCostPerMillionTokensUsd));
  }
}

function validPrice(modelId: string, direction: "input" | "output" | "cached input", price: number): number {
  if (!Number.isFinite(price) || price < 0) {
    throw new AIError(`Price of the ${direction} tokens of model '${modelId}' must be a finite number of zero or more, got ${price}.`, { code: "pricing.invalid" });
  }
  return price;
}
