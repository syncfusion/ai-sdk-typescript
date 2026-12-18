import { AIError } from "@syncfusion/ai-contract";
import { reachableFetch } from "../errors/http-errors.js";
import { createAnthropicClient } from "./anthropic-client.js";
import { createAzureClient } from "./azure-client.js";
import { createBedrockClient } from "./bedrock-client.js";
import { createFoundryLocalClient } from "./foundry-local-client.js";
import { createGeminiClient } from "./gemini-client.js";
import { createOllamaClient } from "./ollama-client.js";
import { createOpenAiClient } from "./openai-client.js";
import { BUILTIN_PROVIDER_KINDS } from "./provider-kinds.js";
import type { ProviderClientContext, ProviderDescriptor, FetchFn, StreamingModelClient } from "./types.js";

export function createHttpProviderClient(name: string, kind: string, entry: ProviderDescriptor, rawFetch: FetchFn = globalThis.fetch): StreamingModelClient {
  const fetchFn = reachableFetch(name, kind, rawFetch);
  const modelId = entry.modelId ?? entry.deploymentName ?? `${kind}-default`;
  const endpoint = entry.endpoint ? String(entry.endpoint).replace(/\/+$/, "") : null;
  const apiKey = entry.apiKey?.trim() ? entry.apiKey : null;
  const credential = entry.credential ?? null;
  const ctx: ProviderClientContext = { name, kind, entry, fetchFn, modelId, endpoint, apiKey, credential };

  if (kind === "openai") return createOpenAiClient(ctx);
  if (kind === "foundry-local") return createFoundryLocalClient(ctx);
  if (kind === "azure") return createAzureClient(ctx);
  if (kind === "anthropic") return createAnthropicClient(ctx);
  if (kind === "gemini") return createGeminiClient(ctx);
  if (kind === "bedrock") return createBedrockClient(ctx);
  if (kind === "ollama") return createOllamaClient(ctx);


  return async () => {
    const message = `Provider '${name}' (${kind}) has no configured client or callback. Configure apiKey/endpoint or add a client with addProvider().`;
    // A kind the SDK does not know is coded; a known kind without a client stays a plain error.
    if (!BUILTIN_PROVIDER_KINDS.includes(kind)) throw new AIError(message, { code: "provider.kind_unknown" });
    throw new Error(message);
  };
}
