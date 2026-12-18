/** Types of routing inside a runner. */
import type { ModelRequest, ModelStreamHandler, ModelTurnOutput, RunFailureKind } from "@syncfusion/ai-contract";
import type { RoutePolicyTier, RouteProvider, RouteProviderOutcomeOptions, RouteRequest } from "./route-types.js";

/**
 * What the router decides for one model call.
 *
 * @see {@link RunnerRouteEngine}
 * @see {@link SfRunner}
 */
export interface RouteHopDecision {
  /**
   * Whether allowed.
   */
  isAllowed?: boolean;
  /**
   * The provider.
   */
  provider?: RouteProvider;
  /**
   * Whether local only.
   */
  isLocalOnly?: boolean;
  /**
   * The policy tier.
   */
  policyTier?: RoutePolicyTier;
  /**
   * The fallback hops.
   */
  fallbackHops?: number;
  /**
   * The failure reason.
   */
  failureReason?: RunFailureKind;
  /**
   * The id of the reservation.
   */
  reservationId?: string;
}

/**
 * Picks a model for each call and fails over when a provider fails.
 *
 * @see {@link RouteHopDecision}
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export interface RunnerRouteEngine {
  /**
   * Returns the route.
   *
   * @param request The request.
   * @returns The route.
   */
  route(request: RouteRequest): RouteHopDecision;
  /**
   * Records the provider outcome.
   *
   * @param providerId The id of the provider.
   * @param success Whether success.
   * @param options The options.
   */
  recordProviderOutcome?(providerId: string, success: boolean, options?: RouteProviderOutcomeOptions): void;
  /**
   * Resets the hop events.
   */
  resetHopEvents?(): void;
  /**
   * Releases the reservation.
   *
   * @param reservationId The id of the reservation.
   */
  releaseReservation?(reservationId: string): void;
  /**
   * Returns the settle reservation.
   *
   * @param reservationId The id of the reservation.
   * @param actualTokens The actual tokens.
   */
  settleReservation?(reservationId: string, actualTokens?: number): void;
  /**
   * The max retry after seconds.
   */
  readonly maxRetryAfterSeconds?: number;
  /**
   * The breaker the router keeps providers out with. The runner stops retrying a provider whose
   * breaker is not closed.
   */
  readonly circuitBreaker?: { getState(modelOrDeploymentId: string, nowMs?: number): string } | null;
}

/**
 * The model the runner calls for one routed provider: an `AIProvider` seen through the names the
 * model-call pipeline uses.
 *
 * @internal
 * @see {@link SfRunner}
 */
export interface RunnerModel {
  /** The provider's name. */
  provider?: string;
  /** The provider kind, such as `openai`. */
  providerKind?: string;
  /** The model id. */
  modelId?: string;
  /** `true` when the model runs on the customer's own machine or network. */
  isLocalOrOnPrem?: boolean;
  /** Sends a request and waits for the whole answer. */
  complete(request: ModelRequest): ModelTurnOutput | Promise<ModelTurnOutput>;
  /** Sends a request and passes the answer to `handlers` as it arrives. */
  streamTurn?(request: ModelRequest, handlers: ModelStreamHandler): ModelTurnOutput | Promise<ModelTurnOutput>;
}

/**
 * Finds the model for a provider, when the router has chosen one.
 *
 * @internal
 * @see {@link RouteHopDecision}
 * @see {@link SfRunner}
 */
export type RunnerModelResolver = (providerId: string, decision?: RouteHopDecision) => RunnerModel | null | undefined;
