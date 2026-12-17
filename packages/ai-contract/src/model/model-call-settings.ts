import type { ToolChoice } from "../tools/tool-choice.js";
import type { ProviderOptions } from "./provider-options.js";

/**
 * How hard a model reasons, from `minimal` to `max`. A provider maps it to its own scale.
 *
 * @see {@link ReasoningSettings}
 */
export type ReasoningEffort = "minimal" | "low" | "medium" | "high" | "max";

/**
 * Whether a model returns a summary of its reasoning: `none`, `auto` or `detailed`.
 *
 * @see {@link ReasoningSettings}
 */
export type ReasoningSummary = "none" | "auto" | "detailed";

/**
 * How much a model reasons and whether it returns a summary.
 *
 * @see {@link ReasoningEffort}
 * @see {@link ReasoningSummary}
 * @see {@link ModelCallSettings}
 */
export interface ReasoningSettings {
  /**
   * How hard the model reasons. Defaults to the provider's own default when absent.
   */
  readonly effort?: ReasoningEffort;
  /**
   * Whether to return a reasoning summary. Defaults to the provider's own default when absent.
   */
  readonly summary?: ReasoningSummary;
}

/**
 * Per-call model settings shared by the runner, a run and a model request.
 *
 * @see {@link tool}
 * @see {@link ToolChoice}
 * @see {@link ModelRequest}
 */
export interface ModelCallSettings {
  /**
   * The sampling temperature. Defaults to the provider's own default when absent.
   */
  temperature?: number;
  /**
   * The most tokens the model may write. Sent to providers that take a cap; the proxy sets it.
   * Defaults to the provider's own limit when absent.
   */
  maxOutputTokens?: number;
  /**
   * Nucleus sampling: only tokens within this cumulative probability are considered (0 to 1).
   * Defaults to the provider's own when absent.
   */
  topP?: number;
  /**
   * Only the `topK` most likely tokens are considered. Defaults to the provider's own when absent.
   */
  topK?: number;
  /**
   * A seed for providers that support repeatable sampling. Defaults to none when absent.
   */
  seed?: number;
  /**
   * Sequences that end the answer when the model writes one. Defaults to none when absent.
   */
  stopSequences?: string[];
  /**
   * Penalty for tokens already used (-2 to 2). Defaults to the provider's own when absent.
   */
  presencePenalty?: number;
  /**
   * Penalty for tokens by how often they were used (-2 to 2). Defaults to the provider's own when
   * absent.
   */
  frequencyPenalty?: number;
  /**
   * Extra HTTP headers for the model call. The provider's own auth headers win. Their values are
   * never recorded. Defaults to none when absent.
   */
  headers?: Record<string, string>;
  /**
   * The most times a failed model call is retried. `0` makes one attempt. Defaults to the provider
   * registration's retry options.
   */
  maxRetries?: number;
  /**
   * Which tool the model must call. Defaults to `auto` when absent.
   */
  toolChoice?: ToolChoice;
  /**
   * How much the model reasons. Defaults to the provider's own behaviour when absent.
   */
  reasoning?: ReasoningSettings;
  /**
   * Settings only one provider understands. Defaults to none when absent.
   */
  providerOptions?: ProviderOptions;
}
