/** Routes a request to a provider in the same process and tracks tenant budgets. */
import { randomUuid, sha256Bytes } from "@syncfusion/ai-contract";
import type { RouteBudgetReservationResult, RouteBudgetReserveOptions, RouteConnectorProviderDescriptor, RouteConnectorSource, RouteDecision, RouteFromConnectorOptions, RoutePolicyTier, RouteProvider, RouteProviderOutcomeOptions, RouteRequest, RouteTenantBudget } from "./route-types.js";
import { RouteMemoryCircuitBreaker } from "./route-memory-circuit-breaker.js";
import { RoutePriorityAffinityEngine } from "./route-priority-affinity-engine.js";
import { RouteLatencyRecord } from "./route-latency-record.js";

const TIER_FOR_TASK: Record<string, RoutePolicyTier> = {
  chat: "balanced",
  summarize: "fast",
  rewrite: "fast",
  autocomplete: "fast",
  structured_extract: "balanced",
  tool_planning: "reasoning",
  code_or_formula: "reasoning",
};

const BUDGET_STATE_SYMBOL = Symbol.for("sf.ai.router.budgetState");

/**
 * The budget reservation.
 *
 * @see {@link SfRunner}
 */
export interface BudgetReservation {
  /**
   * The tokens.
   */
  tokens: number;
  /**
   * The cost usd.
   */
  costUsd: number;
  /**
   * The expires at, in milliseconds.
   */
  expiresAtMs: number;
}

/**
 * The reservation state the router keeps on a budget object.
 *
 * @see {@link SfRunner}
 */
export interface BudgetState {
  /**
   * The committed tokens.
   */
  committedTokens: number;
  /**
   * The reserved tokens.
   */
  reservedTokens: number;
  /**
   * The committed cost usd.
   */
  committedCostUsd: number;
  /**
   * The reserved cost usd.
   */
  reservedCostUsd: number;
  /**
   * The reservation ttl, in milliseconds.
   */
  reservationTtlMs: number;
  /**
   * The reservations.
   */
  reservations: Map<string, BudgetReservation>;
}

type BudgetWithState = RouteTenantBudget & { [BUDGET_STATE_SYMBOL]?: BudgetState };

/**
 * In-process router: quota check, then the sensitive-to-local filter, then the primary
 * and fallback chain.
 * It does no network I/O; it decides which provider a turn goes to and records the failover hops.
 *
 * @example
 * ```ts
 * import { RouteInProcessEngine } from "@syncfusion/ai-core/router";
 *
 * const engine = new RouteInProcessEngine({
 *   providers: [
 *     { providerId: "cloud", modelId: "big-model" },
 *     { providerId: "local", modelId: "small-model", isLocalOrOnPrem: true },
 *   ],
 * });
 *
 * console.log(engine.route({ tenantId: "t1" }).provider.providerId); // cloud
 * const local = engine.route({ tenantId: "t1", requiresLocalModel: true });
 * console.log(local.provider.providerId); // local
 * ```
 *
 * @implements {RouteEngine}
 * @see {@link SfRunner}
 */
