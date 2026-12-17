/**
 * The values accepted when embeddings are generated.
 *
 * @see {@link EmbeddingClient}
 * @see {@link ProviderDescriptor}
 * @see {@link EmbeddingEntry}
 */
export interface EmbeddingOptions {
  /**
   * Aborts the call when it fires.
   */
  abortSignal?: AbortSignal;
  /**
   * Extra request headers for this call. The provider's own headers win.
   */
  headers?: Record<string, string>;
}

/**
 * What one embedding call returned.
 *
 * @see {@link EmbeddingModel}
 * @see {@link ProviderDescriptor}
 */
export interface EmbeddingCallResult {
  /**
   * One vector for each value, in the order of the values.
   */
  embeddings: number[][];
  /**
   * The tokens the provider counted. Absent when it did not report them.
   */
  usage?: { tokens: number };
  /**
   * Codes for settings the provider could not honour. Absent when there are none.
   */
  warnings?: string[];
  /**
   * The provider's response headers, filtered like a model response. Absent when there are none.
   */
  response?: { headers?: Record<string, string> };
}

/**
 * How a failed embedding call is retried. The same fields as the runner's `ModelRetryOptions`,
 * without `maxAttempts`, which `embedMany` takes as `maxRetries`.
 *
 * @see {@link EmbeddingModel}
 * @see {@link ProviderDescriptor}
 */
export interface EmbeddingRetryOptions {
  /**
   * The wait before the first retry, in milliseconds. It doubles for each later retry. Default
   * `500`.
   */
  initialDelayMs?: number;
  /**
   * The longest wait before a retry, also the cap on a provider's `Retry-After`, in milliseconds.
   * Default `20000`.
   */
  maxDelayMs?: number;
  /**
   * `"full"` waits a random time from 0 to the backoff; `"none"` waits the backoff. Default
   * `"full"`.
   */
  jitter?: "full" | "none";
}

/**
 * Turns texts into embedding vectors, one vector for each text.
 *
 * @see {@link EmbeddingOptions}
 * @see {@link EmbeddingModel}
 */
export type EmbeddingClient = (inputs: string | string[], options?: EmbeddingOptions) => Promise<number[][]>;

/**
 * An embedding model, as {@link createOpenAIEmbeddingModel} returns it.
 *
 * @see {@link EmbeddingRetryOptions}
 * @see {@link embed}
 * @see {@link OpenAIProvider}
 */
export interface EmbeddingModel {
  /**
   * The name the embedding model is registered under.
   */
  provider: string;
  /**
   * The model id.
   */
  modelId: string;
  /**
   * The most values one call takes (`2048` for OpenAI and Azure); `undefined` when
   * the provider sets no limit.
   */
  maxEmbeddingsPerCall: number | undefined;
  /**
   * How `embedMany` retries a batch. Default: 500 ms first wait, 20 000 ms longest, full jitter.
   */
  retry?: EmbeddingRetryOptions;
  /**
   * Waits before a retry; a test can pass one that does not wait. Default: a timer that stops on
   * abort.
   */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /**
   * Turns texts into vectors, one for each text.
   */
  embed: EmbeddingClient;
  /**
   * Turns texts into vectors, with the usage and response details.
   *
   * @param call The values to embed, and an optional abort signal and extra headers.
   * @returns The vectors, in the order of `values`, with usage, warnings and response.
   */
  doEmbed(call: { values: string[]; abortSignal?: AbortSignal; headers?: Record<string, string> }): Promise<EmbeddingCallResult>;
}

export interface EmbeddingsResponse {
  data?: Array<{ index?: number; embedding?: unknown } | null>;
  embedding?: unknown;
  usage?: { total_tokens?: number; prompt_tokens?: number };
}
