import type { JsonValue, ProviderMetadata, ModelResponseMetadata, ModelTokenCounts, FinishReason } from "@syncfusion/ai-contract";
import { filterResponseHeaders } from "@syncfusion/ai-contract";
import { ProviderWireNormalizer } from "./provider-wire-normalizer.js";
import type { WireToolCall } from "../requests/wire-messages.js";
import type { ChatCompletionsResponse } from "./response-types.js";

/**
 * What a provider's response gives back that the typed result has no field for: raw
 * usage, native finish reason, identifiers.
 *
 * @internal
 */
export function providerMetadataFor(kind: string, fields: Record<string, JsonValue | undefined>): { providerMetadata: Record<string, Record<string, JsonValue>> } | Record<string, never> {
  const entries = Object.entries(fields).filter((entry): entry is [string, JsonValue] => entry[1] !== undefined && entry[1] !== null);
  return entries.length > 0 ? { providerMetadata: { [kind]: Object.fromEntries(entries) } } : {};
}

/**
 * Adds the provider's response id, model and headers (credential headers removed) to a turn as
 * `response`.
 *
 * @internal
 */
export function withResponse<T extends { text: string; resolvedModel?: string; providerMetadata?: ProviderMetadata }>(kind: string, turn: T, res: Response): T & { response: ModelResponseMetadata } {
  const id = turn.providerMetadata?.[kind]?.["id"];
  const pairs: [string, string][] = [];
  res.headers.forEach((value, name) => pairs.push([name, value]));
  const headers = filterResponseHeaders(pairs);
  return {
    ...turn,
    response: {
      ...(typeof id === "string" ? { id } : {}),
      ...(turn.resolvedModel ? { modelId: turn.resolvedModel } : {}),
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
    },
  };
}

/**
 * Builds token counts: `input` and `output` are totals, the breakdown fields are left out when the
 * provider did not report them.
 *
 * @see {@link ProviderTokenRecord}
 */
export function countsOf(input: number, output: number, cachedInput?: number, cacheWriteInput?: number, reasoningOutput?: number): ModelTokenCounts {
  return {
    input,
    output,
    ...(typeof cachedInput === "number" ? { cachedInput } : {}),
    ...(typeof cacheWriteInput === "number" ? { cacheWriteInput } : {}),
    ...(typeof reasoningOutput === "number" ? { reasoningOutput } : {}),
  };
}

/**
 * The finish-reason fields of a turn: the normalized value and the native one.
 * Nothing when the provider sent none.
 *
 * @see {@link ProviderTokenRecord}
 */
export function finishFieldsOf(raw: string | null | undefined, hasToolCalls = false): { finishReason?: FinishReason; rawFinishReason?: string } {
  if (typeof raw !== "string" || raw.trim() === "") return {};
  const { normalizedFinishReason } = ProviderWireNormalizer.normalizeFinishReason(raw);
  // Gemini answers STOP when it calls a function.
  const finishReason = hasToolCalls && normalizedFinishReason === "stop" && raw.trim().toUpperCase() === "STOP" ? "tool_calls" : normalizedFinishReason;
  return { finishReason, rawFinishReason: raw.trim().slice(0, 64) };
}

/**
 * A tool call's input as the provider sent it: a JSON string is parsed, and a string that is not
 * JSON becomes an empty object.
 *
 * @internal
 */
