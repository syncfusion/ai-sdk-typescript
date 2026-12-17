import type { FinishReason } from "@syncfusion/ai-contract";

/**
 * Makes the responses and errors of different providers look the same.
 *
 * @example
 * ```js
 * import { ProviderWireNormalizer } from "@syncfusion/ai-providers";
 *
 * ProviderWireNormalizer.normalizeFinishReason("end_turn"); // { normalizedFinishReason: "stop",
 *   warning: null }
 * ```
 * @see {@link OpenAIProvider}
 */
export class ProviderWireNormalizer {
  /**
   * Converts a provider's finish reason to one of `stop`, `length`, `tool_calls`, `content_filter`,
   * `error` or `other`.
   *
   * @param {string} nativeFinishReason The reason as the provider reported it.
   * @returns {{normalizedFinishReason: string, warning: string | null}} The normalized reason. An
   * unknown
   *   reason becomes `other`, with a warning that names it.
   * @see {@link ProviderWireNormalizer}
   */
  static normalizeFinishReason(nativeFinishReason: string | null | undefined): { normalizedFinishReason: FinishReason; warning: string | null } {
    const raw = String(nativeFinishReason ?? "").trim();
    const lower = raw.toLowerCase();
    if (isStopReason(lower)) return { normalizedFinishReason: "stop", warning: null };
    if (isLengthReason(lower)) return { normalizedFinishReason: "length", warning: null };
    if (isToolCallsReason(lower)) return { normalizedFinishReason: "tool_calls", warning: null };
    if (isContentFilterReason(lower)) return { normalizedFinishReason: "content_filter", warning: null };
    if (isErrorReason(lower)) return { normalizedFinishReason: "error", warning: null };
    if (lower === "other" || lower === "pause_turn") {
      return { normalizedFinishReason: "other", warning: null };
    }
    return { normalizedFinishReason: "other", warning: `unmapped_finish_reason:${raw}` };
  }
}

function isStopReason(lower: string): boolean {
  return !lower || lower === "stop" || lower === "end_turn" || lower === "stop_sequence" || lower === "max_stop_sequence";
}

function isLengthReason(lower: string): boolean {
  return lower === "length" || lower === "max_tokens" || lower === "max_output_tokens";
}

function isToolCallsReason(lower: string): boolean {
  return lower === "tool_calls" || lower === "tool_use" || lower === "function_call";
}

function isContentFilterReason(lower: string): boolean {
  return (
    lower === "content_filter" || lower === "refusal" || lower === "safety" || lower === "recitation" || lower === "blocklist" ||
    lower === "prohibited_content" || lower === "spii" || lower === "guardrail_intervened" || lower === "content_filtered"
  );
}

function isErrorReason(lower: string): boolean {
  return lower === "malformed_function_call" || lower === "error";
}
