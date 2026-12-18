/** Records budget reservations for routed calls. */
import { RouteInProcessEngine } from "./route-in-process-engine.js";

/**
 * Keeps track of reserved and spent tokens and cost for named budgets, with explicit reserve,
 * release
 * and reconcile steps.
 *
 * Reserve before a call so concurrent calls cannot overspend, then release the reservation when the
 * call
 * never happened, or reconcile it with the real usage when it finished.
 *
 * @example
 * ```js
 * const ledger = new RouteBudgetReservationLedger();
 * ledger.registerBudget({ tenantId: "acme", tokenLimit: 10_000 });
 * const reservation = ledger.tryReserve("acme", 1_500);
 * ledger.reconcile(reservation.reservationId, 1_320);
 * ```
 * @see {@link SfRunner}
 */
export class RouteBudgetReservationLedger {
  #budgets = new Map();
  #activeReservations = new Map();
  #counter = 0;

  /**
   * Adds a budget.
   *
   * @param {{tenantId: string, tokenLimit: number, tokensUsed?: number, costLimitUsd?: number,
   * costUsedUsd?: number, billingPeriod?: string, userId?: string, day?: string}} budget The
   * budget.
   * @see {@link SfRunner}
   */
  registerBudget(budget: {tenantId: string, tokenLimit: number, tokensUsed?: number, costLimitUsd?: number, costUsedUsd?: number, billingPeriod?: string, userId?: string, day?: string}) {
    const key = RouteInProcessEngine.buildBudgetKey(budget.tenantId, budget.billingPeriod, budget.userId, budget.day);
    this.#budgets.set(key, {
      ...budget,
      tokensUsed: budget.tokensUsed ?? 0,
      costUsedUsd: budget.costUsedUsd ?? 0,
    });
  }

  /**
   * Gets a budget by its key.
   *
   * @param {string} budgetKey The key: the tenant id, `period:tenant:period` or
   * `user:tenant:user:day`.
   * @returns {object | null} The budget, or `null` when it is not registered.
   * @see {@link SfRunner}
   */
  getBudget(budgetKey: string) {
    return this.#budgets.get(budgetKey) ?? null;
  }

  /**
   * Reserves tokens and cost from a budget.
   *
   * @param {string} budgetKey The budget key.
   * @param {number} estimatedTokens The tokens to reserve.
   * @param {number} [estimatedCostUsd=0] The cost to reserve in US dollars.
   * @param {string | null} [reservationId] An id for the reservation. One is created when it is
   * left out.
   * @returns {{reservationId: string, budgetKey: string, reservedTokens: number, reservedCostUsd:
   * number} | null}
   *   The reservation, or `null` when the budget is unknown or has no room.
   * @see {@link SfRunner}
   */
  tryReserve(budgetKey: string, estimatedTokens: number, estimatedCostUsd = 0, reservationId: string | null = null) {
    const budget = this.#budgets.get(budgetKey);
    if (!budget) return null;

    const rTokens = Math.max(0, estimatedTokens ?? 0);
    const rCost = Math.max(0, estimatedCostUsd ?? 0);
    const nextTokens = budget.tokensUsed + rTokens;
    const nextCost = (budget.costUsedUsd ?? 0) + rCost;
    if (nextTokens > budget.tokenLimit) return null;
    if (budget.costLimitUsd !== undefined && budget.costLimitUsd !== null && nextCost > budget.costLimitUsd + 1e-9) {
      return null;
    }

    budget.tokensUsed = nextTokens;
    budget.costUsedUsd = Number(nextCost.toFixed(8));
    this.#counter += 1;
    const res = {
      reservationId: reservationId ?? `res-${this.#counter}`,
      budgetKey,
      reservedTokens: rTokens,
      reservedCostUsd: rCost,
    };
    this.#activeReservations.set(res.reservationId, res);
    return res;
  }

  /**
   * Gives a reservation back, because the call did not happen.
   *
   * @param {string} reservationId The reservation.
   * @returns {boolean} `true` when the reservation existed.
   * @see {@link SfRunner}
   */
  release(reservationId: string) {
    const res = this.#activeReservations.get(reservationId);
    if (!res) return false;
    this.#activeReservations.delete(reservationId);
    const budget = this.#budgets.get(res.budgetKey);
    if (budget) {
      budget.tokensUsed = Math.max(0, budget.tokensUsed - res.reservedTokens);
      budget.costUsedUsd = Math.max(0, Number(((budget.costUsedUsd ?? 0) - res.reservedCostUsd).toFixed(8)));
    }
    return true;
  }

  /**
   * Replaces a reservation with the real usage once the call has finished.
   *
   * @param {string} reservationId The reservation.
   * @param {number} actualTokens The tokens actually used.
   * @param {number} [actualCostUsd=0] The actual cost in US dollars.
   * @returns {boolean} `true` when the reservation existed.
   * @see {@link SfRunner}
   */
  reconcile(reservationId: string, actualTokens: number, actualCostUsd = 0) {
    const res = this.#activeReservations.get(reservationId);
    if (!res) return false;
    this.#activeReservations.delete(reservationId);
    const budget = this.#budgets.get(res.budgetKey);
    if (budget) {
      const tokenDelta = Math.max(0, actualTokens ?? 0) - res.reservedTokens;
      const costDelta = Math.max(0, actualCostUsd ?? 0) - res.reservedCostUsd;
      budget.tokensUsed = Math.max(0, budget.tokensUsed + tokenDelta);
      budget.costUsedUsd = Math.max(0, Number(((budget.costUsedUsd ?? 0) + costDelta).toFixed(8)));
    }
    return true;
  }
}
