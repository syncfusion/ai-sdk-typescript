// The two ways to get an embedding model for a live endpoint. They mirror `EmbeddingModel.OpenAI`
// and `EmbeddingModel.AzureOpenAI` of the .NET SDK.
import type { EmbeddingEntry, FetchFn, ProviderTokenRecord } from "../connector/types.js";
import { SfProviders } from "../registry/sf-providers.js";
import type { EmbeddingModel, EmbeddingRetryOptions } from "./embedding-types.js";

/**
 * Settings every embedding model creator takes.
 *
 * @see {@link createOpenAIEmbeddingModel}
 * @see {@link createAzureOpenAIEmbeddingModel}
 */
export interface EmbeddingModelCommonOptions {
  /**
   * The name recorded as the model's `provider`. Default: `"openai"` or `"azure"`.
   */
  name?: string;
  /**
   * The vector size to ask for. Default: the model's own size.
   */
  dimensions?: number;
  /**
   * The most values one call takes. Default: `2048`.
   */
  maxEmbeddingsPerCall?: number;
  /**
   * How `embedMany` retries a batch.
   */
  retry?: EmbeddingRetryOptions;
  /**
   * Waits before a retry; a test can pass one that does not wait.
   */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /**
   * Extra request headers for every call.
   */
  headers?: Record<string, string>;
  /**
   * The `fetch` to use. Default: the global `fetch`.
   */
  fetch?: FetchFn;
}

/**
 * The values accepted by {@link createOpenAIEmbeddingModel}.
 *
 * @see {@link createOpenAIEmbeddingModel}
 */
export interface OpenAIEmbeddingModelOptions extends EmbeddingModelCommonOptions {
  /**
   * The embedding model to call, such as `text-embedding-3-small`.
   */
  modelId: string;
  /**
   * The API key. Keep it out of source control.
   */
  apiKey?: string;
  /**
   * The base URL, for an OpenAI-compatible service. Default: the OpenAI endpoint.
   */
  endpoint?: string;
}

/**
 * The values accepted by {@link createAzureOpenAIEmbeddingModel}.
 *
 * @see {@link createAzureOpenAIEmbeddingModel}
 */
export interface AzureOpenAIEmbeddingModelOptions extends EmbeddingModelCommonOptions {
  /**
   * The Azure OpenAI resource endpoint.
   */
  endpoint: string;
  /**
   * The embedding deployment to call.
   */
  deploymentName: string;
  /**
   * The API key. Set this or `credential`.
   */
  apiKey?: string;
  /**
   * Supplies a Microsoft Entra ID access token, in place of a key. Set this or `apiKey`.
   */
  credential?: ProviderTokenRecord;
  /**
   * The API version. Default: `2023-05-15`.
   */
  apiVersion?: string;
}

function build(name: string, descriptor: EmbeddingEntry, fetchFn: FetchFn | undefined): EmbeddingModel {
  return new SfProviders({ embeddings: { [name]: descriptor }, ...(fetchFn ? { fetch: fetchFn } : {}) }).embeddingModel(name);
}

/**
 * Creates an OpenAI (or OpenAI-compatible) embedding model for {@link embed} and {@link embedMany}.
 *
 * @example
 * ```ts
 * import { createOpenAIEmbeddingModel, embed } from "@syncfusion/ai-providers";
 *
 * const model = createOpenAIEmbeddingModel({
 *   modelId: "text-embedding-3-small",
 *   apiKey: "sk-test",
 * });
 * console.log(model.modelId); // text-embedding-3-small
 * ```
 *
 * @param options The model id, key and optional endpoint.
 * @returns The embedding model.
 * @see {@link OpenAIEmbeddingModelOptions}
 * @see {@link createAzureOpenAIEmbeddingModel}
 */
export function createOpenAIEmbeddingModel(options: OpenAIEmbeddingModelOptions): EmbeddingModel {
  const { name = "openai", fetch: fetchFn, ...rest } = options;
  return build(name, { kind: "openai", ...rest, ...(fetchFn ? { fetch: fetchFn } : {}) }, fetchFn);
}

/**
 * Creates an Azure OpenAI embedding model for {@link embed} and {@link embedMany}.
 *
 * @example
 * ```ts
 * import { createAzureOpenAIEmbeddingModel } from "@syncfusion/ai-providers";
 *
 * const endpoint = ["https", "res.openai.azure.com"].join("://");
 * const model = createAzureOpenAIEmbeddingModel({
 *   endpoint,
 *   deploymentName: "embed",
 *   apiKey: "key",
 * });
 * console.log(model.modelId); // embed
 * ```
 *
 * @param options The endpoint, deployment and key or credential.
 * @returns The embedding model.
 * @throws {TypeError} When both or neither of `apiKey` and `credential` is set.
 * @see {@link AzureOpenAIEmbeddingModelOptions}
 * @see {@link createOpenAIEmbeddingModel}
 */
export function createAzureOpenAIEmbeddingModel(options: AzureOpenAIEmbeddingModelOptions): EmbeddingModel {
  if ((options.apiKey === undefined) === (options.credential === undefined)) {
    throw new TypeError("Set one of apiKey and credential for an Azure OpenAI embedding model.");
  }
  const { name = "azure", fetch: fetchFn, ...rest } = options;
  return build(name, { kind: "azure", ...rest, ...(fetchFn ? { fetch: fetchFn } : {}) }, fetchFn);
}
