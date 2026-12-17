/**
 * The closed set of normalized finish reasons.
 *
 * @see {@link FinishReason}
 */
export const FINISH_REASONS = Object.freeze(["stop", "length", "tool_calls", "content_filter", "error", "other"] as const);

/**
 * Why a model turn ended: one of {@link FINISH_REASONS}.
 *
 * @see {@link FINISH_REASONS}
 * @see {@link ModelTurn}
 * @see {@link FinishStepEvent}
 */
export type FinishReason = (typeof FINISH_REASONS)[number];