export class RouteInProcessEngine {
  /**
   * The reservation ttl, in milliseconds.
   *
   * @see {@link SfRunner}
   */
  readonly reservationTtlMs: number;
  /**
   * Tenant budgets to enforce, or null for no limits.
   *
   * @see {@link SfRunner}
   */
  readonly budgets: Map<string, RouteTenantBudget>;
  /**
   * The circuit breaker, or null when none is used.
   *
   * @see {@link SfRunner}
   */
  readonly circuitBreaker: RouteMemoryCircuitBreaker | null;
  /**
   * Upper limit for a provider's Retry-After value. The minimum is 1.
   *
   * @see {@link SfRunner}
   */
  readonly maxRetryAfterSeconds: number;
  /**
   * The priority and affinity router, or null when none is used.
   *
   * @see {@link SfRunner}
   */
  readonly priorityAffinityRouter: RoutePriorityAffinityEngine | null;
  /**
   * The providers the router can choose from.
   *
   * @see {@link SfRunner}
   */
  readonly providers: RouteProvider[];
  /**
   * Whether a rate-limit cooldown applies only to the tenant that hit it. Default `true`: a
   * request with a tenant id is scoped, one without stays global. Pass `false` for a global
   * cooldown.
   *
   * @see {@link SfRunner}
   */
  readonly isCooldownScopedByTenant: boolean;
  /**
   * How long a budget reservation is held before it expires, in milliseconds: `300000` (5 minutes).
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_RESERVATION_TTL_MS = 300_000;
  /**
   * The longest provider retry delay the router honors, in seconds: `300`. Longer values are cut to
   * this.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_MAX_RETRY_AFTER_SECONDS = 300;

  #latencyByProvider = new Map();
  #procedureSplits = new Map<string, Array<{ version: string; weight: number }>>();
  #reservations = new Map();
  #lastHopEvents: Array<{ providerId: string; errorClass: string; retryAfterSeconds: number | null; statusCode: number | null }> = [];
  #lastRetryAfterMs: number | null = null;

  /**
   * @param {{providers: RouteProvider[], budgets?: RouteTenantBudget[], circuitBreaker?:
   * RouteMemoryCircuitBreaker | null, priorityAffinityRouter?: RoutePriorityAffinityEngine | null,
   * reservationTtlMs?: number, maxRetryAfterSeconds?: number, scopeCooldownByTenant?: boolean}}
   * options
   * @see {@link SfRunner}
   */
  constructor(options: {providers: RouteProvider[], budgets?: RouteTenantBudget[], circuitBreaker?: RouteMemoryCircuitBreaker | null, priorityAffinityRouter?: RoutePriorityAffinityEngine | null, reservationTtlMs?: number, maxRetryAfterSeconds?: number, isCooldownScopedByTenant?: boolean}) {
    this.providers = options.providers;
    this.circuitBreaker = options.circuitBreaker ?? null;
    this.priorityAffinityRouter = options.priorityAffinityRouter ?? null;
    this.reservationTtlMs = Math.max(1, Number(options.reservationTtlMs ?? RouteInProcessEngine.DEFAULT_RESERVATION_TTL_MS));
    this.maxRetryAfterSeconds = Math.max(
      1,
      Number(options.maxRetryAfterSeconds ?? RouteInProcessEngine.DEFAULT_MAX_RETRY_AFTER_SECONDS),
    );
    this.isCooldownScopedByTenant = options.isCooldownScopedByTenant ?? true;
    this.budgets = new Map();
    for (const budget of options.budgets ?? []) {
      this.registerBudget(budget);
    }
  }

  /**
   * The retry delay, in milliseconds, that the last failing provider asked for, or `null` when it
   * did not ask.
   *
   * @type {number | null}
   * @see {@link SfRunner}
   */
  get lastRetryAfterMs() {
    return this.#lastRetryAfterMs;
  }

  /**
   * A copy of the failures recorded since the last reset, one entry for each provider that failed
   * over.
   *
   * @type {Array<{providerId: string, errorClass: string, retryAfterSeconds: number | null,
   * statusCode: number | null}>}
   * @see {@link SfRunner}
   */
  get lastHopEvents() {
    return this.#lastHopEvents.map((e) => ({ ...e }));
  }

  /**
   * Forgets the recorded failures and retry delay. Call it at the start of each model call.
   *
   * @see {@link SfRunner}
   */
  resetHopEvents() {
    this.#lastHopEvents = [];
    this.#lastRetryAfterMs = null;
  }

