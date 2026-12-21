/** Types of the model router: requests, decisions, providers, budgets and options. */
import type { RouteMemoryCircuitBreaker } from "./route-memory-circuit-breaker.js";

/**
 * The kind of task a request is for; the router uses it to pick a provider.
 *
 * @see {@link SfRunner}
 */
export type RouteTaskKind = "chat" | "summarize" | "structured_extract" | "tool_planning" | "code_or_formula";

/**
 * The quality tier a request needs: fast, balanced or reasoning.
 *
 * @see {@link SfRunner}
 */
export type RoutePolicyTier = "fast" | "balanced" | "reasoning";

/**
 * A model provider the router can pick, with its tiers, task kinds, health and whether it runs
 * locally.
 *
 * @see {@link SfRunner}
 */
export interface RouteProvider {
  /**
   * Provider identifier.
   */
  providerId: string;
  /**
   * Model identifier.
   */
  modelId: string;
  /**
   * true when the model runs on the device or on premises.
   */
  isLocalOrOnPrem?: boolean;
  /**
   * default true
   */
  healthy?: boolean;
  /**
   * tiers this provider serves; none listed means every tier
   */
  tiers?: RoutePolicyTier[];
  /**
   * task kinds this provider serves; none listed means every kind
   */
  taskKinds?: RouteTaskKind[];
  /**
   * scripted failure for a provider that errors on this call
   */
  fails?: "429" | "5xx" | "timeout";
  /**
   * The kind of provider, as {@link RouteInProcessEngine.fromConnector} records it.
   */
  providerKind?: string;
}

/**
 * A model that `RouteInProcessEngine.rank` can order. A model with no data for the goal is left
 * out.
 *
 * @see {@link SfRunner}
 */
export interface RouteModelCandidate {
  /**
   * The id.
   */
  id: string;
  /**
   * Provider name.
   */
  provider: string;
  /**
   * Price in US dollars per million input tokens, or null.
   */
  inputPricePerMTok?: number | null;
  /**
   * Where the price came from, such as catalog.
   */
  inputPriceSource?: string;
  /**
   * Price in US dollars per million output tokens, or null.
   */
  outputPricePerMTok?: number | null;
  /**
   * The latency ewma, in milliseconds.
   */
  latencyEwmaMs?: number | null;
  /**
   * Number of latency measurements behind the average.
   */
  latencySampleCount?: number;
  /**
   * Quality rating from 0 to 10, or null.
   */
  qualityScore?: number | null;
  /**
   * Where the rating came from, such as catalog.
   */
  qualityScoreSource?: string;
}

/**
 * A tenant's budget. When it is registered, the router keeps reservation state on it and adds the
 * helper
 * methods and the read-only counters below.
 *
 * @see {@link SfRunner}
 */
