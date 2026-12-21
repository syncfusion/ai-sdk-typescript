import type { ModelRequest, ModelStreamHandler } from "@syncfusion/ai-contract";
import { AIError } from "@syncfusion/ai-contract";
import { createHttpError } from "../errors/http-errors.js";
import { withReasoning } from "../requests/reasoning.js";
import { withStreaming, withProviderOptions } from "../requests/request-options.js";
import { withNestedValue, withSampling, effectiveTemperature } from "../requests/sampling.js";
import { withToolChoice } from "../requests/tool-choice.js";
import { toWireTools, toWireMessages, secretsOf } from "../requests/wire-messages.js";
import { withResponse, parseChatCompletionsResponse } from "../responses/chat-completions.js";
import { readStreamingAnswer } from "../responses/model-turn.js";
import type { ChatCompletionsResponse } from "../responses/response-types.js";
import type { ProviderClientContext } from "./types.js";

export function createOllamaClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  if (!endpoint) {
    return async () => {
      throw new AIError(`Provider '${name}' (ollama) requires a local endpoint URL.`, { code: "provider.credentials_missing" });
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    const url = endpoint.endsWith("/api/chat") ? endpoint : `${endpoint}/api/chat`;
    const tools = toWireTools(req.tools);
    const base = {
      model: modelId,
      stream: Boolean(handlers),
      messages: toWireMessages(req.messages, req.instructions),
      ...(tools ? { tools } : {}),
      ...(req.outputSchema ? { format: req.outputSchema } : req.isJsonOutput ? { format: "json" } : {}),
    };
    const body = withToolChoice(
      "ollama",
      withReasoning(
        "ollama",
        withNestedValue(
          withNestedValue(withSampling("ollama", withProviderOptions("ollama", base, req), req), ["options", "temperature"], effectiveTemperature(kind, modelId, entry, req)),
          ["options", "num_predict"],
          req.maxOutputTokens ?? entry.maxTokens,
        ),
        req,
        modelId,
        entry,
      ),
      req,
    );
    const res = await fetchFn(url, {
      method: "POST",
      headers: { ...(req.headers ?? {}), "Content-Type": "application/json", ...(entry.headers ?? {}) },
      body: JSON.stringify(body),
      signal: req.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw createHttpError(`Ollama provider '${name}'`, res.status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    if (handlers) return withResponse("ollama", await readStreamingAnswer("ollama", `Ollama provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), (data: ChatCompletionsResponse) => parseChatCompletionsResponse(data, "ollama")), res);
    return withResponse("ollama", parseChatCompletionsResponse(await res.json(), "ollama"), res);
  });
}