export function parseToolInput<T>(raw: T): T | JsonValue {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function chatCompletionToolCalls(rawCalls: WireToolCall[]) {
  return Array.isArray(rawCalls) && rawCalls.length > 0
    ? rawCalls.map((tc, i) => {
        const fn = tc.function ?? tc;
        return {
          id: tc.id ?? `call-${i + 1}`,
          name: fn.name ?? tc.name,
          input: parseToolInput(fn.arguments ?? tc.input ?? {}),
        };
      })
    : undefined;
}

// Ollama models put their reasoning in a leading <think> block of the text.
function chatCompletionText(rawText: string, kind: string): { text: string; reasoning: string | undefined } {
  const think = kind === "ollama" ? /^\s*<think>([\s\S]*?)<\/think>\s*/.exec(rawText) : null;
  const text = think ? rawText.slice(think[0].length) : rawText;
  return { text: text ?? "", reasoning: think && think[1].trim() ? think[1].trim() : undefined };
}

function stringOrUndefined<T>(value: T): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function chatCompletionTokenCounts(data: ChatCompletionsResponse | null | undefined) {
  const usage = data?.usage;
  const promptTokens = usage?.prompt_tokens ?? data?.prompt_eval_count;
  const completionTokens = usage?.completion_tokens ?? data?.eval_count;
  return promptTokens !== undefined || completionTokens !== undefined
    ? countsOf(promptTokens ?? 0, completionTokens ?? 0, usage?.prompt_tokens_details?.cached_tokens ?? data?.prompt_eval_cached_count, undefined, usage?.completion_tokens_details?.reasoning_tokens)
    : undefined;
}

function ollamaUsageMetadata(data: ChatCompletionsResponse | null | undefined) {
  return data?.prompt_eval_count !== undefined || data?.eval_count !== undefined ? { prompt_eval_count: data?.prompt_eval_count ?? 0, eval_count: data?.eval_count ?? 0 } : undefined;
}

export function parseChatCompletionsResponse(data: ChatCompletionsResponse | null | undefined, kind = "openai") {
  const choice = data?.choices?.[0] ?? {};
  const msg = choice.message ?? {};
  const rawFinishReason = choice.finish_reason ?? data?.done_reason ?? null;
  const { normalizedFinishReason } = ProviderWireNormalizer.normalizeFinishReason(rawFinishReason);
  const finishFields = finishFieldsOf(rawFinishReason);
  const refusal = typeof msg.refusal === "string" && msg.refusal.length > 0 ? msg.refusal : null;
  const isFiltered = normalizedFinishReason === "content_filter" || refusal !== null;

  const toolCalls = chatCompletionToolCalls(msg.tool_calls ?? data?.message?.tool_calls ?? []);

  const { text, reasoning } = chatCompletionText(msg.content ?? data?.message?.content ?? data?.response ?? refusal ?? "", kind);
  const tokenCounts = chatCompletionTokenCounts(data);
  const systemFingerprint = stringOrUndefined(data?.system_fingerprint);
  const resolvedModel = stringOrUndefined(data?.model);

  return {
    text,
    ...optionalAnswerFields(reasoning, toolCalls, tokenCounts, isFiltered, systemFingerprint, resolvedModel),
    ...finishFields,
    ...chatCompletionMetadata(kind, data, rawFinishReason, systemFingerprint),
  };
}

function optionalAnswerFields(
  reasoning: string | undefined,
  toolCalls: ReturnType<typeof chatCompletionToolCalls>,
  tokenCounts: ReturnType<typeof chatCompletionTokenCounts>,
  isFiltered: boolean,
  systemFingerprint: string | undefined,
  resolvedModel: string | undefined,
) {
  return {
    ...(reasoning ? { reasoning } : {}),
    ...(toolCalls ? { toolCalls } : {}),
    ...(tokenCounts ? { tokenCounts } : {}),
    ...(isFiltered ? { fail: "policy_blocked" as const } : {}),
    ...(systemFingerprint ? { systemFingerprint } : {}),
    ...(resolvedModel ? { resolvedModel } : {}),
  };
}

function chatCompletionMetadata(kind: string, data: ChatCompletionsResponse | null | undefined, rawFinishReason: string | null, systemFingerprint: string | undefined) {
  return providerMetadataFor(kind, {
    usage: kind === "ollama" ? ollamaUsageMetadata(data) : (data?.usage as JsonValue | undefined),
    finishReason: rawFinishReason ?? undefined,
    id: stringOrUndefined(data?.id),
    system_fingerprint: systemFingerprint,
  });
}

/**
 * Claude and the other Bedrock models have no JSON mode: they may wrap the JSON in a ```json fence,
 * so the fence is removed from the text.
 *
 * @internal
 */
export function unfenceJson<T extends { text: string }>(turn: T): T {
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/.exec(turn.text);
  return fenced ? { ...turn, text: fenced[1] } : turn;
}