export interface RouteTenantBudget {
  /**
   * The tenant identifier.
   */
  tenantId: string;
  /**
   * The maximum tokens for the period.
   */
  tokenLimit: number;
  /**
   * Gets or sets the tokens used. The getter includes reserved tokens; the setter sets the
   * committed amount.
   */
  tokensUsed?: number;
  /**
   * The maximum cost in US dollars, or null when there is no cost limit.
   */
  costLimitUsd?: number | null;
  /**
   * Gets or sets the cost used in US dollars. The getter includes reserved cost; the setter sets
   * the committed amount.
   */
  costUsedUsd?: number;
  /**
   * How long a reservation lives, in milliseconds.
   */
  reservationTtlMs?: number;
  /**
   * The billing period label, or null.
   */
  billingPeriod?: string;
  /**
   * The user the budget applies to, or null.
   */
  userId?: string;
  /**
   * The day the budget applies to, or null.
   */
  day?: string;
  /**
   * The tokens used by finished calls, not counting reservations.
   */
  readonly committedTokensUsed?: number;
  /**
   * The tokens held by active reservations.
   */
  readonly reservedTokens?: number;
  /**
   * The cost used by finished calls, not counting reservations.
   */
  readonly committedCostUsedUsd?: number;
  /**
   * The cost held by active reservations.
   */
  readonly reservedCostUsd?: number;
  /**
   * Checks whether a request fits in the remaining budget, without reserving it.
   *
   * @param tokens Tokens the request needs. Negative values count as 0.
   * @param costUsd Cost the request needs in US dollars. Negative values count as 0.
   * @param nowMs Current time in Unix milliseconds, or null to use the system clock.
   * @returns `true` when it succeeds, otherwise `false`.
   */
  canReserve?(tokens?: number, costUsd?: number, nowMs?: number): boolean;
  /**
   * Reserves budget for a call that is about to start.
   *
   * @param tokens Tokens to reserve. Negative values count as 0.
   * @param costUsd Cost to reserve in US dollars. Negative values count as 0.
   * @param options The options.
   * @returns The try reserve.
   * @internal
   */
  tryReserve?(tokens?: number, costUsd?: number, options?: RouteBudgetReserveOptions): RouteBudgetReservationResult;
  /**
   * Turns a reservation into real usage after the call finishes.
   *
   * @param reservationId The reservation to settle. A null or blank value does nothing.
   * @param actualTokens Tokens the call really used, or null to use the reserved amount.
   * @param actualCostUsd Cost the call really had, or null to use the reserved amount.
   * @returns `true` when it succeeds, otherwise `false`.
   * @internal
   */
  settle?(reservationId: string, actualTokens?: number, actualCostUsd?: number): boolean;
  /**
   * Cancels a reservation and returns its budget.
   *
   * @param reservationId The reservation to release.
   * @returns `true` when it succeeds, otherwise `false`.
   * @internal
   */
  release?(reservationId: string): boolean;
  /**
   * Removes reservations that have expired.
   *
   * @param nowMs Current time in Unix milliseconds, or null to use the system clock.
   * @returns The sweep expired reservations.
   * @internal
   */
  sweepExpiredReservations?(nowMs?: number): number;
}

/**
 * The values accepted when a budget reservation is made.
 *
 * @see {@link SfRunner}
 */
export interface RouteBudgetReserveOptions {
  /**
   * The now, in milliseconds. Default: none.
   */
  nowMs?: number;
  /**
   * The ttl, in milliseconds. Default: none.
   */
  ttlMs?: number;
  /**
   * The id of the reservation. Default: none.
   */
  reservationId?: string;
}

/**
 * The outcome of a budget reservation.
 *
 * @see {@link SfRunner}
 */
export interface RouteBudgetReservationResult {
  /**
   * Whether allowed.
   */
  isAllowed: boolean;
  /**
   * The id.
   */
  id: string | null;
}

/**
 * The values accepted by `RouteInProcessEngine#recordProviderOutcome`.
 *
 * @see {@link SfRunner}
 */
export interface RouteProviderOutcomeOptions {
  /**
   * The error class. Default: `""`.
   */
  errorClass?: string | null;
  /**
   * The status code. Default: none.
   */
  statusCode?: number | null;
  /**
   * The retry after seconds. Default: none.
   */
  retryAfterSeconds?: number | null;
  /**
   * The id of the tenant. Default: none.
   */
  tenantId?: string | null;
  /**
   * The now, in milliseconds. Default: none.
   */
  nowMs?: number;
  /**
   * Whether trip circuit breaker. Default: none.
   */
  shouldTripCircuitBreaker?: boolean;
}

/**
 * A provider as a connector registers it, as far as `RouteInProcessEngine.fromConnector` reads it.
 *
 * @see {@link SfRunner}
 */
export type RouteConnectorProviderDescriptor = {
  modelId: string;
  providerKind?: string;
  isLocalOrOnPrem?: boolean;
  healthy?: boolean;
  tiers?: RoutePolicyTier[];
  taskKinds?: RouteTaskKind[];
  fails?: RouteProvider["fails"];
} & ({ name: string; providerId?: string } | { name?: undefined; providerId: string });

/**
 * The part of a connector that `RouteInProcessEngine.fromConnector` reads.
 *
 * @see {@link SfRunner}
 */
export interface RouteConnectorSource {
  /**
   * Returns the list providers.
   *
   * @returns The list providers, in order.
   */
  listProviders?(): RouteConnectorProviderDescriptor[];
  /**
   * The providers.
   */
  providers?: Record<string, Omit<RouteConnectorProviderDescriptor, "name">>;
}

/**
 * The values accepted by `RoutePriorityAffinityEngine#selectDeployment`.
 *
 * @see {@link SfRunner}
 */
