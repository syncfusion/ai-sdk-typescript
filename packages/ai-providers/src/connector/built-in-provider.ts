import { withRequestWarnings } from "../requests/request-options.js";
import { createHttpProviderClient } from "./http-provider-client.js";
import { LOCAL_PROVIDER_KINDS } from "./provider-kinds.js";
import type { ProviderDescriptor, FetchFn, StreamingModelClient } from "./types.js";

/**
 * The one factory behind both the `SfProviders` registry and the directly constructed provider
 * classes:
 * a kind and its settings in, the registration with its model out.
 *
 * @internal
  *
  * @see {@link OpenAIProvider}
 */
export function createBuiltInProvider(name: string, kind: string, entry: ProviderDescriptor, fetchFn: FetchFn = globalThis.fetch) {
  const modelId = entry.modelId ?? entry.deploymentName ?? `${kind}-default`;
  const isLocal =
    entry.isLocalOrOnPrem !== undefined ? Boolean(entry.isLocalOrOnPrem) : LOCAL_PROVIDER_KINDS.has(kind);

  const clientFn = withRequestWarnings(kind, createHttpProviderClient(name, kind, entry, fetchFn), modelId, entry.capabilities);

  return {
    name,
    providerKind: kind,
    modelId,
    endpoint: entry.endpoint ?? null,
    region: entry.region ?? null,
    deploymentName: entry.deploymentName ?? null,
    isLocalOrOnPrem: isLocal,
    capabilities: entry.capabilities ?? {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsToolCalling: true,
      supportsToolChoice: kind !== "ollama",
    },
    model: {
      provider: name,
      providerKind: kind,
      modelId,
      isLocalOrOnPrem: isLocal,
      complete: clientFn,
      ...(typeof (clientFn as StreamingModelClient).streamTurn === "function"
        ? { streamTurn: (clientFn as StreamingModelClient).streamTurn }
        : {}),
    },
  };
}
