import type { GuardrailClassifierFinding, GuardrailEvaluationState } from "./guardrail-types.js";

/**
 * Connects an outside content safety service (such as a cloud filter for toxic text) to the
 * guardrails, and stays off by default.
 *
 * In air-gapped mode, which is the default, nothing is sent out and no finding is made.
 *
 * @example
 * ```ts
 * import { GuardrailContentSafetyCloudAdapter } from "@syncfusion/ai-governance";
 *
 * // A stand-in for the outside service, so the example makes no network call.
 * const adapter = new GuardrailContentSafetyCloudAdapter({
 *   airGappedMode: false,
 *   remoteEvaluator: async () => [
 *     { ruleId: "violence", category: "Violence", severity: "High", actionTaken: "Block",
 *       description: "flagged" },
 *   ],
 * });
 *
 * const findings = await adapter.evaluate("some text", "input");
 * console.log(findings.length, adapter.evaluationState()); // 1 { state: 'evaluated' }
 * ```
 *
 * @see {@link GuardrailClassifierFinding}
 * @see {@link GuardrailEvaluationState}
 */
export class GuardrailContentSafetyCloudAdapter {
  #airGappedMode: boolean;
  #remoteEvaluator: ((text: string, stage: string) => GuardrailClassifierFinding[] | null | undefined | Promise<GuardrailClassifierFinding[] | null | undefined>) | null;

  /**
   * @param {object} [options]
   * @param {boolean} [options.airGappedMode=true] Do not call any outside service.
   * @param {((text: string, stage: string) => Promise<object[]>) | null} [options.remoteEvaluator]
   * Calls the service.
   * @see {@link GuardrailContentSafetyCloudAdapter}
   * @see {@link GuardrailClassifierFinding}
   */
  constructor({ airGappedMode = true, remoteEvaluator = null }: { airGappedMode?: boolean; remoteEvaluator?: ((text: string, stage: string) => GuardrailClassifierFinding[] | null | undefined | Promise<GuardrailClassifierFinding[] | null | undefined>) | null } = {}) {
    this.#airGappedMode = Boolean(airGappedMode);
    this.#remoteEvaluator = remoteEvaluator;
  }

  /**
   * Whether the adapter is in air-gapped mode.
   *
   * @type {boolean}
   * @see {@link GuardrailContentSafetyCloudAdapter}
   */
  get isAirGapped() {
    return this.#airGappedMode;
  }

  /**
   * Says whether the adapter can look at content. In air-gapped mode, or without a service, it is
   * `not_evaluated`, and `evaluate` finds nothing because it did not look.
   *
   * @returns {{state: string, reason?: string}} The state.
   * @see {@link GuardrailContentSafetyCloudAdapter}
   * @see {@link GuardrailEvaluationState}
   */
  evaluationState(): GuardrailEvaluationState {
    if (this.#airGappedMode) return { state: "not_evaluated", reason: "air_gapped" };
    if (typeof this.#remoteEvaluator !== "function") return { state: "not_evaluated", reason: "no_evaluator" };
    return { state: "evaluated" };
  }

  /**
   * Checks a text with the outside service.
   *
   * @param {string} text The text.
   * @param {string} [stage="input"] Where the text comes from.
   * @returns {Promise<object[]>} The findings. It is empty in air-gapped mode, or when there is no
   * service: check `evaluationState()` to tell that from a clean result.
   * @see {@link GuardrailContentSafetyCloudAdapter}
   * @see {@link GuardrailClassifierFinding}
   */
  async evaluate(text: string | null | undefined, stage = "input"): Promise<GuardrailClassifierFinding[]> {
    if (this.#airGappedMode || typeof this.#remoteEvaluator !== "function") {
      return [];
    }
    return (await this.#remoteEvaluator(String(text ?? ""), stage)) ?? [];
  }
}
