import type { ToolCall, ModelTokenCounts, ModelRequest, ModelTurn, ModelStreamHandler } from "@syncfusion/ai-contract";
import type { EmbeddingRetryOptions, EmbeddingOptions, EmbeddingCallResult } from "../embeddings/embedding-types.js";

export type FetchFn = typeof globalThis.fetch;

/**
 * Supplies a bearer token: a function that returns it, or an Azure-style credential with
 * `getToken`.
 *
 * @see {@link ProviderDescriptor}
 */
export type ProviderTokenRecord =
  | (() => string | Promise<string>)
  | { getToken(scope: string): string | { token?: string } | Promise<string | { token?: string }> };

/**
 * What a provider can do.
 *
 * @see {@link ProviderDescriptor}
 */
export interface ModelCapabilities {
  /**
   * `true` when the provider can stream a reply.
   */
  supportsStreaming?: boolean;
  /**
   * `true` when the provider can return output that follows a JSON Schema.
   */
  supportsStructuredOutput?: boolean;
  /**
   * `true` when the provider can call tools.
   */
  supportsToolCalling?: boolean;
  /**
   * `true` when the provider can return reasoning for a turn.
   */
  supportsReasoning?: boolean;
  /**
   * `false` when the provider cannot force or forbid a tool (Ollama). A forced choice then goes out
   * as `auto` with a warning.
   */
  supportsToolChoice?: boolean;
  /**
   * `true` when the provider accepts OpenAI-style `response_format.json_schema.strict: true`
   * (OpenAI, Azure).
   */
  supportsStrictOutput?: boolean;
  /**
   * What the model does with `temperature`: `any` takes it, `default-only` and `none` leave it out
   * of the request and warn `temperature_unsupported`.
   * Defaults to `default-only` for the `o1`, `o3`, `o4` and `gpt-5` families on OpenAI and Azure,
   * and to `any` elsewhere.
   */
  temperature?: "any" | "default-only" | "none";
}

/**
 * The result of a generate call on a language model instance.
 *
 * @see {@link EmbeddingOptions}
 */
export interface ModelGenerateResult {
  /**
   * The answer text, when the model produced any.
   */
  text?: string;
  /**
   * The tool calls the model asked for, when it asked for any.
   */
  toolCalls?: ToolCall[];
  /**
   * Token counts the provider reported for the call. A field the provider did not report is absent.
   */
  usage?: { promptTokens?: number; completionTokens?: number; cachedInputTokens?: number; cacheWriteInputTokens?: number; reasoningTokens?: number };
  /**
   * The token counts of the call, when the provider reported them.
   */
  tokenCounts?: ModelTokenCounts;
}

/**
 * A provider registration: either the settings of a built-in provider kind (the connector then
 * builds the HTTP
 * client), or a model instance that does the call itself (`complete`, or for embeddings `embed` /
 * `doEmbed`).
 *
 * @see {@link ProviderTokenRecord}
 * @see {@link EmbeddingRetryOptions}
 * @see {@link OpenAIProvider}
 */
export interface ProviderDescriptor {
  /**
   * The built-in provider kind, such as `openai`, `azure`, `anthropic` or `ollama`. Leave it out
   * for a model instance that has its own `complete`.
   */
  kind?: string;
  /**
   * The model name the provider is asked for. Default: `deploymentName`, then a name based on the
   * kind.
   */
  modelId?: string | null;
  /**
   * The Azure OpenAI deployment name. Default: `modelId`.
   */
  deploymentName?: string | null;
  /**
   * The base URL of the provider. Default: the built-in endpoint of the kind.
   */
  endpoint?: string | null;
  /**
   * The API key sent to the provider. Keep it out of source control.
   */
  apiKey?: string | null;
  /**
   * The API version. Azure OpenAI sends it as `api-version` (default `2024-10-21` for chat and
   * `2023-05-15` for embeddings); Anthropic sends it as the `anthropic-version` header (default
   * `2023-06-01`).
   */
  apiVersion?: string | null;
  /**
   * A function or object with `getToken` that supplies the access token for each call, in place of
   * a fixed key.
   */
  credential?: ProviderTokenRecord | null;
  /**
   * Extra request headers for every call to this provider. The provider's own headers win.
   */
  headers?: Record<string, string>;
  /**
   * The AWS region for Bedrock. Default: `us-east-1`.
   */
  region?: string | null;
  /**
   * The AWS access key id for Bedrock.
   */
  accessKeyId?: string | null;
  /**
   * The AWS secret access key for Bedrock.
   */
  secretAccessKey?: string | null;
  /**
   * The AWS session token for Bedrock, when the keys are temporary.
   */
  sessionToken?: string | null;
  /**
   * The most tokens a reply may use when the request sets none. Default: `4096` for Anthropic.
   */
  maxTokens?: number;
  /**
   * The sampling temperature used when the request sets none.
   */
  temperature?: number;
  /**
   * The sampling seed used when the request sets none.
   */
  seed?: number;
  /**
   * The vector size an embedding call asks for when the call sets none.
   */
  dimensions?: number;
  /**
   * The most values one embedding call takes. Default: `2048` for OpenAI, Azure and Foundry Local;
   * no limit for a custom embedder.
   */
  maxEmbeddingsPerCall?: number;
  /**
   * How `embedMany` retries a batch of this embedding model.
   */
  retry?: EmbeddingRetryOptions;
  /**
   * Waits before a retry of this embedding model; a test can pass one that does not wait.
   */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /**
   * `true` when the provider runs on this machine or on the host's own network. Default: `true` for
   * local kinds such as Ollama, `false` otherwise.
   */
  isLocalOrOnPrem?: boolean;
  /**
   * Overrides what the connector assumes the provider can do.
   */
  capabilities?: ModelCapabilities;
  /**
   * The `fetch` this provider uses. Default: the `fetch` of the {@link SfProvidersConfig}, then the
   * global one.
   */
  fetch?: FetchFn;
  /**
   * Makes the call itself, for a custom model instance. Leave `kind` out when you set it.
   */
  complete?: (request?: ModelRequest) => Promise<ModelTurn>;
  /**
   * Embeds the inputs itself, for a custom embedding model.
   */
  embed?: (inputs: string[], options?: EmbeddingOptions) => number[][] | Promise<number[][]>;
  /**
   * Embeds a batch and returns the vectors and usage, for a custom embedding model.
   */
  doEmbed?: (call: { values: string[]; abortSignal?: AbortSignal; headers?: Record<string, string> }) => Promise<Partial<EmbeddingCallResult> | null | undefined>;
}

/**
 * What an embedding model entry accepts: an embedding function, or a descriptor.
 *
 * @see {@link EmbeddingOptions}
 * @see {@link ProviderDescriptor}
 */
export type EmbeddingEntry =
  | ((inputs: string[], options?: EmbeddingOptions) => number[][] | Promise<number[][]>)
  | ProviderDescriptor;

/**
 * What every built-in provider client reads from the descriptor it was created for.
 *
 * @internal
 */
export interface ProviderClientContext {
  name: string;
  kind: string;
  entry: ProviderDescriptor;
  fetchFn: FetchFn;
  modelId: string;
  endpoint: string | null;
  apiKey: string | null;
  credential: ProviderTokenRecord | null;
}

/**
 * A provider client. Built-in clients also stream: `streamTurn` sends the same request with
 * streaming on.
 *
 * @internal
 */
export type StreamingModelClient = ((request?: ModelRequest) => Promise<ModelTurn>) & { streamTurn?: (request: ModelRequest, handlers: ModelStreamHandler) => Promise<ModelTurn> };
