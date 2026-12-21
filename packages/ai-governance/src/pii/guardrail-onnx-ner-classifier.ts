import type { GuardrailClassifierFinding, GuardrailEvaluationState } from "../guardrails/guardrail-types.js";

/**
 * An entity that a named-entity model found. Both spellings are read.
 *
 * @see {@link GuardrailOnnxNerClassifier}
 */
export interface GuardrailNerEntityRecord {
  /**
   * How sure the model is, from 0 to 1.
   */
  confidence?: number;
  /**
   * The same as `confidence`, in the casing some models use.
   */
  Confidence?: number;
  /**
   * The kind of entity.
   */
  entityType?: string;
  /**
   * The same as `entityType`, in the casing some models use.
   */
  EntityType?: string;
  /**
   * The text that was found.
   */
  value?: string;
  /**
   * The same as `value`, in the casing some models use.
   */
  Value?: string;
}

/**
 * Finds names of people in a text with a small language model (an ONNX named entity model), or with
 * a simple rule when no model is given.
 *
 * @example
 * ```ts
 * import { GuardrailOnnxNerClassifier } from "@syncfusion/ai-governance";
 *
 * // A stand-in for the model, so the example needs no model file.
 * const classifier = new GuardrailOnnxNerClassifier({
 *   inferenceFn: () => [{ entityType: "PERSON", value: "Ada Lovelace", confidence: 0.93 }],
 * });
 *
 * const findings = classifier.classify("Ada Lovelace wrote the first program.", "input");
 * console.log(findings.map((finding) => finding.category)); // [ 'PII' ]
 * ```
 *
 * @see {@link PresidioAnonymizer}
 */
export class GuardrailOnnxNerClassifier {
  #inferenceFn: ((text: string) => GuardrailNerEntityRecord[]) | null;
  #minConfidence: number;

  /**
   * @param {object} [options]
   * @param {((text: string) => Array<{entityType?: string, value?: string, confidence?: number}>) |
   * null} [options.inferenceFn] Runs the model. Without it, a simple rule finds names that follow
   * Mr., Ms. or Dr.
   * @param {number} [options.minConfidence=0.75] The lowest confidence that counts.
   * @see {@link GuardrailOnnxNerClassifier}
   * @see {@link GuardrailNerEntityRecord}
   */
  constructor({ inferenceFn = null, minConfidence = 0.75 }: { inferenceFn?: ((text: string) => GuardrailNerEntityRecord[]) | null; minConfidence?: number } = {}) {
    this.#inferenceFn = inferenceFn;
    this.#minConfidence = minConfidence;
  }

  /**
   * Says whether a model ran. Without an inference function the classifier uses built-in rules,
   * which is `not_evaluated` with the reason `rules_fallback`.
   *
   * @returns {{state: string, reason?: string}} The state.
   * @see {@link GuardrailOnnxNerClassifier}
   * @see {@link GuardrailEvaluationState}
   */
  evaluationState(): GuardrailEvaluationState {
    return typeof this.#inferenceFn === "function" ? { state: "evaluated" } : { state: "not_evaluated", reason: "rules_fallback" };
  }

  /**
   * Finds names in a text.
   *
   * @param {string} text The text.
   * @param {"input" | "output" | string} [stage="input"] Where the text comes from, for the
   * description.
   * @returns {Array<{ruleId: string, category: string, severity: string, actionTaken: string,
   * description: string}>} A finding for each name that was found with enough confidence.
   * @see {@link GuardrailOnnxNerClassifier}
   * @see {@link GuardrailClassifierFinding}
   */
  classify(text: string | null | undefined, stage = "input"): GuardrailClassifierFinding[] {
    if (!text || !String(text).trim()) return [];
    const entities =
      typeof this.#inferenceFn === "function"
        ? this.#inferenceFn(String(text))
        : GuardrailOnnxNerClassifier.#defaultHeuristicNer(String(text));
    const findings: GuardrailClassifierFinding[] = [];
    for (const ent of entities ?? []) {
      const confidence = Number(ent.confidence ?? ent.Confidence ?? 0);
      if (confidence < this.#minConfidence) continue;
      const entityType = String(ent.entityType ?? ent.EntityType ?? "PERSON");
      const value = String(ent.value ?? ent.Value ?? "");
      findings.push({
        ruleId: `${this.#inferenceFn ? "onnx" : "rules"}.ner.${entityType.toLowerCase()}`,
        category: "PII",
        severity: "Medium",
        actionTaken: "MaskPii",
        description: `Detected ${entityType} entity '${value}' (${confidence.toFixed(2)}) at ${stage}.`,
      });
    }
    return findings;
  }

  static #defaultHeuristicNer(text: string): GuardrailNerEntityRecord[] {
    const matches: GuardrailNerEntityRecord[] = [];
    const re = /\b(?:Mr\.|Ms\.|Dr\.)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      matches.push({ entityType: "PERSON", value: m[0], confidence: 0.85 });
    }
    return matches;
  }
}
