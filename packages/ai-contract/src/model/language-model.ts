import type { ModelRequest } from "./model-request.js";
import type { ModelStreamHandler, ModelTurnOutput } from "./model-turn.js";

/**
 * A named provider the runner can call: the one model interface of the SDK. The provider classes
 * of `@syncfusion/ai-providers` implement it, and `createDelegateProvider` wraps a function.
 * `name` is the application's own, case-sensitive, unique key; `providerKind` and `modelId`
 * describe what it calls.
 * A streaming provider counts as having started its output with its first `onText` or `onReasoning`
 * call. `streamTurn` is present only on providers that can stream.
 *
 * @see {@link ModelRequest}
 * @see {@link ProviderOptions}
 */
export interface AIProvider {
  /**
   * The application's name for this provider.
   */
  readonly name: string;
  /**
   * The provider kind, such as `openai`; keys {@link ProviderOptions}.
   */
  providerKind: string;
  /**
   * The model id the provider calls.
   */
  modelId: string;
  /**
   * `true` when the model runs on the customer's own machine or network.
   */
  isLocalOrOnPrem: boolean;
  /**
   * Sends a request and waits for the whole answer.
   *
   * @param request The request to send.
   * @returns What the model returned.
   */
  complete(request: ModelRequest): ModelTurnOutput | Promise<ModelTurnOutput>;
  /**
   * Sends a request and passes the answer to `handlers` as it arrives.
   *
   * @param request The request to send.
   * @param handlers Receives the text and reasoning pieces.
   * @returns What the model returned in full, once the stream ends.
   */
  streamTurn?(request: ModelRequest, handlers: ModelStreamHandler): ModelTurnOutput | Promise<ModelTurnOutput>;
}
