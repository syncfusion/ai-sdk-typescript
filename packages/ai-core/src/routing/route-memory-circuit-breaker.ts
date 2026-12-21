/** Opens and closes a route circuit breaker in memory. */
/**
 * Stops calls to a provider that keeps failing, so it can recover and callers do not wait on it
 * (a circuit breaker).
 *
 * The breaker is `Closed` while calls work. After `failureThreshold` failures in a row it opens and
 * rejects calls. After the open period it is `HalfOpen`, which lets one test call through. A
 * success
 * closes it again.
 *
 * @example
 * ```js
 * const breaker = new RouteMemoryCircuitBreaker(3, 10);
 * breaker.record("openai", false);
 * breaker.tryAllowRequest("openai"); // true until three failures in a row
 * ```
 * @see {@link SfRunner}
 */
export class RouteMemoryCircuitBreaker {
  #threshold;
  #openWindowMs;
  #states = new Map();

  /**
   * @param {number} [failureThreshold=5] The number of failures in a row that opens the breaker.
   * @param {number} [openSeconds=30] How long the breaker stays open before it lets a test call
   * through.
   * @see {@link SfRunner}
   */
  constructor(failureThreshold = 5, openSeconds = 30) {
    this.#threshold = Math.max(1, failureThreshold);
    this.#openWindowMs = Math.max(1, openSeconds) * 1000;
  }

  /**
   * Gets the state of the breaker for a model or deployment.
   *
   * @param {string} modelOrDeploymentId The model or deployment.
   * @param {number} [nowMs] The current time in milliseconds.
   * @returns {"Closed" | "Open" | "HalfOpen"} The state.
   * @see {@link SfRunner}
   */
  getState(modelOrDeploymentId: string, nowMs = Date.now()) {
    const state = this.#states.get(modelOrDeploymentId);
    if (!state || !state.open) return "Closed";
    return nowMs - state.openedAtMs >= this.#openWindowMs ? "HalfOpen" : "Open";
  }

  /**
   * Asks whether a call may go ahead.
   *
   * While the breaker is half-open, only one test call is allowed at a time.
   *
   * @param {string} modelOrDeploymentId The model or deployment.
   * @param {number} [nowMs] The current time in milliseconds.
   * @returns {boolean} `true` when the call may be made.
   * @see {@link SfRunner}
   */
  tryAllowRequest(modelOrDeploymentId: string, nowMs = Date.now()) {
    const state = this.#states.get(modelOrDeploymentId);
    if (!state || !state.open) return true;
    if (nowMs - state.openedAtMs < this.#openWindowMs) return false;
    if (state.halfOpenProbeInFlight) return false;
    state.halfOpenProbeInFlight = true;
    return true;
  }

  /**
   * Records the result of a call.
   *
   * @param {string} modelOrDeploymentId The model or deployment.
   * @param {boolean} success Whether the call worked. A success closes the breaker.
   * @param {number} [nowMs] The current time in milliseconds.
   * @param {boolean} [shouldTripCircuitBreaker=true] Set to `false` for failures that say nothing
   * about the provider's health, such as a bad request. Those are ignored.
   * @see {@link SfRunner}
   */
  record(modelOrDeploymentId: string, success: boolean, nowMs = Date.now(), shouldTripCircuitBreaker = true) {
    if (!success && !shouldTripCircuitBreaker) {
      const existing = this.#states.get(modelOrDeploymentId);
      if (existing) existing.halfOpenProbeInFlight = false;
      return;
    }
    let state = this.#states.get(modelOrDeploymentId);
    if (!state) {
      state = { consecutiveFailures: 0, openedAtMs: 0, open: false, halfOpenProbeInFlight: false };
      this.#states.set(modelOrDeploymentId, state);
    }
    if (success) {
      state.open = false;
      state.consecutiveFailures = 0;
      state.halfOpenProbeInFlight = false;
    } else {
      state.halfOpenProbeInFlight = false;
      state.consecutiveFailures += 1;
      if (state.consecutiveFailures >= this.#threshold) {
        state.open = true;
        state.openedAtMs = nowMs;
      }
    }
  }
}
