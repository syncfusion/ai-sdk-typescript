import type { ModelRequest, ModelStreamHandler } from "@syncfusion/ai-contract";
import { AIError } from "@syncfusion/ai-contract";
import { isContentFilterHttpError, createHttpError } from "../errors/http-errors.js";
import { withReasoning } from "../requests/reasoning.js";
import { withStreaming, jsonInstruction, withResponseFormat, withProviderOptions, supportsStrictOutput } from "../requests/request-options.js";
import { effectiveTemperature, withSampling } from "../requests/sampling.js";
import { withToolChoice } from "../requests/tool-choice.js";
import { toWireTools, toWireMessages, secretsOf } from "../requests/wire-messages.js";
import { withResponse, parseChatCompletionsResponse } from "../responses/chat-completions.js";
import { readStreamingAnswer } from "../responses/model-turn.js";
import type { ChatCompletionsResponse } from "../responses/response-types.js";
import type { ProviderClientContext, ProviderDescriptor } from "./types.js";

function foundryLocalUrl(endpoint: string): string {
  let url;
  if (endpoint.endsWith("/chat/completions")) {
    url = endpoint;
  } else if (endpoint.endsWith("/v1")) {
    url = `${endpoint}/chat/completions`;
  } else {
    url = `${endpoint}/v1/chat/completions`;
  }
  return url;
}

function foundryLocalBody(req: ModelRequest, handlers: ModelStreamHandler | undefined, kind: string, modelId: string, entry: ProviderDescriptor) {
  const tools = toWireTools(req.tools);
  const temperature = effectiveTemperature(kind, modelId, entry, req);
  const seed = req.seed ?? entry.seed;
  const base = {
    model: modelId,
    ...(handlers ? { stream: true, stream_options: { include_usage: true } } : {}),
    // Foundry Local ignores response_format json_schema, so the schema also goes in the system
    // message (as for Anthropic and Bedrock).
    messages: toWireMessages(
      req.messages,
      [req.instructions, jsonInstruction(req)].filter(Boolean).join("\n\n") || undefined,
    ),
    ...(tools ? { tools } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
    ...(req.maxOutputTokens !== undefined ? { max_completion_tokens: req.maxOutputTokens } : {}),
    ...(seed !== undefined ? { seed } : {}),
  };
  return withToolChoice("foundry-local", withResponseFormat(withReasoning("foundry-local", withSampling("foundry-local", withProviderOptions("foundry-local", base, req), req), req, modelId, entry), req, Boolean(req.isStrictOutput) && supportsStrictOutput("foundry-local", entry.capabilities)), req);
}

export function createFoundryLocalClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  if (!endpoint) {
    return async () => {
      throw new AIError(
        `Provider '${name}' (foundry-local) requires a local endpoint URL or an explicit client callback.`,
        { code: "provider.credentials_missing" },
      );
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    const url = foundryLocalUrl(endpoint);
    const headers = {
      ...(req.headers ?? {}),
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(entry.headers ?? {}),
    };
    const body = foundryLocalBody(req, handlers, kind, modelId, entry);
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
      throw createHttpError(`Foundry Local provider '${name}'`, res.status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    if (handlers) return withResponse("foundry-local", await readStreamingAnswer("foundry-local", `Foundry Local provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), (data: ChatCompletionsResponse) => parseChatCompletionsResponse(data, "foundry-local")), res);
    return withResponse("foundry-local", parseChatCompletionsResponse(await res.json(), "foundry-local"), res);
  });
}
