/** Picks a deployment by priority and affinity. */
import type { RouteSelectDeploymentOptions } from "./route-types.js";

/**
 * Chooses among several deployments of the same model: the lowest priority number first, shared
 * by weight, with a cooldown for failing deployments and a "sticky" session choice.
 *
 * Use it when you run the same model in several regions or accounts. A deployment that returned 429
 * or a 5xx is put on cooldown and skipped. A session keeps the deployment it first got, so a
 * conversation
 * keeps using the same cache.
 *
 * @example
 * ```js
 * const router = new RoutePriorityAffinityEngine([
 *   { deploymentId: "eu-1", modelName: "<model-id>", provider: "azure", priority: 0, weight: 3 },
 *   { deploymentId: "us-1", modelName: "<model-id>", provider: "azure", priority: 1 },
 * ]);
 * const choice = router.selectDeployment("<model-id>", { sessionId: "s-1" });
 * ```
 * @see {@link SfRunner}
 */
export class RoutePriorityAffinityEngine {
  /**
   * How long a failing deployment is skipped by default, in milliseconds: `60000`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_COOLDOWN_MS = 60_000;
  /**
   * How long a session keeps the deployment it was given, in milliseconds: `1800000` (30 minutes).
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_AFFINITY_TTL_MS = 1_800_000;

  #deployments: Array<{ deploymentId: string; modelName: string; provider: string; priority: number; weight: number; isEnabled: boolean }> = [];
  #cooldownUntilMs = new Map();
  #affinityStore = new Map<string, { deploymentId: string; expiresAtMs: number }>();
  // The size at which expired pins are next removed; it doubles with the map, so removal costs O(1)
  // per pin on average.
  #affinityPruneAt = 1024;
  #roundRobinCounter = 0;

  /**
   * Keeps a pin. One is kept per session and model, so expired ones are removed as the map grows,
   * or it would grow with every session.
   */
  #setAffinity(key: string, deploymentId: string, expiresAtMs: number, nowMs: number) {
    this.#affinityStore.set(key, { deploymentId, expiresAtMs });
    if (this.#affinityStore.size < this.#affinityPruneAt) return;
    for (const [k, pin] of this.#affinityStore) if (pin.expiresAtMs <= nowMs) this.#affinityStore.delete(k);
    this.#affinityPruneAt = Math.max(1024, this.#affinityStore.size * 2);
  }

  /**
   * The number of pins kept, expired ones included until they are removed. For tests. @internal
   */
  get affinityCount(): number {
    return this.#affinityStore.size;
  }

  /**
   * @param {Array<{deploymentId: string, modelName: string, provider: string, priority?: number,
   * weight?: number, isEnabled?: boolean}>} [deployments]
   * The deployments. A lower `priority` is tried first. `weight` shares traffic within one
   * priority.
   * @see {@link SfRunner}
   */
  constructor(deployments: Array<{deploymentId: string, modelName: string, provider: string, priority?: number, weight?: number, isEnabled?: boolean}> = []) {
    this.#deployments = deployments.map((d) => ({
      deploymentId: d.deploymentId,
      modelName: d.modelName,
      provider: d.provider,
      priority: d.priority ?? 0,
      weight: d.weight ?? 1,
      isEnabled: d.isEnabled !== false,
    }));
  }

  /**
   * Builds the key that remembers which deployment a session uses for a model.
   *
   * @param {string} sessionId The session.
   * @param {string} modelName The model.
   * @returns {string} The key.
   * @see {@link SfRunner}
   * @internal
   */
  static buildAffinityKey(sessionId: string, modelName: string) {
    return `llm:affinity:${sessionId}:${modelName}`;
  }

  /**
   * Puts a deployment on cooldown after it failed.
   *
   * Only overload and server errors (429, 500, 502, 503, 504, 529) start a cooldown. Other statuses
   * are ignored.
   *
   * @param {string} deploymentId The deployment.
   * @param {number} [statusCode=429] The status the deployment returned.
   * @param {number} [nowMs] The current time in milliseconds.
   * @param {number} [cooldownMs] How long to skip the deployment.
   * @see {@link SfRunner}
   */
  markCooldown(deploymentId: string, statusCode = 429, nowMs = Date.now(), cooldownMs = RoutePriorityAffinityEngine.DEFAULT_COOLDOWN_MS) {
    if (![429, 500, 502, 503, 504, 529].includes(statusCode)) return;
    this.#cooldownUntilMs.set(deploymentId, nowMs + cooldownMs);
  }

  /**
   * Tells whether a deployment is on cooldown.
   *
   * @param {string} deploymentId The deployment.
   * @param {number} [nowMs] The current time in milliseconds.
   * @returns {boolean} `true` while the deployment should be skipped.
   * @see {@link SfRunner}
   */
  isInCooldown(deploymentId: string, nowMs = Date.now()) {
    const until = this.#cooldownUntilMs.get(deploymentId);
    return until !== undefined && until > nowMs;
  }

  /**
   * Makes a session keep using a deployment for a model.
   *
   * @param {string} sessionId The session.
   * @param {string} modelName The model.
   * @param {string} deploymentId The deployment to keep.
   * @param {number} [nowMs] The current time in milliseconds.
   * @param {number} [ttlMs] How long the choice is kept.
   * @see {@link SfRunner}
   */
  pinAffinity(sessionId: string, modelName: string, deploymentId: string, nowMs = Date.now(), ttlMs = RoutePriorityAffinityEngine.DEFAULT_AFFINITY_TTL_MS) {
    const key = RoutePriorityAffinityEngine.buildAffinityKey(sessionId, modelName);
    this.#setAffinity(key, deploymentId, nowMs + ttlMs, nowMs);
  }

  /**
   * Picks a deployment for a model.
   *
   * Disabled, excluded and cooling-down deployments are skipped. Of the rest, the ones with the
   * lowest priority number are used, and a session keeps its earlier choice when that is still
   * among them.
   * Otherwise one is picked by weight, in turn or by `randomSampleZeroToOne`.
   *
   * @param {string} modelName The model to serve. The comparison ignores case.
   * @param {object} [options]
   * @param {string | null} [options.sessionId] The session, to keep its earlier choice.
   * @param {number} [options.nowMs] The current time in milliseconds.
   * @param {number | null} [options.randomSampleZeroToOne] A number from 0 to 1 to pick with, so
   * tests are repeatable.
   * @param {string[] | null} [options.excludeDeployments] Deployments to skip, for example ones
   * that just failed.
   * @returns {{succeeded: boolean, deploymentId: string | null, provider: string | null,
   * priorityTier: number | null, usedSessionAffinity: boolean, failoverAttempts: number,
   * affinityKey: string | null}}
   *   The choice. `succeeded` is `false` when no deployment is available.
   * @see {@link SfRunner}
   */
  selectDeployment(modelName: string, { sessionId = null, nowMs = Date.now(), randomSampleZeroToOne = null, excludeDeployments = null }: RouteSelectDeploymentOptions = {}) {
    const excludeSet = excludeDeployments ? new Set(excludeDeployments) : null;
    const active = this.#deployments.filter((d) => {
      if (!d.isEnabled) return false;
      if (String(d.modelName).toLowerCase() !== String(modelName).toLowerCase()) return false;
      if (excludeSet && excludeSet.has(d.deploymentId)) return false;
      const until = this.#cooldownUntilMs.get(d.deploymentId);
      return until === undefined || until <= nowMs;
    });

    if (active.length === 0) {
      return {
        succeeded: false,
        deploymentId: null,
        provider: null,
        priorityTier: null,
        usedSessionAffinity: false,
        failoverAttempts: excludeSet ? excludeSet.size : 0,
        affinityKey: null,
      };
    }

    const lowestTier = Math.min(...active.map((d) => d.priority));
    const tierCandidates = active.filter((d) => d.priority === lowestTier);
    const affinityKey = sessionId ? RoutePriorityAffinityEngine.buildAffinityKey(sessionId, modelName) : null;

    const pinned = affinityKey ? this.#affinityStore.get(affinityKey) : undefined;
    if (affinityKey && pinned) {
      if (pinned.expiresAtMs > nowMs) {
        const match = tierCandidates.find((d) => d.deploymentId === pinned.deploymentId);
        if (match) {
          return {
            succeeded: true,
            deploymentId: match.deploymentId,
            provider: match.provider,
            priorityTier: lowestTier,
            usedSessionAffinity: true,
            failoverAttempts: excludeSet ? excludeSet.size : 0,
            affinityKey,
          };
        }
      }
    }

    const totalWeight = tierCandidates.reduce((acc, d) => acc + Math.max(1, d.weight), 0);
    let draw;
    if (randomSampleZeroToOne !== null && randomSampleZeroToOne !== undefined) {
      const clamped = Math.max(0, Math.min(0.999999999, Number(randomSampleZeroToOne)));
      draw = Math.floor(clamped * totalWeight);
    } else {
      draw = this.#roundRobinCounter % totalWeight;
      this.#roundRobinCounter += 1;
    }

    let cumulative = 0;
    let selected = tierCandidates[tierCandidates.length - 1];
    for (const candidate of tierCandidates) {
      cumulative += Math.max(1, candidate.weight);
      if (draw < cumulative) {
        selected = candidate;
        break;
      }
    }

    if (affinityKey) {
      this.#setAffinity(affinityKey, selected.deploymentId, nowMs + RoutePriorityAffinityEngine.DEFAULT_AFFINITY_TTL_MS, nowMs);
    }

    return {
      succeeded: true,
      deploymentId: selected.deploymentId,
      provider: selected.provider,
      priorityTier: lowestTier,
      usedSessionAffinity: false,
      failoverAttempts: excludeSet ? excludeSet.size : 0,
      affinityKey,
    };
  }
}
