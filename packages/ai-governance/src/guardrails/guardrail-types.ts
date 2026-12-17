import type { GuardrailFinding, GuardrailActionKind, GuardrailCategoryKind, GuardrailSeverity } from "@syncfusion/ai-contract";

/**
 * The state that maps real values to placeholders and back within one scope.
 *
 * @see {@link GuardrailOptions}
 * @see {@link SfGuardrails}
 */
export interface GuardrailPseudonymState {
  /**
   * Placeholder given to each real value.
   */
  rawToPseudonym: Map<string, string>;
  /**
   * Real value behind each placeholder.
   */
  pseudonymToRaw: Map<string, string>;
  /**
   * How many placeholders were made for each token, to number the next one.
   */
  counters: Map<string, number>;
}

/**
 * Something the guardrails look for in text.
 *
 * @see {@link GuardrailOptions}
 * @see {@link SfGuardrails}
 */
export interface GuardrailRecognizerDescriptor {
  /**
   * The id recorded on a finding.
   */
  ruleId: string;
  /**
   * The category recorded on a finding.
   */
  category: GuardrailCategoryKind;
  /**
   * The severity recorded on a finding.
   */
  severity: GuardrailSeverity;
  /**
   * The label used in the placeholder that replaces a match.
   */
  token: string;
  /**
   * `true` when the original value can be put back after the model replies.
   */
  isReversible: boolean;
  /**
   * The patterns that find a match.
   */
  patterns: RegExp[];
  /**
   * An extra check of a match. A match that fails it is ignored.
   */
  isValid?: (match: string) => boolean;
}

/**
 * A pattern of your own that the guardrails mask.
 *
 * @see {@link GuardrailOptions}
 */
export interface GuardrailCustomPiiDescriptor {
  /**
   * The name of the pattern. The rule id of its findings is `custom.` plus the name.
   */
  name: string;
  /**
   * The label used in the placeholder that replaces a match.
   */
  token: string;
  /**
   * `true` puts the original value back after the model replies. Default: `true`.
   */
  reversible?: boolean;
  /**
   * The pattern that finds a match, as a `RegExp` or as the text of one.
   */
  pattern: RegExp | string;
}

/**
 * What a classifier is asked to look at.
 *
 * @see {@link GuardrailClassifier}
 * @see {@link GuardrailNerClassifier}
 */
export type GuardrailStageKind = "input" | "untrusted" | "output";

/**
 * A finding of a classifier. A classifier can use categories and actions of its own.
 *
 * @see {@link GuardrailOnnxNerClassifier}
 * @see {@link GuardrailContentSafetyCloudAdapter}
 * @see {@link GuardrailClassifierResult}
 */
export interface GuardrailClassifierFinding {
  /**
   * The id of the rule that fired.
   */
  ruleId: string;
  /**
   * The category of the finding.
   */
  category: string;
  /**
   * How serious the finding is.
   */
  severity: string;
  /**
   * What the classifier did about it.
   */
  actionTaken: string;
  /**
   * A short explanation of the finding.
   */
  description: string;
}

/**
 * The findings of a classifier.
 *
 * @see {@link GuardrailClassifierFinding}
 * @see {@link GuardrailClassifier}
 * @see {@link GuardrailNerClassifier}
 */
export type GuardrailClassifierResult = GuardrailClassifierFinding[] | null | undefined;

/**
 * Your own check of text, which adds findings.
 *
 * @see {@link GuardrailStageKind}
 * @see {@link GuardrailClassifierResult}
 * @see {@link GuardrailOptions}
 */
export type GuardrailClassifier = (text: string, stage: GuardrailStageKind) => GuardrailClassifierResult | Promise<GuardrailClassifierResult>;

/**
 * Why a safety stage did not look at the content.
 *
 * @see {@link GuardrailEvaluationState}
 * @see {@link GuardrailNotEvaluatedStage}
 */
export type GuardrailNotEvaluatedKind = "air_gapped" | "no_evaluator" | "rules_fallback";

/**
 * Whether a safety stage looked at the content: `evaluated`, `not_evaluated` with a reason, or
 * `failed`.
 *
 * @see {@link GuardrailNotEvaluatedKind}
 * @see {@link GuardrailOnnxNerClassifier}
 * @see {@link GuardrailContentSafetyCloudAdapter}
 */
export type GuardrailEvaluationState = { state: "evaluated" } | { state: "not_evaluated"; reason: GuardrailNotEvaluatedKind } | { state: "failed" };

/**
 * A safety stage that did not evaluate, as the pipeline reports it to the runner.
 *
 * @see {@link GuardrailNotEvaluatedKind}
 * @see {@link GuardrailResult}
 */
export interface GuardrailNotEvaluatedStage {
  /**
   * The stage that did not evaluate.
   */
  stage: string;
  /**
   * Why it did not evaluate.
   */
  reason: GuardrailNotEvaluatedKind;
}

/**
 * A classifier that runs a model on the device.
 *
 * @see {@link GuardrailStageKind}
 * @see {@link GuardrailClassifierResult}
 * @see {@link GuardrailOptions}
 */
