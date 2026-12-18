import type { WireToolCall } from "../requests/wire-messages.js";

/**
 * An OpenAI chat-completions response; Ollama's native fields are included.
 *
 * @internal
 */
export interface ChatCompletionsResponse {
  choices?: Array<{
    message?: { content?: string | null; refusal?: unknown; tool_calls?: WireToolCall[] };
    finish_reason?: string | null;
  }>;
  message?: { content?: string | null; tool_calls?: WireToolCall[] };
  response?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } };
  id?: string;
  prompt_eval_count?: number;
  prompt_eval_cached_count?: number;
  eval_count?: number;
  done_reason?: string;
  system_fingerprint?: unknown;
  model?: unknown;
}

export interface AnthropicResponse {
  content?: Array<{ type?: string; text?: unknown; input?: unknown; id?: string; name?: string } | null>;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  id?: string;
  stop_reason?: string;
}

export interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: unknown; functionCall?: { args?: unknown; id?: string; name?: string } } | null>;
    };
    finishReason?: string;
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number; thoughtsTokenCount?: number };
  responseId?: string;
}

export interface BedrockResponse {
  output?: {
    message?: {
      content?: Array<{ text?: unknown; toolUse?: { input?: unknown; toolUseId?: string; name?: string } } | null>;
    };
  };
  usage?: { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheWriteInputTokens?: number };
  stopReason?: string;
}
