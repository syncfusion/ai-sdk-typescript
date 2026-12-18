import { Assembler } from "./assembler.js";
import type { EventStreamFrame } from "./event-stream-parser.js";
import type { SseEvent } from "./sse-parser.js";
import type { StreamFailures, OpenAiChunk, AnthropicUsage, AnthropicEvent, GeminiChunk, OllamaLine, BedrockEvent } from "./stream-types.js";

/**
 * The HTTP status a provider's in-stream error stands for, read from its type, code and message.
 *
 * @see {@link ProviderTokenRecord}
 */
export function statusOfStreamError(detail: { code?: string | number; type?: string; status?: string; message?: string }): number {
  if (typeof detail.code === "number" && detail.code >= 400 && detail.code <= 599) return detail.code;
  const text = `${detail.type ?? ""} ${typeof detail.code === "string" ? detail.code : ""} ${detail.status ?? ""} ${detail.message ?? ""}`.toLowerCase();
  if (/rate.?limit|throttl|too many|resource.?exhausted|quota/.test(text)) return 429;
  if (/overloaded/.test(text)) return 529;
  if (/authentication|unauthor|api.?key/.test(text)) return 401;
  if (/permission|access.?denied|forbidden/.test(text)) return 403;
  if (/not.?found|does not exist/.test(text)) return 404;
  if (/invalid.?request|validation|bad request/.test(text)) return 400;
  return 500;
}

export function parse<T>(text: string, fail: StreamFailures, what: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw fail.malformed(`${what} is not valid JSON`);
  }
}

export type EventReader = (asm: Assembler, event: SseEvent) => void;

export const readOpenAiEvent = (fail: StreamFailures): EventReader => (asm, event) => {
  if (event.data === "[DONE]" || event.data.trim() === "") return;
  const chunk = parse<OpenAiChunk>(event.data, fail, "a streamed chunk");
  if (chunk.error) throw fail.providerError(statusOfStreamError(chunk.error), JSON.stringify({ error: chunk.error }));
  if (chunk.model) asm.turn.model = chunk.model;
  if (chunk.system_fingerprint) asm.turn.systemFingerprint = chunk.system_fingerprint;
  const choice = chunk.choices?.[0];
  const delta = choice?.delta;
  asm.reasoning(delta?.reasoning_content ?? delta?.reasoning);
  asm.text(delta?.content);
  if (typeof delta?.refusal === "string" && delta.refusal.length > 0) asm.turn.refusal = (asm.turn.refusal ?? "") + delta.refusal;
  for (const call of delta?.tool_calls ?? []) {
    asm.fragment(call.index ?? 0, { id: call.id, name: call.function?.name, args: call.function?.arguments });
  }
  if (choice?.finish_reason) asm.turn.finishReason = choice.finish_reason;
  if (chunk.usage) {
    asm.usage(chunk.usage.prompt_tokens, chunk.usage.completion_tokens, {
      cached: chunk.usage.prompt_tokens_details?.cached_tokens,
      reasoning: chunk.usage.completion_tokens_details?.reasoning_tokens,
    });
  }
};

/**
 * Anthropic reports `input_tokens` without cached tokens, so the total adds them.
 *
 * @internal
 */
export function anthropicUsage(asm: Assembler, usage: AnthropicUsage | undefined) {
  if (!usage) return;
  const hasInput = usage.input_tokens !== undefined || usage.cache_read_input_tokens !== undefined || usage.cache_creation_input_tokens !== undefined;
  asm.usage(
    hasInput ? (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) : undefined,
    usage.output_tokens,
    { cached: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens },
  );
}

export const readAnthropicEvent = (fail: StreamFailures): EventReader => (asm, event) => {
  if (event.data.trim() === "") return;
  const e = parse<AnthropicEvent>(event.data, fail, "a streamed event");
  if (e.type === "error" || event.event === "error") {
    throw fail.providerError(statusOfStreamError({ type: e.error?.type, message: e.error?.message }), JSON.stringify({ error: e.error }));
  }
  if (e.type === "message_start") {
    if (e.message?.model) asm.turn.model = e.message.model;
    anthropicUsage(asm, e.message?.usage);
  } else if (e.type === "content_block_start" && e.content_block?.type === "tool_use") {
    asm.fragment(e.index ?? 0, { id: e.content_block.id, name: e.content_block.name });
  } else if (e.type === "content_block_delta") {
    anthropicContentDelta(asm, e);
  } else if (e.type === "message_delta") {
    if (e.delta?.stop_reason) asm.turn.finishReason = e.delta.stop_reason;
    anthropicUsage(asm, e.usage);
  }
};

