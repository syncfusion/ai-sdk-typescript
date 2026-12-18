import { normalizeEmbeddingEntry } from "../connector/normalize-entry.js";
import type { FetchFn, EmbeddingEntry } from "../connector/types.js";
import type { EmbeddingModel } from "../embeddings/embedding-types.js";

/**
 * The values accepted by the {@link OpenAIProvider} constructor.
 *
 * @internal
 * @see {@link OpenAIProvider}
 */
export interface SfProvidersConfig {
  /**
   * The embedding models by name.
   */
  embeddings?: Record<string, EmbeddingEntry>;
  /**
   * The `fetch` every embedding model uses unless its entry sets its own. Default: the global
   * `fetch`.
   */
  fetch?: FetchFn;
}

/**
 * Holds the embedding models that `createOpenAIEmbeddingModel` and
 * `createAzureOpenAIEmbeddingModel` build. It is not exported: chat providers are the provider
 * classes, and there is no registry of them.
 *
 * @internal
 * @see {@link SfProvidersConfig}
 */
export class SfProviders {
  /**
   * The fetch function every embedding call uses. Defaults to the global `fetch`.
   *
   * @see {@link OpenAIProvider}
   */
  fetch: FetchFn;
  #embeddings = new Map<string, ReturnType<typeof normalizeEmbeddingEntry>>();

  /**
   * @param {object} [config]
   * @param {Record<string, Function | object>} [config.embeddings] Embedding models to register, by
   * name.
   * @param {typeof fetch} [config.fetch] The `fetch` to use. The default is the global `fetch`.
   * @see {@link OpenAIProvider}
   * @see {@link SfProvidersConfig}
   */
  constructor(config: SfProvidersConfig = {}) {
    this.fetch = config.fetch ?? globalThis.fetch;
    for (const [name, embed] of Object.entries(config.embeddings ?? {})) {
      this.#embeddings.set(name, normalizeEmbeddingEntry(name, embed, { fetch: this.fetch }));
    }
  }

  /**
   * Gets a registered embedding model with its limits.
   *
   * @param {string} [providerName] The name it was registered under. The first one registered is
   * used when it is left out.
   * @returns {EmbeddingModel} The embedding model, with `provider`, `modelId`,
   * `maxEmbeddingsPerCall` and the call function.
   * @throws {Error} When no embedding model is registered under that name.
   * @see {@link OpenAIProvider}
   * @see {@link EmbeddingModel}
   */
  embeddingModel(providerName?: string): EmbeddingModel {
    const embed = providerName === undefined ? this.#embeddings.values().next().value : this.#embeddings.get(providerName);
    if (!embed) throw new Error(`Embedding model '${providerName ?? "default"}' is not registered.`);
    const provider = providerName ?? [...this.#embeddings.entries()].find(([, value]) => value === embed)?.[0] ?? "default";
    return {
      provider,
      modelId: embed.modelId ?? `${provider}-embedding`,
      maxEmbeddingsPerCall: embed.maxEmbeddingsPerCall,
      ...(embed.retry ? { retry: embed.retry } : {}),
      ...(embed.sleep ? { sleep: embed.sleep } : {}),
      embed: embed.embed,
      doEmbed: embed.doEmbed,
    };
  }
}
