import type { FinishReason } from "../model/finish-reason.js";

/**
 * What a trace span measured, such as a model call, a tool call or an approval.
 *
 * @see {@link RunSpan}
 */
export type RunSpanKind =
  | "model"
  | "tool"
  | "approval"
  | "cache-hit"
  | "cache-miss"
  | "sandbox"
  | "skill"
  | "guardrail"
  | "context"
  | "router"
  | "subagent"
  | "verification";

/**
 * How a span ended: ok, error or cancelled.
 *
 * @see {@link RunSpan}
 */
export type RunSpanState = "ok" | "error" | "cancelled";

/**
 * One timed step of a run, such as a model call or tool call, with its state, duration and token
 * counts.
 *
 * @see {@link RunSpanKind}
 * @see {@link RunSpanState}
 * @see {@link RunRecord}
 */
export interface RunSpan {
  /**
   * What the span measured.
   */
  kind: RunSpanKind;
  /**
   * The order of the span in the run (an ordinal, not a time). Use `startMs` for the time.
   */
  startOffset: number;
  /**
   * Milliseconds from the start of the run to when the span began. Written only when the runner
   * is given a clock.
   */
  startMs?: number;
  /**
   * How the span ended.
   */
  state: RunSpanState;
  /**
   * The tool name. Set on tool spans.
   */
  toolName?: string;
  /**
   * The provider name. Set on model spans.
   */
  provider?: string;
  /**
   * The model id. Set on model spans.
   */
  modelId?: string;
  /**
   * The id of the sandbox or skill session.
   */
  sessionId?: string;
  /**
   * How long the span took, in milliseconds.
   */
  durationMs?: number;
  /**
   * The exit code of a sandboxed process.
   */
  exitCode?: number;
  /**
   * Tokens included in the context. Set on context spans.
   */
  includedTokens?: number;
  /**
   * Tokens cut from the context. Set on context spans.
   */
  trimmedTokens?: number;
  /**
   * The number of items masked. Set on context spans.
   */
  maskedCount?: number;
  /**
   * Extra string attributes of the span.
   */
  attributes?: Record<string, string>;
  /**
   * The id of the run this span came from, for a span copied from another run.
   */
  sourceRunId?: string;
  /**
   * The tokens a model span used.
   */
  tokenCounts?: {
    /**
     * All input tokens, cached tokens included.
     */
    input?: number;
    /**
     * All output tokens, reasoning tokens included.
     */
    output?: number;
    /**
     * Part of `input` read from the provider's cache.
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
  };
  /**
   * Model spans only: why the model call stopped.
   */
  finishReason?: FinishReason;
  /**
   * Model spans only: the provider's native finish reason.
   */
  rawFinishReason?: string;
}
