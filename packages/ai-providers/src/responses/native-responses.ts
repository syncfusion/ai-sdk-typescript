import type { JsonValue } from "@syncfusion/ai-contract";
import { countsOf, finishFieldsOf, providerMetadataFor, parseToolInput } from "./chat-completions.js";
import type { AnthropicResponse, GeminiResponse, BedrockResponse } from "./response-types.js";

export function parseAnthropicResponse(data: AnthropicResponse | null | undefined) {
  const blocks = Array.isArray(data?.content) ? data.content : [];
  let text = "";
  const calls = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b?.type === "text" && typeof b.text === "string") {
      text += b.text;
    } else if (b?.type === "tool_use") {
      calls.push({
        id: b.id ?? `toolu_${i + 1}`,
        name: b.name ?? "tool",
        input: parseToolInput(b.input ?? {}),
      });
    }
  }
  const usage = data?.usage;
  const tokenCounts = anthropicTokenCounts(usage);

  return {
    text,
    ...(calls.length > 0 ? { toolCalls: calls } : {}),
    ...(tokenCounts ? { tokenCounts } : {}),
    ...finishFieldsOf(data?.stop_reason),
    ...providerMetadataFor("anthropic", {
      usage: usage as JsonValue | undefined,
      finishReason: typeof data?.stop_reason === "string" ? data.stop_reason : undefined,
      id: typeof data?.id === "string" ? data.id : undefined,
    }),
  };
}

function anthropicTokenCounts(usage: AnthropicResponse["usage"]) {
  return usage?.input_tokens !== undefined || usage?.output_tokens !== undefined
    ? countsOf(
        (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
        usage.output_tokens ?? 0,
        usage.cache_read_input_tokens,
        usage.cache_creation_input_tokens,
      )
    : undefined;
}

export function parseGeminiResponse(data: GeminiResponse | null | undefined) {
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  let text = "";
  const calls = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (typeof p?.text === "string") {
      text += p.text;
    }
    if (p?.functionCall) {
      const fc = p.functionCall;
      calls.push({
        id: fc.id ?? `gemini-call-${i + 1}`,
        name: fc.name ?? "tool",
        input: parseToolInput(fc.args ?? {}),
      });
    }
  }
  const usage = data?.usageMetadata;
  const tokenCounts = geminiTokenCounts(usage);

  const finishReason = data?.candidates?.[0]?.finishReason;
  return {
    text,
    ...(calls.length > 0 ? { toolCalls: calls } : {}),
    ...(tokenCounts ? { tokenCounts } : {}),
    ...finishFieldsOf(finishReason, calls.length > 0),
    ...providerMetadataFor("gemini", {
      usage: usage as JsonValue | undefined,
      finishReason: typeof finishReason === "string" ? finishReason : undefined,
      id: typeof data?.responseId === "string" ? data.responseId : undefined,
    }),
  };
}

function geminiTokenCounts(usage: GeminiResponse["usageMetadata"]) {
  return usage?.promptTokenCount !== undefined || usage?.candidatesTokenCount !== undefined
    ? countsOf(usage.promptTokenCount ?? 0, (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0), usage.cachedContentTokenCount, undefined, usage.thoughtsTokenCount)
    : undefined;
}

export function parseBedrockResponse(data: BedrockResponse | null | undefined) {
  const blocks = data?.output?.message?.content ?? [];
  let text = "";
  const calls = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (typeof b?.text === "string") {
      text += b.text;
    }
    if (b?.toolUse) {
      const tu = b.toolUse;
      calls.push({
        id: tu.toolUseId ?? `tooluse-${i + 1}`,
        name: tu.name ?? "tool",
        input: parseToolInput(tu.input ?? {}),
      });
    }
  }
  const usage = data?.usage;
  const tokenCounts = bedrockTokenCounts(usage);

  return {
    text,
    ...(calls.length > 0 ? { toolCalls: calls } : {}),
    ...(tokenCounts ? { tokenCounts } : {}),
    ...finishFieldsOf(data?.stopReason),
    ...providerMetadataFor("bedrock", {
      usage: usage as JsonValue | undefined,
      finishReason: typeof data?.stopReason === "string" ? data.stopReason : undefined,
    }),
  };
}

function bedrockTokenCounts(usage: BedrockResponse["usage"]) {
  return usage?.inputTokens !== undefined || usage?.outputTokens !== undefined
    ? countsOf(
        (usage.inputTokens ?? 0) + (usage.cacheReadInputTokens ?? 0) + (usage.cacheWriteInputTokens ?? 0),
        usage.outputTokens ?? 0,
        usage.cacheReadInputTokens,
        usage.cacheWriteInputTokens,
      )
    : undefined;
}