export interface GuardrailNerClassifier {
  /**
   * Looks at text at a stage and returns its findings.
   */
  classify(text: string, stage: GuardrailStageKind): GuardrailClassifierResult | Promise<GuardrailClassifierResult>;
  /**
   * Says whether the classifier ran a model or fell back to built-in rules. A classifier without it
   * counts as evaluated.
   */
  evaluationState?(): GuardrailEvaluationState;
}

/**
 * An outside content safety service, such as `GuardrailContentSafetyCloudAdapter`.
 *
 * @see {@link GuardrailClassifierResult}
 * @see {@link GuardrailEvaluationState}
 * @see {@link GuardrailOptions}
 */
export interface GuardrailContentSafetyFilter {
  /**
   * Sends text to the service and returns its findings.
   */
  evaluate(text: string, stage: string): Promise<GuardrailClassifierResult>;
  /**
   * Says whether the service evaluated, was skipped or failed.
   */
  evaluationState(): GuardrailEvaluationState;
}

/**
 * Who a run acts for.
 *
 * @see {@link GuardrailOptions}
 * @see {@link SfGuardrails}
 */
export interface GuardrailIdentity {
  /**
   * The tenant the run acts for.
   */
  tenantId?: string;
  /**
   * The user the run acts for.
   */
  userId?: string;
}

/**
 * The options of {@link SfGuardrails}.
 *
 * @see {@link GuardrailClassifier}
 * @see {@link GuardrailNerClassifier}
 * @see {@link SfGuardrails}
 */
export interface GuardrailOptions {
  /**
   * Masks private data in text before it leaves the host. Default: `true`.
   */
  isLocalPiiMaskingEnabled?: boolean;
  /**
   * Wraps and scans untrusted text, such as tool results, for prompt injection. Default: `true`.
   */
  isIndirectInjectionShieldEnabled?: boolean;
  /**
   * Cleans a run before it is saved to a trace store. Default: `true`.
   */
  isTraceStoreRedactionEnabled?: boolean;
  /**
   * Replaces values with placeholders that are turned back after the model replies. Default:
   * `false`.
   */
  isReversiblePseudonymizationEnabled?: boolean;
  /**
   * Runs the local classifier on text. Default: `false`.
   */
  isLocalClassifierEnabled?: boolean;
  /**
   * What happens when injection is found. Default: `RequireApprovalOnTools`.
   */
  injectionAction?: GuardrailActionKind;
  /**
   * Makes the random marker that wraps untrusted text. Default: random hex. A test can pass a fixed
   * one.
   */
  nonceFactory?: () => string;
  /**
   * Finding categories that force the turn onto a local model. Default: none; the host opts in.
   */
  localRoutingCategories?: GuardrailCategoryKind[];
  /**
   * The A2UI components a reply may use. Default: none listed.
   */
  allowedA2UiComponents?: string[];
  /**
   * Your own check of text, which adds findings. Default: none.
   */
  customClassifier?: GuardrailClassifier | null;
  /**
   * A classifier that runs a model on the device. Default: none.
   */
  onnxClassifier?: GuardrailNerClassifier | null;
  /**
   * An outside content safety service. Without a working evaluator it is reported as not evaluated.
   */
  contentSafetyFilter?: GuardrailContentSafetyFilter | null;
  /**
   * End the run (`policy_blocked`, code `guardrail.not_evaluated`) when a safety stage did not
   * evaluate. Default `true`; set `false` to continue without the check.
   */
  shouldFailOnNotEvaluated?: boolean;
  /**
   * Patterns of your own to mask. Default: none.
   */
  customPatterns?: GuardrailCustomPiiDescriptor[];
  /**
   * Used by `createRunScope` to reuse patterns that are already compiled. Do not set it.
   */
  _compiledCustomPatterns?: GuardrailRecognizerDescriptor[];
  /**
   * Used by `createRunScope` to share placeholders within one run. Do not set it.
   */
  _scopedPseudonymState?: GuardrailPseudonymState;
  /**
   * Used by `createRunScope` to carry who the run acts for. Do not set it.
   */
  _identity?: GuardrailIdentity | null;
}

/**
 * What the guardrails decided about a piece of text.
 *
 * @see {@link GuardrailNotEvaluatedStage}
 * @see {@link SfGuardrails}
 */
export interface GuardrailResult {
  /**
   * `false` when the content must not go on.
   */
  isAllowed: boolean;
  /**
   * The text after masking and wrapping.
   */
  processedContent: string;
  /**
   * `true` when tool calls must wait for a person's approval.
   */
  shouldRequireToolApproval: boolean;
  /**
   * `true` when the turn must go to a local model.
   */
  requiresLocalModel: boolean;
  /**
   * What the guardrails found.
   */
  findings: GuardrailFinding[];
  /**
   * The safety stages that did not evaluate this content. Left out when every configured stage
   * evaluated.
   */
  notEvaluatedStages?: GuardrailNotEvaluatedStage[];
  /**
   * Set with `notEvaluated` when the pipeline was built with `failOnNotEvaluated`.
   */
  shouldFailOnNotEvaluated?: boolean;
}

/**
 * The part of a JSON Schema that the output check reads.
 *
 * @see {@link SfGuardrails}
 */
export interface GuardrailOutputJsonSchema {
  /**
   * The property names the output must have.
   */
  required?: string[];
  /**
   * The expected type of each property.
   */
  properties?: Record<string, { type?: string } | undefined>;
}
