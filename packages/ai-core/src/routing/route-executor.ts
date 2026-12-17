/** Runs a routed call with failover between providers. */
import { RouteMemoryCircuitBreaker } from "./route-memory-circuit-breaker.js";
import { RouteLatencyRecord } from "./route-latency-record.js";
import { RouteResponseValidator } from "./route-response-validator.js";

/**
 * The message of a thrown value: its `message` when it has one, the value itself as text otherwise.
 */
function errorText(err: unknown) {
  const message = err !== null && typeof err === "object" ? (err as { message?: unknown }).message : undefined;
  return String(message ?? err);
}

/**
 * Calls a list of deployments in order until one gives a good answer, skipping any whose circuit
 * breaker is open.
 *
 * It checks each answer (see `RouteResponseValidator`), updates the circuit breaker and the average
 * latency, and moves to the next deployment on failure. A stream can only move on if no part of it
 * was sent yet.
 *
 * @example
 * ```js
 * const executor = new RouteExecutor();
 * const result = await executor.executeChat(["eu-1", "us-1"], (id) => callDeployment(id));
 * if (result.succeeded) console.log(result.value);
 * ```
 * @see {@link SfRunner}
 */
export class RouteExecutor {
  /**
   * The circuit breaker to use, or null to create one.
   *
   * @see {@link SfRunner}
   */
  readonly circuitBreaker: RouteMemoryCircuitBreaker;
  /**
   * The latency average to update, or null to create one.
   *
   * @see {@link SfRunner}
   */
  readonly ewma: RouteLatencyRecord;
  /**
   * @param {object} [options]
   * @param {RouteMemoryCircuitBreaker} [options.circuitBreaker] The breaker to use. A new one is
   * created when it is left out.
   * @param {RouteLatencyRecord} [options.ewma] The latency average to update. A new one is created
   * when it is left out.
   * @see {@link SfRunner}
   */
  constructor({ circuitBreaker = null, ewma = null }: { circuitBreaker?: RouteMemoryCircuitBreaker | null; ewma?: RouteLatencyRecord | null } = {}) {
    this.circuitBreaker = circuitBreaker ?? new RouteMemoryCircuitBreaker();
    this.ewma = ewma ?? new RouteLatencyRecord();
  }

  /**
   * Calls the deployments in order and returns the first valid answer.
   *
   * @param {string[]} candidateDeployments The deployment ids, in the order to try.
   * @param {(deploymentId: string) => Promise<string | {content: string, finishReason?: string}>}
   * invokeFn Calls one deployment.
   * @param {object} [options]
   * @param {boolean} [options.requiresJson=false] Treat an answer that is not JSON as a failure.
   * @param {string[] | null} [options.requiredJsonProperties] Properties the JSON answer must have.
   * @param {number} [options.nowMs] The current time in milliseconds.
   * @returns {Promise<{succeeded: boolean, value: string | null, selectedDeploymentId: string |
   * null, attempts: number, failureReason: string | null}>}
   *   The result. `failureReason` explains the last failure when none succeeded.
   * @see {@link SfRunner}
   */
  async executeChat(
    candidateDeployments: string[],
    invokeFn: (deploymentId: string) => Promise<string | {content: string, finishReason?: string}>,
    { requiresJson = false, requiredJsonProperties = null, nowMs = Date.now() }: { requiresJson?: boolean; requiredJsonProperties?: string[] | null; nowMs?: number } = {},
  ) {
    let attempts = 0;
    let lastFailure = "no_eligible_deployments";

    for (const deploymentId of candidateDeployments ?? []) {
      if (!this.circuitBreaker.tryAllowRequest(deploymentId, nowMs)) {
        lastFailure = "circuit_open";
        continue;
      }

      attempts += 1;
      const started = Date.now();
      try {
        const res = await invokeFn(deploymentId);
        const content = typeof res === "string" ? res : res?.content ?? "";
        const finishReason = typeof res === "object" ? res?.finishReason : "stop";
        const validation = RouteResponseValidator.validate({
          content,
          finishReason,
          isJsonRequired: requiresJson,
          requiredJsonProperties,
        });
        if (!validation.isValid) {
          this.circuitBreaker.record(deploymentId, false, nowMs, true);
          lastFailure = validation.failureReason;
          continue;
        }
        this.circuitBreaker.record(deploymentId, true, nowMs);
        this.ewma.observe(Math.max(1, Date.now() - started));
        return { succeeded: true, value: content, selectedDeploymentId: deploymentId, attempts, failureReason: null as string | null };
      } catch (err) {
        const msg = errorText(err);
        const trips = !msg.includes("400") && !msg.toLowerCase().includes("invalid_request");
        this.circuitBreaker.record(deploymentId, false, nowMs, trips);
        lastFailure = msg;
      }
    }

    return { succeeded: false, value: null, selectedDeploymentId: null, attempts, failureReason: lastFailure };
  }

  /**
   * Streams from the deployments in order and returns the chunks of the first one that completes.
   *
   * When a stream fails after it produced its first chunk, the call stops, because the caller has
   * already
   * seen part of the answer and a different deployment would repeat it.
   *
   * @param {string[]} candidateDeployments The deployment ids, in the order to try.
   * @param {(deploymentId: string) => AsyncIterable<T> | Iterable<T>} streamFactory Starts a stream
   * for one deployment.
   * @param {object} [options]
   * @param {number} [options.nowMs] The current time in milliseconds.
   * @returns {Promise<{succeeded: boolean, value: T[] | null, selectedDeploymentId: string | null,
   * attempts: number, failureReason: string | null}>}
   * The result. `failureReason` is `stream_aborted_after_first_token` when the stream broke after
   * it began.
   * @see {@link SfRunner}
   */
  async executeStream<T = unknown>(
    candidateDeployments: string[],
    streamFactory: (deploymentId: string) => AsyncIterable<T> | Iterable<T>,
    { nowMs = Date.now() }: { nowMs?: number } = {},
  ) {
    let attempts = 0;
    let lastFailure = "no_eligible_deployments";

    for (const deploymentId of candidateDeployments ?? []) {
      if (!this.circuitBreaker.tryAllowRequest(deploymentId, nowMs)) {
        lastFailure = "circuit_open";
        continue;
      }

      attempts += 1;
      const chunks: T[] = [];
      let firstTokenEmitted = false;
      try {
        for await (const chunk of streamFactory(deploymentId)) {
          firstTokenEmitted = true;
          chunks.push(chunk);
        }
        this.circuitBreaker.record(deploymentId, true, nowMs);
        return { succeeded: true, value: chunks, selectedDeploymentId: deploymentId, attempts, failureReason: null };
      } catch (err) {
        this.circuitBreaker.record(deploymentId, false, nowMs, true);
        lastFailure = errorText(err);
        if (!RouteResponseValidator.canFailoverStream(firstTokenEmitted)) {
          return {
            succeeded: false,
            value: chunks,
            selectedDeploymentId: deploymentId,
            attempts,
            failureReason: "stream_aborted_after_first_token",
          };
        }
      }
    }

    return { succeeded: false, value: null, selectedDeploymentId: null, attempts, failureReason: lastFailure };
  }
}
