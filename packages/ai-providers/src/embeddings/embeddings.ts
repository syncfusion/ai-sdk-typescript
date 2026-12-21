// R12: embed and embedMany, after Vercel's `embed` and `embedMany` (packages/ai/src/embed/).
import { AIError } from "@syncfusion/ai-contract";
import type { EmbeddingModel, EmbeddingRetryOptions } from "./embedding-types.js";

const DEFAULT_RETRY: Required<EmbeddingRetryOptions> = { initialDelayMs: 500, maxDelayMs: 20000, jitter: "full" };
const DEFAULT_MAX_RETRIES = 2;

/**
 * The response details of one embedding call.
 *
 * @see {@link EmbedManyResult}
 */
export interface EmbeddingResponse {
  /**
   * The provider's response headers, filtered like a model response.
   */
  headers?: Record<string, string>;
}

/**
 * The values accepted by {@link embed}.
 *
 * @see {@link EmbeddingModel}
 * @see {@link embed}
 */
export interface EmbedOptions {
  /**
   * The embedding model, from `SfProviders.embeddingModel()`.
   */
  model: EmbeddingModel;
  /**
   * The text to embed.
   */
  value: string;
  /**
   * How often a retryable failure is tried again. Default `2`.
   */
  maxRetries?: number;
  /**
   * Stops the call, and the waits between retries. Default: none.
   */
  abortSignal?: AbortSignal;
  /**
   * Extra request headers. The provider's own headers win. Default: none.
   */
  headers?: Record<string, string>;
}

/**
 * What {@link embed} returns.
 *
 * @see {@link embed}
 */
export interface EmbedResult {
  /**
   * The text that was embedded.
   */
  value: string;
  /**
   * Its vector.
   */
  embedding: number[];
  /**
   * The tokens the provider counted; `0` when it did not report them.
   */
  usage: { tokens: number };
  /**
   * Codes for settings the provider could not honour.
   */
  warnings: string[];
}

/**
 * The values accepted by {@link embedMany}.
 *
 * @see {@link EmbeddingModel}
 * @see {@link embed}
 * @see {@link embedMany}
 */
export interface EmbedManyOptions {
  /**
   * The embedding model, from `SfProviders.embeddingModel()`.
   */
  model: EmbeddingModel;
  /**
   * The texts to embed.
   */
  values: string[];
  /**
   * The most batches in flight at once. Default: all of them.
   */
  maxParallelCalls?: number;
  /**
   * How often a retryable failure of one batch is tried again. Default `2`.
   */
  maxRetries?: number;
  /**
   * Stops the calls, and the waits between retries. Default: none.
   */
  abortSignal?: AbortSignal;
  /**
   * Extra request headers. The provider's own headers win. Default: none.
   */
  headers?: Record<string, string>;
}

/**
 * What {@link embedMany} returns.
 *
 * @see {@link EmbeddingResponse}
 * @see {@link embedMany}
 */
export interface EmbedManyResult {
  /**
   * The texts that were embedded.
   */
  values: string[];
  /**
   * One vector for each text, in the order of `values`.
   */
  embeddings: number[][];
  /**
   * The tokens of all batches, summed; a batch that reports none counts `0`.
   */
  usage: { tokens: number };
  /**
   * The warnings of all batches.
   */
  warnings: string[];
  /**
   * One entry for each batch, in order. `undefined` for a batch whose provider sent no headers.
   */
  responses: Array<EmbeddingResponse | undefined>;
}

/**
 * Keeps an SDK or abort error as it is and wraps anything else (a value thrown by a custom
 * embedder) as `provider.call_failed`.
 */
function asError(thrown: unknown): Error {
  if (thrown instanceof AIError || (thrown instanceof Error && thrown.name === "AbortError")) return thrown;
  const message = thrown instanceof Error ? thrown.message : String(thrown);
  return new AIError(message, { code: "provider.call_failed", cause: thrown });
}

function delayMs(retry: Required<EmbeddingRetryOptions>, attempt: number, error: AIError): number {
  const ceiling = Math.min(retry.maxDelayMs, retry.initialDelayMs * 2 ** attempt);
  if (error.retryAfterSeconds !== undefined) return Math.min(retry.maxDelayMs, error.retryAfterSeconds * 1000);
  return retry.jitter === "full" ? Math.floor(Math.random() * ceiling) : ceiling;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(signal?.reason); };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function checkMaxRetries(maxRetries: number): void {
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new RangeError(`maxRetries must be an integer of 0 or more, got ${String(maxRetries)}.`);
}

