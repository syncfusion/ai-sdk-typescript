// A provider built from functions, for tests, mocks and models the SDK has no class for.
import { providerFeature, trackAiSdk } from "@syncfusion/ai-contract";
import type { AIProvider, ModelRequest, ModelStreamHandler, ModelTurnOutput } from "@syncfusion/ai-contract";

/**
 * The values accepted by {@link createDelegateProvider}.
 *
 * @see {@link createDelegateProvider}
 */
export interface DelegateProviderOptions {
  /**
   * Sends a request and returns the whole answer.
   */
  complete: (request: ModelRequest) => ModelTurnOutput | Promise<ModelTurnOutput>;
  /**
   * Sends a request and passes the answer to the handlers as it arrives. Default: none, so the
   * provider does not stream.
   */
  stream?: (request: ModelRequest, handlers: ModelStreamHandler) => ModelTurnOutput | Promise<ModelTurnOutput>;
  /**
   * The provider's name, unique in a runner. Default `"delegate"`.
   */
  name?: string;
  /**
   * The model id to record. Default `"delegate"`.
   */
  modelId?: string;
  /**
   * `true` when the model runs on the customer's own machine or network. Default `false`.
   */
  isLocalOrOnPrem?: boolean;
}

/**
 * Wraps functions as a provider that a runner accepts, with the kind `"custom"`.
 *
 * @example
 * ```ts
 * import { SfRunner, createDelegateProvider } from "@syncfusion/ai-core";
 *
 * const provider = createDelegateProvider({ complete: () => ({ text: "Rome." }) });
 * const result = await new SfRunner({ provider }).generate("Capital of Italy?");
 * console.log(result.text); // Rome.
 * ```
 *
 * @param options The functions and the optional name, model id and locality.
 * @returns The provider.
 * @see {@link DelegateProviderOptions}
 * @see {@link SfRunner}
 */
export function createDelegateProvider(options: DelegateProviderOptions): AIProvider {
  const { complete, stream } = options;
  trackAiSdk(providerFeature("custom"));
  return {
    name: options.name ?? "delegate",
    providerKind: "custom",
    modelId: options.modelId ?? "delegate",
    isLocalOrOnPrem: options.isLocalOrOnPrem ?? false,
    complete: (request) => complete(request),
    ...(stream ? { streamTurn: (request: ModelRequest, handlers: ModelStreamHandler) => stream(request, handlers) } : {}),
  };
}