function anthropicContentDelta(asm: Assembler, e: AnthropicEvent) {
  if (e.delta?.type === "text_delta") asm.text(e.delta.text);
  else if (e.delta?.type === "thinking_delta") asm.reasoning(e.delta.thinking);
  else if (e.delta?.type === "input_json_delta") asm.fragment(e.index ?? 0, { args: e.delta.partial_json });
}

export const readGeminiEvent = (fail: StreamFailures): EventReader => (asm, event) => {
  if (event.data.trim() === "") return;
  const chunk = parse<GeminiChunk>(event.data, fail, "a streamed chunk");
  if (chunk.error) throw fail.providerError(statusOfStreamError(chunk.error), JSON.stringify({ error: chunk.error }));
  if (chunk.modelVersion) asm.turn.model = chunk.modelVersion;
  const candidate = chunk.candidates?.[0];
  for (const part of candidate?.content?.parts ?? []) {
    if (part.functionCall) {
      asm.whole("gemini-call-", part.functionCall.id, part.functionCall.name, part.functionCall.args ?? {});
    } else if (part.thought === true) {
      asm.reasoning(part.text);
    } else {
      asm.text(part.text);
    }
  }
  if (candidate?.finishReason) asm.turn.finishReason = candidate.finishReason;
  if (chunk.usageMetadata) geminiUsage(asm, chunk.usageMetadata);
};

function geminiUsage(asm: Assembler, u: NonNullable<GeminiChunk["usageMetadata"]>) {
  asm.usage(u.promptTokenCount, u.candidatesTokenCount === undefined && u.thoughtsTokenCount === undefined ? undefined : (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), {
    cached: u.cachedContentTokenCount,
    reasoning: u.thoughtsTokenCount,
  });
}

export function readOllamaLine(asm: Assembler, fail: StreamFailures, line: string) {
  const l = parse<OllamaLine>(line, fail, "a streamed line");
  if (l.error) throw fail.providerError(statusOfStreamError({ message: l.error }), JSON.stringify({ error: l.error }));
  if (l.model) asm.turn.model = l.model;
  asm.reasoning(l.message?.thinking);
  asm.text(l.message?.content);
  for (const call of l.message?.tool_calls ?? []) {
    asm.whole("call-", undefined, call.function?.name, call.function?.arguments ?? {});
  }
  if (l.done) {
    if (l.done_reason) asm.turn.finishReason = l.done_reason;
    asm.usage(l.prompt_eval_count, l.eval_count, { cached: l.prompt_eval_cached_count });
  }
}

export function readBedrockFrame(asm: Assembler, fail: StreamFailures, frame: EventStreamFrame, decoder: TextDecoder) {
  const body = decoder.decode(frame.payload);
  const kind = frame.headers[":message-type"];
  if (kind === "exception" || kind === "error") throw bedrockStreamException(frame, body, fail);
  const name = frame.headers[":event-type"];
  const e = body.trim() === "" ? {} : parse<BedrockEvent>(body, fail, "a streamed event");
  if (name === "contentBlockStart" && e.start?.toolUse) {
    asm.fragment(e.contentBlockIndex ?? 0, { id: e.start.toolUse.toolUseId, name: e.start.toolUse.name });
  } else if (name === "contentBlockDelta") {
    asm.text(e.delta?.text);
    asm.reasoning(e.delta?.reasoningContent?.text);
    if (e.delta?.toolUse) asm.fragment(e.contentBlockIndex ?? 0, { args: e.delta.toolUse.input });
  } else if (name === "messageStop" && e.stopReason) {
    asm.turn.finishReason = e.stopReason;
  } else if (name === "metadata" && e.usage) {
    bedrockUsage(asm, e.usage);
  }
}

function bedrockStreamException(frame: EventStreamFrame, body: string, fail: StreamFailures): Error {
  const type = frame.headers[":exception-type"] ?? frame.headers[":error-code"] ?? "";
  const message = body.trim() === "" ? "" : (parse<BedrockEvent>(body, fail, "an exception frame").message ?? "");
  return fail.providerError(statusOfStreamError({ type, message }), JSON.stringify({ type, message }));
}

function bedrockUsage(asm: Assembler, u: NonNullable<BedrockEvent["usage"]>) {
  const hasInput = u.inputTokens !== undefined || u.cacheReadInputTokens !== undefined || u.cacheWriteInputTokens !== undefined;
  asm.usage(hasInput ? (u.inputTokens ?? 0) + (u.cacheReadInputTokens ?? 0) + (u.cacheWriteInputTokens ?? 0) : undefined, u.outputTokens, {
    cached: u.cacheReadInputTokens,
    cacheWrite: u.cacheWriteInputTokens,
  });
}
