import type { EmbeddingOptions, EmbeddingCallResult, EmbeddingRetryOptions, EmbeddingModel } from "../embeddings/embedding-types.js";
import { createHttpEmbeddingClient } from "../embeddings/http-embedding-client.js";
import type { EmbeddingEntry, FetchFn } from "./types.js";

export const EMBEDDING_BATCH_LIMIT_KINDS = new Set(["openai", "azure"]);

function retryAndSleepOf(entry: { retry?: EmbeddingRetryOptions; sleep?: EmbeddingModel["sleep"] }) {
  return {
    ...(entry.retry ? { retry: entry.retry } : {}),
    ...(entry.sleep ? { sleep: entry.sleep } : {}),
  };
}

export function normalizeEmbeddingEntry(name: string, entry: EmbeddingEntry, config: { fetch?: FetchFn } = {}) {
  if (!entry) {
    throw new TypeError(`Embedding model '${name}' registration cannot be null or undefined.`);
  }
  const listOf = (inputs: string | string[]) => (Array.isArray(inputs) ? inputs : [String(inputs)]);
  const finish = (
    call: (values: string[], opts?: EmbeddingOptions) => Promise<EmbeddingCallResult>,
    props: { modelId: string; maxEmbeddingsPerCall: number | undefined; retry?: EmbeddingRetryOptions; sleep?: EmbeddingModel["sleep"]; providerKind?: string },
  ) => {
    const fn = async (inputs: string | string[], opts?: EmbeddingOptions) => (await call(listOf(inputs), opts)).embeddings;
    return Object.assign(fn, props, {
      embed: fn,
      doEmbed: ({ values, abortSignal, headers }: { values: string[]; abortSignal?: AbortSignal; headers?: Record<string, string> }) =>
        call(values, { ...(abortSignal ? { abortSignal } : {}), ...(headers ? { headers } : {}) }),
    });
  };
  if (typeof entry === "function") {
    return finish(async (values, opts) => ({ embeddings: await entry(values, opts) }), { modelId: `${name}-embedding`, maxEmbeddingsPerCall: undefined });
  }
  if (typeof entry.embed === "function" || typeof entry.doEmbed === "function") {
    const embed = entry.embed;
    const doEmbed = entry.doEmbed;
    const call = async (values: string[], opts?: EmbeddingOptions): Promise<EmbeddingCallResult> => {
      if (typeof doEmbed === "function") {
        const res = await doEmbed.call(entry, { values, ...(opts?.abortSignal ? { abortSignal: opts.abortSignal } : {}), ...(opts?.headers ? { headers: opts.headers } : {}) });
        return { ...res, embeddings: res?.embeddings ?? [] };
      }
      return { embeddings: await embed?.call(entry, values, opts) ?? [] };
    };
    return finish(call, {
      modelId: entry.modelId ?? `${name}-embedding`,
      maxEmbeddingsPerCall: entry.maxEmbeddingsPerCall,
      ...retryAndSleepOf(entry),
    });
  }
  const kind = String(entry.kind ?? "openai").toLowerCase();
  const rawFn = createHttpEmbeddingClient(name, kind, entry, entry.fetch ?? config.fetch ?? globalThis.fetch);
  return finish((values, opts) => rawFn(values, opts), {
    providerKind: kind,
    modelId: entry.modelId ?? entry.deploymentName ?? `${name}-embedding`,
    maxEmbeddingsPerCall: entry.maxEmbeddingsPerCall ?? (EMBEDDING_BATCH_LIMIT_KINDS.has(kind) ? 2048 : undefined),
    ...retryAndSleepOf(entry),
  });
}
