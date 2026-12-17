import { filterResponseHeaders } from "@syncfusion/ai-contract";
import type { ProviderDescriptor, FetchFn } from "../connector/types.js";
import { createHttpError } from "../errors/http-errors.js";
import type { EmbeddingsResponse, EmbeddingCallResult, EmbeddingOptions } from "./embedding-types.js";

export function parseEmbeddingsResponse(data: EmbeddingsResponse | null | undefined, res?: Response): EmbeddingCallResult {
  const arr = Array.isArray(data?.data) ? data.data : [];
  let embeddings: number[][] = [];
  if (arr.length > 0) {
    embeddings = [...arr]
      .sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0))
      .map((item) => (Array.isArray(item?.embedding) ? item.embedding.map(Number) : []));
  } else if (Array.isArray(data?.embedding)) {
    embeddings = [data.embedding.map(Number)];
  }
  const tokens = data?.usage?.total_tokens ?? data?.usage?.prompt_tokens;
  const pairs: [string, string][] = [];
  res?.headers.forEach((value, headerName) => pairs.push([headerName, value]));
  const headers = filterResponseHeaders(pairs);
  return {
    embeddings,
    ...(typeof tokens === "number" ? { usage: { tokens } } : {}),
    ...(Object.keys(headers).length > 0 ? { response: { headers } } : {}),
  };
}

export type EmbeddingCall = (inputs?: string | string[], options?: EmbeddingOptions) => Promise<EmbeddingCallResult>;

export function createHttpEmbeddingClient(name: string, kind: string, entry: ProviderDescriptor, fetchFn: FetchFn = globalThis.fetch): EmbeddingCall {
  const modelId = entry.modelId ?? entry.deploymentName ?? `${kind}-embedding`;
  const endpoint = entry.endpoint ? String(entry.endpoint).replace(/\/+$/, "") : null;
  const apiKey = entry.apiKey ?? null;
  const credential = entry.credential ?? null;
  const ctx: EmbeddingClientContext = { name, kind, entry, fetchFn, modelId, endpoint, apiKey, credential };

  if (kind === "azure") return createAzureEmbeddingClient(ctx);
  if (kind === "openai") return createOpenAiEmbeddingClient(ctx);

  return async () => {
    throw new Error(`Embedding provider '${name}' (${kind}) has no configured generator callback.`);
  };
}

interface EmbeddingClientContext {
  name: string;
  kind: string;
  entry: ProviderDescriptor;
  fetchFn: FetchFn;
  modelId: string;
  endpoint: string | null;
  apiKey: string | null;
  credential: ProviderDescriptor["credential"] | null;
}

function createAzureEmbeddingClient(ctx: EmbeddingClientContext): EmbeddingCall {
  const { name, entry, fetchFn, modelId, endpoint, apiKey, credential } = ctx;
  const deployment = entry.deploymentName ?? modelId;
  if (!endpoint || (!apiKey && !credential)) {
    return async () => {
      throw new Error(
        `Embedding provider '${name}' (azure) requires an endpoint and apiKey or token credential to execute live requests.`,
      );
    };
  }
  return async (inputs: string | string[] = [], options: EmbeddingOptions = {}) => {
    const list = Array.isArray(inputs) ? inputs : [String(inputs)];
    if (list.length === 0) return { embeddings: [] };
    const apiVersion = entry.apiVersion ?? "2023-05-15";
    const url = endpoint.includes("/embeddings")
      ? endpoint.includes("api-version=")
        ? endpoint
        : `${endpoint}${endpoint.includes("?") ? "&" : "?"}api-version=${encodeURIComponent(apiVersion)}`
      : `${endpoint}/openai/deployments/${encodeURIComponent(deployment)}/embeddings?api-version=${encodeURIComponent(apiVersion)}`;
    const bearerToken = await azureBearerToken(credential);
    const headers = {
      ...(options.headers ?? {}),
      "Content-Type": "application/json",
      ...(apiKey ? { "api-key": apiKey } : {}),
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      ...(entry.headers ?? {}),
    };
    const dimensions = entry.dimensions;
    const body = {
      input: list,
      ...(dimensions ? { dimensions } : {}),
    };
    const res = await fetchFn(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: options.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw createHttpError(`Azure OpenAI embedding provider '${name}'`, res.status, errText, [apiKey, bearerToken], res.headers.get("retry-after"));
    }
    return parseEmbeddingsResponse(await res.json(), res);
  };
}

async function azureBearerToken(credential: EmbeddingClientContext["credential"]) {
  let bearerToken = null;
  if (typeof credential === "function") {
    bearerToken = await credential();
  } else if (credential && typeof credential.getToken === "function") {
    const tok = await credential.getToken("https://cognitiveservices.azure.com/.default");
    bearerToken = typeof tok === "string" ? tok : tok?.token;
  }
  return bearerToken;
}

function createOpenAiEmbeddingClient(ctx: EmbeddingClientContext): EmbeddingCall {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  if (!endpoint && !apiKey) {
    return async () => {
      throw new Error(
        `Embedding provider '${name}' (${kind}) has no configured apiKey, endpoint, or generator callback.`,
      );
    };
  }
  return async (inputs: string | string[] = [], options: EmbeddingOptions = {}) => {
    const list = Array.isArray(inputs) ? inputs : [String(inputs)];
    if (list.length === 0) return { embeddings: [] };
    const baseUrl = endpoint ?? "https://api.openai.com/v1";
    const url = baseUrl.includes("/embeddings")
      ? baseUrl
      : baseUrl.endsWith("/v1")
        ? `${baseUrl}/embeddings`
        : `${baseUrl}/v1/embeddings`;
    const headers = {
      ...(options.headers ?? {}),
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(entry.headers ?? {}),
    };
    const dimensions = entry.dimensions;
    const body = {
      model: modelId,
      input: list,
      ...(dimensions ? { dimensions } : {}),
    };
    const res = await fetchFn(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: options.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw createHttpError(`OpenAI embedding provider '${name}'`, res.status, errText, [apiKey], res.headers.get("retry-after"));
    }
    return parseEmbeddingsResponse(await res.json(), res);
  };
}
