import type { ModelRequest, ModelStreamHandler } from "@syncfusion/ai-contract";
import { AIError } from "@syncfusion/ai-contract";
import { isContentFilterHttpError, createHttpError } from "../errors/http-errors.js";
import { withReasoning } from "../requests/reasoning.js";
import { withStreaming, withResponseFormat, withProviderOptions, supportsStrictOutput } from "../requests/request-options.js";
import { effectiveTemperature, withSampling } from "../requests/sampling.js";
import { withToolChoice } from "../requests/tool-choice.js";
import { toWireTools, toWireMessages, secretsOf } from "../requests/wire-messages.js";
import { withResponse, parseChatCompletionsResponse } from "../responses/chat-completions.js";
import { readStreamingAnswer } from "../responses/model-turn.js";
import type { ChatCompletionsResponse } from "../responses/response-types.js";
import type { ProviderClientContext, ProviderDescriptor } from "./types.js";

function openAiBody(req: ModelRequest, handlers: ModelStreamHandler | undefined, kind: string, modelId: string, entry: ProviderDescriptor) {
  const tools = toWireTools(req.tools);
  const temperature = effectiveTemperature(kind, modelId, entry, req);
  const seed = req.seed ?? entry.seed;
  const base = {
    model: modelId,
    ...(handlers ? { stream: true, stream_options: { include_usage: true } } : {}),
    messages: toWireMessages(req.messages, req.instructions),
    ...(tools ? { tools } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
    ...(req.maxOutputTokens !== undefined ? { max_completion_tokens: req.maxOutputTokens } : {}),
    ...(seed !== undefined ? { seed } : {}),
  };
  return withToolChoice("openai", withResponseFormat(withReasoning("openai", withSampling("openai", withProviderOptions("openai", base, req), req), req, modelId, entry), req, Boolean(req.isStrictOutput) && supportsStrictOutput("openai", entry.capabilities)), req);
}

export function createOpenAiClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  if (!endpoint && !apiKey) {
    return async () => {
      throw new AIError(
        `Provider '${name}' (${kind}) has no configured apiKey, endpoint, or client callback. Configure credentials or pass an explicit client.`,
        { code: "provider.credentials_missing" },
      );
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    if (!endpoint && !apiKey) {
      throw new AIError(`Provider '${name}' (${kind}) requires an apiKey or endpoint.`, { code: "provider.credentials_missing" });
    }
    const baseUrl = endpoint ?? "https://api.openai.com/v1";
    const url = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
    const headers = {
      ...(req.headers ?? {}),
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(entry.headers ?? {}),
    };
    const body = openAiBody(req, handlers, kind, modelId, entry);
    const res = await fetchFn(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: req.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      if (isContentFilterHttpError(res.status, errText)) {
        return { text: "", fail: "policy_blocked" as const, finishReason: "content_filter" as const };
      }
      throw createHttpError(`OpenAI provider '${name}'`, res.status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    if (handlers) return withResponse("openai", await readStreamingAnswer("openai", `OpenAI provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), (data: ChatCompletionsResponse) => parseChatCompletionsResponse(data, "openai")), res);
    return withResponse("openai", parseChatCompletionsResponse(await res.json(), "openai"), res);
  });
}
