import type { RunFailureKind } from "../run-record/run-failure.js";
import type { ToolCall, ToolExecutedCall } from "../tools/tool-call.js";
import type { CitationSource } from "./citation-source.js";
import type { FinishReason } from "./finish-reason.js";
import type { ModelResponseMetadata, ProviderMetadata } from "./model-response-metadata.js";
import type { ModelTokenCounts } from "./model-token-counts.js";
import type { UIDefinition } from "./ui-definition.js";

/**
 * What a model returned for one request.
 *
 * @see {@link tool}
 * @see {@link ToolCall}
 * @see {@link ModelTurnOutput}
 */
export interface ModelTurn {
  /**
   * The answer text. An empty string when the model only called tools.
   */
  text: string;
  /**
   * The tool calls the model asked for. Absent when it asked for none.
   */
  toolCalls?: ToolCall[];
  /**
   * Tool calls the framework already ran; recorded, not run.
   */
  executedToolCalls?: ToolExecutedCall[];
  /**
   * The token usage. Absent when the provider did not report it.
   */
  tokenCounts?: ModelTokenCounts;
  /**
   * Set when the call failed, and says how. Absent on success.
   */
  fail?: RunFailureKind;
  /**
   * Why the turn ended. Absent when the provider did not report it.
   */
  finishReason?: FinishReason;
  /**
   * The provider's native finish reason, at most 64 characters.
   */
  rawFinishReason?: string;
  /**
   * The reasoning text, when the model returned it.
   */
  reasoning?: string;
  /**
   * The sources the answer cites. Absent when it cites none.
   */
  citations?: CitationSource[];
  /**
   * Interface definitions the model produced. Absent when it produced none.
   */
  uiDefinitions?: UIDefinition[];
  /**
   * An identifier of the backend configuration that served the call, when the provider reports one.
   */
  systemFingerprint?: string;
  /**
   * The model that actually answered, when it differs from the one asked for.
   */
  resolvedModel?: string;
  /**
   * Provider-only response data. It is not written to the run record.
   */
  providerMetadata?: ProviderMetadata;
  /**
   * The provider's response id, model, time and headers. It is not written to the run record.
   */
  response?: ModelResponseMetadata;
  /**
   * Codes for settings the provider could not honour, such as `tool_choice_unsupported`. The runner
   * writes them to the model span as `sf.ai.warning`.
   */
  warnings?: string[];
  /**
   * Set by the runner when the text was already sent as partial `text.delta` events.
   */
  isStreamed?: boolean;
  /**
   * Set by the runner when the reasoning was already sent as `reasoning.delta` events.
   */
  isReasoningStreamed?: boolean;
}

/**
 * Receives a streaming model turn as it arrives.
 *
 * @see {@link tool}
 * @see {@link AIProvider}
 */
export interface ModelStreamHandler {
  /**
   * Called for each piece of answer text as it streams.
   *
   * @param delta The new text.
   */
  onText(delta: string): void;
  /**
   * Called for each piece of reasoning as it streams.
   *
   * @param delta The new reasoning text.
   */
  onReasoning?(delta: string): void;
  /**
   * Called when the model starts streaming the arguments of a tool call.
   *
   * @param id The id of the tool call.
   * @param toolName The name of the tool.
   */
  onToolInputStart?(id: string, toolName: string): void;
  /**
   * Called for each piece of the arguments of a tool call.
   *
   * @param id The id of the tool call.
   * @param delta The new piece of the argument text.
   */
  onToolInputDelta?(id: string, delta: string): void;
  /**
   * Called when the arguments of a tool call are complete.
   *
   * @param id The id of the tool call.
   */
  onToolInputEnd?(id: string): void;
}

/**
 * What a model returned. Model output is not validated: `uiDefinitions` and `citations` are checked
 * for being
 * arrays only, and their items are used as the model gave them.
 *
 * @see {@link ModelTurn}
 * @see {@link AIProvider}
 */
export type ModelTurnOutput = Partial<Omit<ModelTurn, "uiDefinitions" | "citations">> & {
  uiDefinitions?: unknown[];
  citations?: unknown[];
};
