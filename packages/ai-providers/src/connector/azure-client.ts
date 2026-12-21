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

async function azureBearerToken(credential: ProviderClientContext["credential"]) {
  let bearerToken = null;
  if (typeof credential === "function") {
    bearerToken = await credential();
  } else if (credential && typeof credential.getToken === "function") {
    const tok = await credential.getToken("https://cognitiveservices.azure.com/.default");
    bearerToken = typeof tok === "string" ? tok : tok?.token;
  }
  return bearerToken;
}

function azureBody(req: ModelRequest, handlers: ModelStreamHandler | undefined, kind: string, modelId: string, entry: ProviderDescriptor) {
  const tools = toWireTools(req.tools);
  const temperature = effectiveTemperature(kind, modelId, entry, req);
  const seed = req.seed ?? entry.seed;
  const base = {
    ...(handlers ? { stream: true, stream_options: { include_usage: true } } : {}),
    messages: toWireMessages(req.messages, req.instructions),
    ...(tools ? { tools } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
    ...(req.maxOutputTokens !== undefined ? { max_completion_tokens: req.maxOutputTokens } : {}),
    ...(seed !== undefined ? { seed } : {}),
  };
  return withToolChoice("azure", withResponseFormat(withReasoning("azure", withSampling("azure", withProviderOptions("azure", base, req), req), req, modelId, entry), req, Boolean(req.isStrictOutput) && supportsStrictOutput("azure", entry.capabilities)), req);
}

export function createAzureClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey, credential } = ctx;
  const deployment = entry.deploymentName ?? modelId;
  if (!endpoint || (!apiKey && !credential)) {
    return async () => {
      throw new AIError(
        `Provider '${name}' (azure) requires an endpoint and apiKey or token credential to execute live requests.`,
        { code: "provider.credentials_missing" },
      );
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    const apiVersion = req.apiVersion ?? entry.apiVersion ?? "2024-10-21";
    const url = `${endpoint}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`;
    const bearerToken = await azureBearerToken(credential);
    const headers = {
      ...(req.headers ?? {}),
      "Content-Type": "application/json",
      ...(apiKey ? { "api-key": apiKey } : {}),
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      ...(entry.headers ?? {}),
    };
    const body = azureBody(req, handlers, kind, modelId, entry);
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
      throw createHttpError(`Azure OpenAI provider '${name}'`, res.status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    if (handlers) return withResponse("azure", await readStreamingAnswer("azure", `Azure OpenAI provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), (data: ChatCompletionsResponse) => parseChatCompletionsResponse(data, "azure")), res);
    return withResponse("azure", parseChatCompletionsResponse(await res.json(), "azure"), res);
  });
}