async function callWithRetry(model: EmbeddingModel, values: string[], maxRetries: number, abortSignal: AbortSignal | undefined, headers: Record<string, string> | undefined) {
  const retry = { ...DEFAULT_RETRY, ...(model.retry ?? {}) };
  const sleep = model.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    try {
      return await model.doEmbed({ values, ...(abortSignal ? { abortSignal } : {}), ...(headers ? { headers } : {}) });
    } catch (thrown) {
      const error = asError(thrown);
      if (abortSignal?.aborted || !(error instanceof AIError) || !error.isRetryable || attempt >= maxRetries) throw error;
      await sleep(delayMs(retry, attempt, error), abortSignal);
    }
  }
}

/**
 * Turns one text into a vector, retrying a retryable failure.
 *
 * @example
 * ```ts
 * import { SfProviders, embed } from "@syncfusion/ai-providers";
 *
 * // A stand-in embedder, so the example needs no key: the length of the text and 1.
 * const providers = new SfProviders({
 *   embeddings: { local: (inputs) => inputs.map((text) => [text.length, 1]) },
 * });
 * const model = providers.embeddingModel("local");
 *
 * const { embedding } = await embed({ model, value: "hello" });
 * console.log(embedding); // [ 5, 1 ]
 * ```
 *
 * @param options The model, the text, and the retry and abort settings.
 * @returns The text, its vector, the usage and the warnings.
 * @throws {AIError} With the classified `provider.*` code when the call fails for good.
 * @see {@link EmbedOptions}
 * @see {@link EmbedResult}
 * @see {@link EmbeddingModel}
 */
export async function embed(options: EmbedOptions): Promise<EmbedResult> {
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  checkMaxRetries(maxRetries);
  const result = await callWithRetry(options.model, [options.value], maxRetries, options.abortSignal, options.headers);
  return {
    value: options.value,
    embedding: result.embeddings[0] ?? [],
    usage: { tokens: result.usage?.tokens ?? 0 },
    warnings: result.warnings ?? [],
  };
}

/**
 * Turns many texts into vectors. Texts beyond the model's `maxEmbeddingsPerCall` go in several
 * batches, which run
 * up to `maxParallelCalls` at once; the vectors come back in the order of the texts.
 *
 * @example
 * ```ts
 * import { SfProviders, embedMany } from "@syncfusion/ai-providers";
 *
 * // A stand-in embedder, so the example needs no key: the length of the text and 1.
 * const providers = new SfProviders({
 *   embeddings: { local: (inputs) => inputs.map((text) => [text.length, 1]) },
 * });
 * const model = providers.embeddingModel("local");
 *
 * const { embeddings } = await embedMany({ model, values: ["a", "bcd"] });
 * console.log(embeddings); // [ [ 1, 1 ], [ 3, 1 ] ]
 * ```
 *
 * @param options The model, the texts, and the batching, retry and abort settings.
 * @returns The texts, their vectors, the summed usage, the warnings and one response for each
 * batch.
 * @throws {AIError} With the classified `provider.*` code when a batch fails for good; the other
 * batches' results are dropped.
 * @see {@link EmbedManyOptions}
 * @see {@link EmbedManyResult}
 */
export async function embedMany(options: EmbedManyOptions): Promise<EmbedManyResult> {
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  checkMaxRetries(maxRetries);
  const { model, values } = options;
  const size = model.maxEmbeddingsPerCall ?? Math.max(values.length, 1);
  const batches: string[][] = [];
  for (let start = 0; start < values.length; start += size) batches.push(values.slice(start, start + size));
  const parallel = options.maxParallelCalls ?? batches.length;
  if (!Number.isInteger(parallel) || parallel < 1) {
    if (batches.length > 0) throw new RangeError(`maxParallelCalls must be an integer of 1 or more, got ${String(parallel)}.`);
  }

  const results: Array<Awaited<ReturnType<typeof callWithRetry>>> = [];
  let next = 0;
  let failure: Error | undefined;
  const worker = async () => {
    while (failure === undefined && next < batches.length) {
      const index = next++;
      try {
        results[index] = await callWithRetry(model, batches[index]!, maxRetries, options.abortSignal, options.headers);
      } catch (error) {
        failure ??= asError(error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, batches.length) }, worker));
  if (failure !== undefined) throw failure;

  return {
    values,
    embeddings: results.flatMap((result) => result.embeddings),
    usage: { tokens: results.reduce((sum, result) => sum + (result.usage?.tokens ?? 0), 0) },
    warnings: results.flatMap((result) => result.warnings ?? []),
    responses: results.map((result) => result.response),
  };
}
