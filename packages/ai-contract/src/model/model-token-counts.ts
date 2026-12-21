/**
 * The token usage of one model turn.
 *
 * @see {@link ModelTurn}
 */
export interface ModelTokenCounts {
  /**
   * All input tokens, cached tokens included.
   */
  input: number;
  /**
   * All output tokens, reasoning tokens included.
   */
  output: number;
  /**
   * Part of `input` read from the provider's cache. Left out when the provider does not report it.
   */
  cachedInput?: number;
  /**
   * Part of `input` written to the provider's cache.
   */
  cacheWriteInput?: number;
  /**
   * Part of `output` spent on reasoning.
   */
  reasoningOutput?: number;
}