  /**
   * Tells the router how a provider call went, so it can avoid unhealthy providers.
   *
   * A success closes the provider's circuit breaker. A failure is logged as a hop, counts toward
   * opening
   * the breaker, and (when it trips the breaker) puts the provider on cooldown for the retry delay
   * or a
   * default of 60 seconds.
   *
   * @param {string} providerId The provider that was called.
   * @param {boolean} success Whether the call worked.
   * @param {object} [details]
   * @param {string | null} [details.errorClass] The kind of error, for example `RateLimited`.
   * @param {number | null} [details.statusCode] The HTTP status, when there was one.
   * @param {number | null} [details.retryAfterSeconds] The delay the provider asked for.
   * @param {string | null} [details.tenantId] The tenant, used when `scopeCooldownByTenant` is on,
   * so one tenant's rate limit does not block the others.
   * @param {number} [details.nowMs] The current time in milliseconds.
   * @param {boolean} [details.shouldTripCircuitBreaker=true] Whether this failure counts toward the
   * breaker.
   * @see {@link SfRunner}
   */
  recordProviderOutcome(
    providerId: string,
    success: boolean,
    {
      errorClass = null,
      statusCode = null,
      retryAfterSeconds = null,
      tenantId = null,
      nowMs = Date.now(),
      shouldTripCircuitBreaker: shouldTripCircuitBreaker = true,
    }: RouteProviderOutcomeOptions = {},
  ) {
    if (!providerId) return;

    const isTenantScopedRateLimit =
      !success &&
      this.isCooldownScopedByTenant &&
      Boolean(tenantId) &&
      (statusCode === 429 || String(errorClass ?? "").toLowerCase() === "ratelimited");
    const breakerKey = isTenantScopedRateLimit ? `${tenantId}:${providerId}` : providerId;

    if (success) {
      this.circuitBreaker?.record(providerId, true, nowMs, true);
      if (this.isCooldownScopedByTenant && tenantId) {
        this.circuitBreaker?.record(`${tenantId}:${providerId}`, true, nowMs, true);
      }
      return;
    }

    const cappedRetryAfter =
      retryAfterSeconds !== null && retryAfterSeconds !== undefined && Number(retryAfterSeconds) > 0
        ? Math.min(Math.max(1, Math.floor(Number(retryAfterSeconds))), this.maxRetryAfterSeconds)
        : null;
    if (cappedRetryAfter !== null) {
      this.#lastRetryAfterMs = cappedRetryAfter * 1000;
    }

    this.#lastHopEvents.push({
      providerId,
      errorClass: errorClass || "ModelError",
      retryAfterSeconds: cappedRetryAfter,
      statusCode: statusCode ?? null,
    });

    this.circuitBreaker?.record(breakerKey, false, nowMs, shouldTripCircuitBreaker);
    if (shouldTripCircuitBreaker && this.priorityAffinityRouter) {
      const cooldownMs =
        cappedRetryAfter !== null ? cappedRetryAfter * 1000 : RoutePriorityAffinityEngine.DEFAULT_COOLDOWN_MS;
      this.priorityAffinityRouter.markCooldown(breakerKey, statusCode ?? 503, nowMs, cooldownMs);
    }
  }

  /**
   * Adds the bookkeeping a budget needs for reservations, and returns it.
   *
   * After this call the budget's `tokensUsed` and `costUsedUsd` include tokens and cost that are
   * reserved but not yet settled, so two requests at the same time cannot both spend the last
   * tokens.
   *
   * @param {object} budget A tenant budget with `tokenLimit` and optionally `costLimitUsd`.
   * @param {number} [defaultTtlMs] How long a reservation is held when the budget does not say.
   * @returns {object | null} The budget's state, or `null` when `budget` is not an object.
   * @see {@link SfRunner}
   */
  static ensureBudgetState(
    budget: RouteTenantBudget | null | undefined,
    defaultTtlMs = RouteInProcessEngine.DEFAULT_RESERVATION_TTL_MS,
  ): BudgetState | null {
    if (!budget || typeof budget !== "object") return null;
    const existing = (budget as BudgetWithState)[BUDGET_STATE_SYMBOL];
    if (existing) return existing;

    const initialTokens = Number(budget.tokensUsed ?? 0);
    const initialCost = Number(budget.costUsedUsd ?? 0);
    const ttlMs = Math.max(1, Number(budget.reservationTtlMs ?? defaultTtlMs));
    const state: BudgetState = {
      committedTokens: Number.isFinite(initialTokens) ? initialTokens : 0,
      reservedTokens: 0,
      committedCostUsd: Number.isFinite(initialCost) ? initialCost : 0,
      reservedCostUsd: 0,
      reservationTtlMs: ttlMs,
      reservations: new Map(),
    };

    Object.defineProperty(budget, BUDGET_STATE_SYMBOL, {
      value: state,
      enumerable: false,
      configurable: false,
      writable: false,
    });

    Object.defineProperty(budget, "tokensUsed", {
      enumerable: true,
      configurable: true,
      get() {
        return state.committedTokens + state.reservedTokens;
      },
      set(v) {
        const parsed = Number(v ?? 0);
        state.committedTokens = Number.isFinite(parsed) ? parsed : 0;
      },
    });

    Object.defineProperty(budget, "costUsedUsd", {
      enumerable: true,
      configurable: true,
      get() {
        return Number((state.committedCostUsd + state.reservedCostUsd).toFixed(12));
      },
      set(v) {
        const parsed = Number(v ?? 0);
        state.committedCostUsd = Number.isFinite(parsed) ? parsed : 0;
      },
    });

    Object.defineProperty(budget, "committedTokensUsed", {
      enumerable: false,
      configurable: true,
      get() {
        return state.committedTokens;
      },
    });

    Object.defineProperty(budget, "reservedTokens", {
      enumerable: false,
      configurable: true,
      get() {
        return state.reservedTokens;
      },
    });

    Object.defineProperty(budget, "committedCostUsedUsd", {
      enumerable: false,
      configurable: true,
      get() {
        return state.committedCostUsd;
      },
    });

    Object.defineProperty(budget, "reservedCostUsd", {
      enumerable: false,
      configurable: true,
      get() {
        return state.reservedCostUsd;
      },
    });

    if (typeof budget.canReserve !== "function") {
      Object.defineProperty(budget, "canReserve", {
        enumerable: false,
        configurable: true,
        value: (tokens = 0, costUsd = 0, nowMs = Date.now()) =>
          RouteInProcessEngine.canReserveBudget(budget, tokens, costUsd, nowMs),
      });
    }
    if (typeof budget.tryReserve !== "function") {
      Object.defineProperty(budget, "tryReserve", {
        enumerable: false,
        configurable: true,
        value: (tokens = 0, costUsd = 0, opts: RouteBudgetReserveOptions = {}) =>
          RouteInProcessEngine.tryReserveBudget(budget, tokens, costUsd, opts),
      });
    }
    if (typeof budget.settle !== "function") {
      Object.defineProperty(budget, "settle", {
        enumerable: false,
        configurable: true,
        value: (reservationId: string, actualTokens: number | undefined = undefined, actualCostUsd: number | undefined = undefined) =>
          RouteInProcessEngine.settleBudget(budget, reservationId, actualTokens, actualCostUsd),
      });
    }
    if (typeof budget.release !== "function") {
      Object.defineProperty(budget, "release", {
        enumerable: false,
        configurable: true,
        value: (reservationId: string) => RouteInProcessEngine.releaseBudget(budget, reservationId),
      });
    }
    if (typeof budget.sweepExpiredReservations !== "function") {
      Object.defineProperty(budget, "sweepExpiredReservations", {
        enumerable: false,
        configurable: true,
        value: (nowMs = Date.now()) => RouteInProcessEngine.sweepExpiredBudgetReservations(budget, nowMs),
      });
    }

    return state;
  }

  /**
   * Releases the reservations of a budget that have expired.
   *
   * @param {object} budget The budget to clean up.
   * @param {number} [nowMs] The current time in milliseconds.
   * @returns {number} How many reservations were released.
   * @see {@link SfRunner}
   */
  static sweepExpiredBudgetReservations(budget: RouteTenantBudget, nowMs = Date.now()) {
    const state = RouteInProcessEngine.ensureBudgetState(budget);
    if (!state || state.reservations.size === 0) return 0;
    let swept = 0;
    for (const [resvId, entry] of state.reservations.entries()) {
      if (entry.expiresAtMs <= nowMs) {
        state.reservations.delete(resvId);
        state.reservedTokens -= entry.tokens;
        state.reservedCostUsd = Number((state.reservedCostUsd - entry.costUsd).toFixed(12));
        swept += 1;
      }
    }
    return swept;
  }

  /**
   * Checks whether a request would fit in a budget, without reserving anything.
   *
   * @param {object} budget The budget to check.
   * @param {number} [tokens=0] The tokens the request needs.
   * @param {number} [costUsd=0] The cost of the request in US dollars.
   * @param {number} [nowMs] The current time in milliseconds.
   * @returns {boolean} `true` when both the token limit and the cost limit still have room.
   * @see {@link SfRunner}
   */
  static canReserveBudget(budget: RouteTenantBudget, tokens = 0, costUsd = 0, nowMs = Date.now()) {
    const state = RouteInProcessEngine.ensureBudgetState(budget);
    if (!state) return false;
    RouteInProcessEngine.sweepExpiredBudgetReservations(budget, nowMs);
    const reqTokens = Math.max(0, Number(tokens ?? 0));
    const reqCost = Math.max(0, Number(costUsd ?? 0));
    const tokenExceeded = state.committedTokens + state.reservedTokens + reqTokens > budget.tokenLimit;
    const costExceeded =
      budget.costLimitUsd !== undefined &&
      budget.costLimitUsd !== null &&
      state.committedCostUsd + state.reservedCostUsd + reqCost > budget.costLimitUsd;
    return !tokenExceeded && !costExceeded;
  }

  /**
   * Reserves tokens and cost in a budget for a request that is about to run.
   *
   * @param {object} budget The budget to reserve from.
   * @param {number} [tokens=0] The tokens to reserve.
   * @param {number} [costUsd=0] The cost to reserve in US dollars.
   * @param {object} [options]
   * @param {string} [options.reservationId] An id for the reservation. One is created when it is
   * left out.
   * @param {number} [options.nowMs] The current time in milliseconds.
   * @param {number} [options.ttlMs] How long the reservation is held.
   * @returns {{allowed: boolean, reservationId: string | null}} `allowed` is `false` when the
   * budget has no room.
   * @see {@link SfRunner}
   */
  static tryReserveBudget(budget: RouteTenantBudget, tokens = 0, costUsd = 0, options: RouteBudgetReserveOptions = {}): RouteBudgetReservationResult {
    const state = RouteInProcessEngine.ensureBudgetState(budget);
    if (!state) return { isAllowed: false, id: null };
    const nowMs = options.nowMs ?? Date.now();
    const ttlMs = Math.max(1, Number(options.ttlMs ?? state.reservationTtlMs));
    RouteInProcessEngine.sweepExpiredBudgetReservations(budget, nowMs);

    const reqTokens = Math.max(0, Number(tokens ?? 0));
    const reqCost = Math.max(0, Number(costUsd ?? 0));
    const tokenExceeded = state.committedTokens + state.reservedTokens + reqTokens > budget.tokenLimit;
    const costExceeded =
      budget.costLimitUsd !== undefined &&
      budget.costLimitUsd !== null &&
      state.committedCostUsd + state.reservedCostUsd + reqCost > budget.costLimitUsd;
    if (tokenExceeded || costExceeded) {
      return { isAllowed: false, id: null };
    }

    const reservationId = options.reservationId ?? randomUuid().replace(/-/g, "");
    const prev = state.reservations.get(reservationId);
    if (prev) {
      state.reservedTokens -= prev.tokens;
      state.reservedCostUsd = Number((state.reservedCostUsd - prev.costUsd).toFixed(12));
    }
    state.reservedTokens += reqTokens;
    state.reservedCostUsd = Number((state.reservedCostUsd + reqCost).toFixed(12));
    state.reservations.set(reservationId, {
      tokens: reqTokens,
      costUsd: reqCost,
      expiresAtMs: nowMs + ttlMs,
    });
    return { isAllowed: true, id: reservationId };
  }

  /**
   * Turns a reservation into real usage once the request has finished.
   *
   * @param {object} budget The budget the reservation belongs to.
   * @param {string} reservationId The reservation to settle.
   * @param {number} [actualTokens] The tokens actually used. The reserved amount is used when it is
   * left out.
   * @param {number} [actualCostUsd] The actual cost in US dollars. The reserved amount is used when
   * it is left out.
   * @returns {boolean} `true` when the budget is still within its limits after settling.
   * @see {@link SfRunner}
   */
  static settleBudget(budget: RouteTenantBudget, reservationId: string, actualTokens: number | undefined = undefined, actualCostUsd: number | undefined = undefined) {
    const state = RouteInProcessEngine.ensureBudgetState(budget);
    if (!state) return true;
    const resv = reservationId ? state.reservations.get(reservationId) : undefined;
    if (!resv) {
      const withinTokens = state.committedTokens + state.reservedTokens <= budget.tokenLimit;
      const withinCost =
        budget.costLimitUsd === undefined ||
        budget.costLimitUsd === null ||
        state.committedCostUsd + state.reservedCostUsd <= budget.costLimitUsd;
      return withinTokens && withinCost;
    }

    state.reservations.delete(reservationId);
    state.reservedTokens -= resv.tokens;
    state.reservedCostUsd = Number((state.reservedCostUsd - resv.costUsd).toFixed(12));

    const settledTokens = Math.max(0, Number(actualTokens !== undefined && actualTokens !== null ? actualTokens : resv.tokens));
    const settledCost = Math.max(0, Number(actualCostUsd !== undefined && actualCostUsd !== null ? actualCostUsd : resv.costUsd));
    state.committedTokens += settledTokens;
    state.committedCostUsd = Number((state.committedCostUsd + settledCost).toFixed(12));

    const withinTokens = state.committedTokens + state.reservedTokens <= budget.tokenLimit;
    const withinCost =
      budget.costLimitUsd === undefined ||
      budget.costLimitUsd === null ||
      state.committedCostUsd + state.reservedCostUsd <= budget.costLimitUsd;
    return withinTokens && withinCost;
  }

  /**
   * Cancels a reservation without recording any usage, for example when the request failed before
   * running.
   *
   * @param {object} budget The budget the reservation belongs to.
   * @param {string} reservationId The reservation to release.
   * @returns {boolean} `true` when the reservation existed.
   * @see {@link SfRunner}
   */
  static releaseBudget(budget: RouteTenantBudget, reservationId: string) {
    const state = RouteInProcessEngine.ensureBudgetState(budget);
    const resv = state && reservationId ? state.reservations.get(reservationId) : undefined;
    if (!state || !resv) return false;
    state.reservations.delete(reservationId);
    state.reservedTokens -= resv.tokens;
    state.reservedCostUsd = Number((state.reservedCostUsd - resv.costUsd).toFixed(12));
    return true;
  }

  /**
   * Builds the lookup key for a budget.
   *
   * The key is `user:<tenant>:<user>:<day>` for a per-user daily budget, `period:<tenant>:<period>`
   * for a
   * billing-period budget, and just the tenant id for a plain tenant budget.
   *
   * @param {string} tenantId The tenant.
   * @param {string} [billingPeriod] The billing period, for example `2026-11`.
   * @param {string} [userId] The user, for a per-user budget.
   * @param {string} [day] The day, for a per-user budget.
   * @returns {string} The key.
   * @see {@link SfRunner}
   * @internal
   */
  static buildBudgetKey(tenantId: string, billingPeriod: string | undefined = undefined, userId: string | undefined = undefined, day: string | undefined = undefined) {
    if (userId && day) return `user:${tenantId}:${userId}:${day}`;
    if (billingPeriod) return `period:${tenantId}:${billingPeriod}`;
    return tenantId;
  }

  /**
   * Adds a budget that `RouteInProcessEngine#route` checks before it allows a request.
   *
   * @param {{tenantId: string, tokenLimit: number, tokensUsed?: number, costLimitUsd?: number,
   * billingPeriod?: string, userId?: string, day?: string}} budget The budget.
   * @see {@link SfRunner}
   */
  registerBudget(budget: RouteTenantBudget) {
    RouteInProcessEngine.ensureBudgetState(budget, this.reservationTtlMs);
    const key = RouteInProcessEngine.buildBudgetKey(budget.tenantId, budget.billingPeriod, budget.userId, budget.day);
    this.budgets.set(key, budget);
  }

  /**
   * Releases expired reservations in every registered budget.
   *
   * @param {number} [nowMs] The current time in milliseconds.
   * @returns {number} How many reservations were released.
   * @see {@link SfRunner}
   * @internal
   */
  sweepExpiredReservations(nowMs = Date.now()) {
    let swept = 0;
    const seen = new Set();
    for (const budget of this.budgets.values()) {
      if (seen.has(budget)) continue;
      seen.add(budget);
      swept += RouteInProcessEngine.sweepExpiredBudgetReservations(budget, nowMs);
    }
    return swept;
  }

  /**
   * Settles the reservation made by an allowed route decision, with the real token count and cost.
   *
   * @param {string} reservationId The `reservationId` of the route decision.
   * @param {number} [actualTokens] The tokens actually used.
   * @param {number} [actualCostUsd] The actual cost in US dollars.
   * @see {@link SfRunner}
   */
  settleReservation(reservationId: string, actualTokens: number | undefined = undefined, actualCostUsd: number | undefined = undefined) {
    if (!reservationId || !this.#reservations.has(reservationId)) return;
    const budgets = this.#reservations.get(reservationId);
    this.#reservations.delete(reservationId);
    for (const budget of budgets) {
      RouteInProcessEngine.settleBudget(budget, reservationId, actualTokens, actualCostUsd);
    }
  }

  /**
   * Cancels the reservation made by a route decision, for example when the call was never made.
   *
   * @param {string} reservationId The `reservationId` of the route decision.
   * @see {@link SfRunner}
   */
  releaseReservation(reservationId: string) {
    if (!reservationId || !this.#reservations.has(reservationId)) return;
    const budgets = this.#reservations.get(reservationId);
    this.#reservations.delete(reservationId);
    for (const budget of budgets) {
      RouteInProcessEngine.releaseBudget(budget, reservationId);
    }
  }

  /**
   * Records how long a provider took, to keep a running average of its speed.
   *
   * @param {string} providerId The provider.
   * @param {number} elapsedMs How long the call took, in milliseconds.
   * @see {@link SfRunner}
   */
  recordProviderLatency(providerId: string, elapsedMs: number) {
    let ewma = this.#latencyByProvider.get(providerId);
    if (!ewma) {
      ewma = new RouteLatencyRecord();
      this.#latencyByProvider.set(providerId, ewma);
    }
    ewma.observe(elapsedMs);
  }

  /**
   * Returns the running average response time of a provider.
   *
   * @param {string} providerId The provider.
   * @returns {number | null} The average in milliseconds, or `null` when nothing was recorded.
   * @see {@link SfRunner}
   */
  getProviderLatencyEwma(providerId: string) {
    return this.#latencyByProvider.get(providerId)?.valueMs ?? null;
  }

  /**
   * Splits traffic for a procedure between versions, for gradual roll-outs and A/B tests.
   *
   * @param {string} procedureId The procedure.
   * @param {Array<{version: string, weight: number}>} [variants] The versions and their relative
   * weights. Entries with no weight are ignored.
   * @throws {Error} When `procedureId` is empty or no variant has a weight above zero.
   * @see {@link SfRunner}
   */
  registerProcedureTrafficSplit(procedureId: string, variants: Array<{version: string, weight: number}> = []) {
    if (!procedureId || !String(procedureId).trim()) {
      throw new Error("procedureId is required.");
    }
    const valid = variants.filter((v) => (v.weight ?? 0) > 0);
    if (valid.length === 0) {
      throw new Error("At least one procedure variant with weight > 0 is required.");
    }
    this.#procedureSplits.set(procedureId, valid.map((v) => ({ version: v.version, weight: v.weight })));
  }

  /**
   * Chooses a procedure version for a request.
   *
   * The choice is based on a hash of the procedure id and the routing key, so the same key always
   * gets
   * the same version.
   *
   * @param {string} procedureId The procedure.
   * @param {string} routingKey A stable value for the caller, such as a user or session id.
   * @returns {string} The chosen version, or `"1.0.0"` when no split is registered.
   * @see {@link SfRunner}
   */
  selectProcedureVariant(procedureId: string, routingKey: string) {
    const variants = this.#procedureSplits.get(procedureId);
    if (!variants || variants.length === 0) return "1.0.0";
    const totalWeight = variants.reduce((acc, v) => acc + v.weight, 0);
    const hash = sha256Bytes(new TextEncoder().encode(`${procedureId}:${routingKey}`));
    const bucket = new DataView(hash.buffer, hash.byteOffset, hash.byteLength).getUint32(0, true) % totalWeight;
    let cumulative = 0;
    for (const v of variants) {
      cumulative += v.weight;
      if (bucket < cumulative) return v.version;
    }
    return variants[variants.length - 1].version;
  }

  /**
   * Builds a router from the providers registered on a connector.
   *
   * @param {object} connector An `SfProviders`, or an object with a `providers` map.
   * @param {object} [options]
   * @param {(registration: object) => object} [options.mapProvider] Converts a registration to a
   * router provider yourself.
   * @param {object[]} [options.budgets] Tenant budgets to enforce.
   * @param {RouteMemoryCircuitBreaker} [options.circuitBreaker] A breaker that keeps unhealthy
   * providers out.
   * @returns {RouteInProcessEngine} The router.
   *
   * @example
   * ```js
   * const router = RouteInProcessEngine.fromConnector(ai, { budgets: [{ tenantId: "acme",
   *   tokenLimit: 1_000_000 }] });
   * ```
   * @see {@link SfRunner}
   */
  static fromConnector(connector: RouteConnectorSource | null | undefined, options: RouteFromConnectorOptions = {}) {
    const rawList: RouteConnectorProviderDescriptor[] =
      typeof connector?.listProviders === "function"
        ? connector.listProviders()
        : Object.entries(connector?.providers ?? {}).map(([name, reg]) => ({ ...reg, name }));
    const providers = rawList.map((reg): RouteProvider => {
      if (typeof options.mapProvider === "function") return options.mapProvider(reg);
      const kind = String(reg.providerKind ?? "custom").toLowerCase();
      const isLocal = Boolean(reg.isLocalOrOnPrem) || kind === "ollama" || kind === "foundry-local" || kind === "on-device";
      return {
        providerId: reg.name ?? reg.providerId,
        modelId: reg.modelId,
        providerKind: kind,
        isLocalOrOnPrem: isLocal,
        healthy: reg.healthy ?? true,
        ...(reg.tiers ? { tiers: reg.tiers } : {}),
        ...(reg.taskKinds ? { taskKinds: reg.taskKinds } : {}),
        ...(reg.fails ? { fails: reg.fails } : {}),
      };
    });
    return new RouteInProcessEngine({
      providers,
      budgets: options.budgets ?? [],
      circuitBreaker: options.circuitBreaker ?? null,
    });
  }

  /**
   * Decides which provider a model call goes to.
   *
   * The decision has three steps. First, the quota check: the call is refused (`quota_exceeded`)
   * when
   * a budget has no room. Second, the privacy filter: a turn that must stay local (sensitive data,
   * a guardrail request, or offline) is only offered local providers, and unhealthy providers are
   * skipped. Third, the first eligible provider is chosen, and providers that failed are skipped
   * and
   * counted as hops. When nothing is left, the call is refused (`policy_blocked`) and is never sent
   * to a cloud provider by mistake.
   *
   * @param {import("./route-types.js").RouteRequest} request The call to route.
   * @returns {import("./route-types.js").RouteDecision & {reservationId?: string}} The decision. An
   * allowed decision
   * holds the chosen provider and, when budgets apply, a `reservationId` that you settle or
   * release.
   *   The decision also has a `release()` method that cancels the reservation.
   *
   * @example
   * ```js
   * const decision = router.route({ tenantId: "acme", taskKind: "summarize", promptTokens: 1200 });
   * if (decision.allowed) console.log(decision.provider.providerId);
   * ```
   * @see {@link SfRunner}
   */
  route(request: RouteRequest): RouteDecision {
    const policyTier = request.policyTier ?? TIER_FOR_TASK[request.taskKind ?? "chat"];
    const localOnly = Boolean(request.requiresLocalModel || request.shouldForceRouteToLocalModel || request.isOffline);
    const reason = request.isOffline ? "offline-to-local" : localOnly ? "sensitive-to-local" : "policy";
    const effectiveNowMs = request.nowMs ?? Date.now();

    // 1. Quota gate: check flat tenant budget, (tenantId, billingPeriod), and (tenantId,
    // userId, day) in canonical key order.
    const matchedEntries: Array<[string, RouteTenantBudget]> = [];
    const tenantBudget = this.budgets.get(request.tenantId);
    if (tenantBudget) {
      matchedEntries.push([request.tenantId, tenantBudget]);
    }
    if (request.billingPeriod) {
      const periodKey = RouteInProcessEngine.buildBudgetKey(request.tenantId, request.billingPeriod);
      const periodBudget = this.budgets.get(periodKey);
      if (periodBudget) matchedEntries.push([periodKey, periodBudget]);
    }
    if (request.userId && request.day) {
      const userDayKey = RouteInProcessEngine.buildBudgetKey(request.tenantId, undefined, request.userId, request.day);
      const userDayBudget = this.budgets.get(userDayKey);
      if (userDayBudget) matchedEntries.push([userDayKey, userDayBudget]);
    }
    matchedEntries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const matchedBudgets = [...new Set(matchedEntries.map(([, b]) => b))];

    const promptTokens = request.promptTokens ?? 0;
    const estimatedCostUsd = request.estimatedCostUsd ?? 0;
    for (const budget of matchedBudgets) {
      if (!RouteInProcessEngine.canReserveBudget(budget, promptTokens, estimatedCostUsd, effectiveNowMs)) {
        return { isAllowed: false, failureReason: "quota_exceeded", fallbackHops: 0, policyTier, isLocalOnly: localOnly, reason: "quota" };
      }
    }

    // 2. Sensitivity gate: never offer a cloud endpoint to a turn that must stay local.
    const isProviderCoolingDownOrOpen = (providerId: string) => {
      if (this.circuitBreaker) {
        if (this.circuitBreaker.getState(providerId, request.nowMs) === "Open") return true;
        if (
          this.isCooldownScopedByTenant &&
          request.tenantId &&
          this.circuitBreaker.getState(`${request.tenantId}:${providerId}`, request.nowMs) === "Open"
        ) {
          return true;
        }
      }
      if (this.priorityAffinityRouter) {
        if (this.priorityAffinityRouter.isInCooldown(providerId, request.nowMs)) return true;
        if (
          this.isCooldownScopedByTenant &&
          request.tenantId &&
          this.priorityAffinityRouter.isInCooldown(`${request.tenantId}:${providerId}`, request.nowMs)
        ) {
          return true;
        }
      }
      return false;
    };

    const eligible = this.providers.filter(
      (provider) =>
        (provider.healthy ?? true) &&
        !isProviderCoolingDownOrOpen(provider.providerId) &&
        (!localOnly || provider.isLocalOrOnPrem === true) &&
        (!provider.tiers?.length || provider.tiers.includes(policyTier)) &&
        (!provider.taskKinds?.length || provider.taskKinds.includes(request.taskKind ?? "chat")),
    );
    const initialHops = Math.max(0, Number(request.initialFallbackHops ?? 0));
    if (eligible.length === 0) {
      return { isAllowed: false, failureReason: "policy_blocked", fallbackHops: initialHops, policyTier, isLocalOnly: localOnly, reason };
    }

    // 3. Primary plus fallback chain: a provider that fails with 429, 5xx or timeout hands
    // over to the next.
    const excludeSet = request.excludeProviders ? new Set(request.excludeProviders) : null;
    let hops = initialHops;
    for (const provider of eligible) {
      if (excludeSet && excludeSet.has(provider.providerId)) {
        continue;
      }
      if (provider.fails) {
        this.circuitBreaker?.record(provider.providerId, false, request.nowMs);
        hops += 1;
        continue;
      }
      this.circuitBreaker?.record(provider.providerId, true, request.nowMs);
      let reservationId = null;
      if (matchedBudgets.length > 0) {
        reservationId = randomUuid().replace(/-/g, "");
        for (const budget of matchedBudgets) {
          RouteInProcessEngine.tryReserveBudget(budget, promptTokens, estimatedCostUsd, {
            reservationId,
            nowMs: effectiveNowMs,
            ttlMs: this.reservationTtlMs,
          });
        }
        this.#reservations.set(reservationId, matchedBudgets);
      }
      const decision = {
        isAllowed: true,
        provider,
        fallbackHops: hops,
        policyTier,
        isLocalOnly: localOnly,
        reason,
        ...(reservationId ? { reservationId } : {}),
      };
      const releaseFn = () => {
        if (reservationId) this.releaseReservation(reservationId);
      };
      Object.defineProperty(decision, "release", {
        enumerable: false,
        configurable: true,
        value: releaseFn,
      });
      if (typeof Symbol.dispose === "symbol") {
        Object.defineProperty(decision, Symbol.dispose, {
          enumerable: false,
          configurable: true,
          value: releaseFn,
        });
      }
      return decision;
    }
    // Every eligible provider failed. A cloud failure must not become a cloud-to-local leak, so
    // this is a block.
    return { isAllowed: false, failureReason: "policy_blocked", fallbackHops: hops, policyTier, isLocalOnly: localOnly, reason: "all-providers-failed" };
  }
}