export interface RouteSelectDeploymentOptions {
  /**
   * The id of the session. Default: none.
   */
  sessionId?: string | null;
  /**
   * The now, in milliseconds. Default: none.
   */
  nowMs?: number;
  /**
   * The random sample zero to one. Default: none.
   */
  randomSampleZeroToOne?: number | null;
  /**
   * The exclude deployments. Default: none.
   */
  excludeDeployments?: Iterable<string> | null;
}

/**
 * A model response as `RouteResponseValidator.validate` checks it.
 *
 * @see {@link SfRunner}
 */
export interface RouteResponseValidationInput {
  /**
   * The content. Default: `""`.
   */
  content?: string | null;
  /**
   * The tool calls json. Default: none.
   */
  toolCallsJson?: string | null;
  /**
   * The finish reason. Default: `""`.
   */
  finishReason?: string | null;
  /**
   * The max tokens. Default: none.
   */
  maxTokens?: number | null;
  /**
   * The completion tokens. Default: none.
   */
  completionTokens?: number | null;
  /**
   * Whether json required. Default: none.
   */
  isJsonRequired?: boolean;
  /**
   * The required json properties. Default: none.
   */
  requiredJsonProperties?: string[] | null;
}

/**
 * The values accepted by `RouteInProcessEngine.fromConnector`.
 *
 * @see {@link SfRunner}
 */
export interface RouteFromConnectorOptions {
  /**
   * The callback for map provider. Default: none.
   */
  mapProvider?: (registration: RouteConnectorProviderDescriptor) => RouteProvider;
  /**
   * The budgets. Default: `[]`.
   */
  budgets?: RouteTenantBudget[];
  /**
   * The circuit breaker. Default: none.
   */
  circuitBreaker?: RouteMemoryCircuitBreaker | null;
}

/**
 * What the router needs to choose a provider: tenant, task kind, tier, token estimate and privacy
 * flags.
 *
 * @see {@link SfRunner}
 */
export interface RouteRequest {
  /**
   * Tenant making the request.
   */
  tenantId: string;
  /**
   * Kind of work, or null.
   */
  taskKind?: RouteTaskKind;
  /**
   * Speed and quality level, or null.
   */
  policyTier?: RoutePolicyTier;
  /**
   * Estimated prompt tokens.
   */
  promptTokens?: number;
  /**
   * A ConfidentialLocalOnly item is in the prompt
   */
  requiresLocalModel?: boolean;
  /**
   * Guardrails flagged the turn for local routing
   */
  shouldForceRouteToLocalModel?: boolean;
  /**
   * true when the device is offline.
   */
  isOffline?: boolean;
  /**
   * Current time in Unix milliseconds, or null to use the system clock.
   */
  nowMs?: number;
  /**
   * Billing period label, or null.
   */
  billingPeriod?: string;
  /**
   * User making the request, or null.
   */
  userId?: string;
  /**
   * Day label, or null.
   */
  day?: string;
  /**
   * Estimated cost in US dollars.
   */
  estimatedCostUsd?: number;
  /**
   * Fallbacks already used. Not serialized.
   */
  initialFallbackHops?: number;
  /**
   * The exclude providers.
   */
  excludeProviders?: Iterable<string>;
}

/**
 * The router's answer: whether the request is allowed, which provider, how many fallbacks and why.
 *
 * @see {@link SfRunner}
 */
export interface RouteDecision {
  /**
   * true when a provider was chosen.
   */
  isAllowed: boolean;
  /**
   * The failure reason.
   */
  failureReason?: "policy_blocked" | "quota_exceeded";
  /**
   * The chosen provider, or null when refused.
   */
  provider?: RouteProvider;
  /**
   * How many fallback providers were tried.
   */
  fallbackHops: number;
  /**
   * The tier that was used.
   */
  policyTier: RoutePolicyTier;
  /**
   * true when only local providers were allowed.
   */
  isLocalOnly: boolean;
  /**
   * Short explanation of the decision.
   */
  reason: string;
}

/**
 * The route engine.
 *
 * @see {@link SfRunner}
 */
export interface RouteEngine {
  /**
   * Returns the route.
   *
   * @param request The request.
   * @returns The route.
   */
  route(request: RouteRequest): RouteDecision;
}
