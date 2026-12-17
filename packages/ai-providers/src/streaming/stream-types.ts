import type { ToolCall } from "@syncfusion/ai-contract";

/**
 * The built-in provider kinds that stream.
 *
 * @see {@link ProviderTokenRecord}
 */
export type StreamKind = "openai" | "azure" | "foundry-local" | "anthropic" | "gemini" | "bedrock" | "ollama";

/**
 * Where each text and reasoning piece goes as it arrives.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface StreamSink {
  onText(delta: string): void;
  onReasoning?(delta: string): void;
  onToolInputStart?(id: string, toolName: string): void;
  onToolInputDelta?(id: string, delta: string): void;
  onToolInputEnd?(id: string): void;
}

/**
 * How a reader reports a failure. The connector supplies the errors so they carry the same codes as
 * the non-streaming path.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface StreamFailures {
  /**
   * An error the provider sent inside the stream. `status` is the HTTP status it maps to.
   */
  providerError(status: number, detail: string): Error;
  /**
   * A stream that cannot be read: a broken event, a bad checksum, or arguments that are cut off.
   */
  malformed(detail: string): Error;
}

/**
 * What a streamed answer adds up to.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface StreamedTurn {
  text: string;
  reasoning: string;
  toolCalls: Array<{ id: string; name: string; input: ToolCall["input"] }>;
  tokenCounts?: { input: number; output: number; cachedInput?: number; cacheWriteInput?: number; reasoningOutput?: number };
  /**
   * The provider's own finish reason, not normalized.
   */
  finishReason?: string;
  refusal?: string;
  model?: string;
  systemFingerprint?: string;
}

export interface PartialCall {
  id?: string;
  name?: string;
  args: string;
  input?: ToolCall["input"];
  isStarted?: boolean;
}

export interface OpenAiChunk {
  model?: string;
  system_fingerprint?: string;
  error?: { message?: string; type?: string; code?: string | number };
  choices?: Array<{
    delta?: {
      content?: string | null;
      refusal?: string | null;
      reasoning_content?: string | null;
      reasoning?: string | null;
      tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>;
    };
    finish_reason?: string | null;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } } | null;
}

export interface AnthropicUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

export interface AnthropicEvent {
  type?: string;
  index?: number;
  message?: { model?: string; usage?: AnthropicUsage };
  content_block?: { type?: string; id?: string; name?: string };
  delta?: { type?: string; text?: string; thinking?: string; partial_json?: string; stop_reason?: string | null };
  usage?: AnthropicUsage;
  error?: { type?: string; message?: string };
}

export interface GeminiChunk {
  modelVersion?: string;
  error?: { code?: number; status?: string; message?: string };
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean; functionCall?: { id?: string; name?: string; args?: ToolCall["input"] } }> };
    finishReason?: string;
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number; thoughtsTokenCount?: number };
}

export interface BedrockEvent {
  contentBlockIndex?: number;
  start?: { toolUse?: { toolUseId?: string; name?: string } };
  delta?: { text?: string; toolUse?: { input?: string }; reasoningContent?: { text?: string } };
  stopReason?: string;
  usage?: { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheWriteInputTokens?: number };
  message?: string;
}

export interface OllamaLine {
  model?: string;
  error?: string;
  message?: { content?: string; thinking?: string; tool_calls?: Array<{ function?: { name?: string; arguments?: ToolCall["input"] } }> };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  prompt_eval_cached_count?: number;
  eval_count?: number;
}
