export { ProviderWireNormalizer } from "./responses/provider-wire-normalizer.js";
export { createOpenAIEmbeddingModel, createAzureOpenAIEmbeddingModel } from "./embeddings/embedding-creators.js";
export type { EmbeddingModelCommonOptions, OpenAIEmbeddingModelOptions, AzureOpenAIEmbeddingModelOptions } from "./embeddings/embedding-creators.js";
export { createHttpError as createHttpError } from "./errors/http-errors.js";
export { toStrictSchema } from "./requests/strict-output.js";
export {
  OpenAIProvider,
  AzureOpenAIProvider,
  AnthropicProvider,
  GeminiProvider,
  BedrockProvider,
  OllamaProvider,
  FoundryLocalProvider,
} from "./connector/provider-classes.js";
export type {
  ProviderCommonOptions,
  OpenAIProviderOptions,
  AzureOpenAIProviderOptions,
  AnthropicProviderOptions,
  GeminiProviderOptions,
  BedrockProviderOptions,
  OllamaProviderOptions,
  FoundryLocalProviderOptions,
} from "./connector/provider-classes.js";
export { embed, embedMany } from "./embeddings/embeddings.js";
export { cosineSimilarity } from "./embeddings/cosine-similarity.js";
export type { EmbedOptions, EmbedResult, EmbedManyOptions, EmbedManyResult, EmbeddingResponse } from "./embeddings/embeddings.js";
export type {
  EmbeddingClient as EmbeddingClient,
  EmbeddingCallResult,
  EmbeddingRetryOptions,
  EmbeddingModel,
  EmbeddingOptions as EmbeddingOptions,
} from "./embeddings/embedding-types.js";
export type {
  EmbeddingEntry,
  ModelGenerateResult,
  ModelCapabilities as ModelCapabilities,
  ProviderDescriptor,
  ProviderTokenRecord as ProviderTokenRecord,
} from "./connector/types.js";
