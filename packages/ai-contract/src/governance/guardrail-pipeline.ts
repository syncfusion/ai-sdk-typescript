import type { RunnerIdentity } from "../run-record/runner-identity.js";

/**
 * The verdict of a guardrail check.
 *
 * @see {@link GuardrailFinding}
 * @see {@link tool}
 * @see {@link GuardrailPipeline}
 */
export interface GuardrailInspectionResult {
  /**
   * `false` when the content must not go on.
   */
  isAllowed: boolean;
  /**
   * The content after masking or cleaning. Equal to the input when nothing changed.
   */
  processedContent: string;
  /**
   * The problems found. Empty when there are none.
   */
  findings: GuardrailFinding[];
  /**
   * `true` when every tool call of the run must wait for a person. Absent means no.
   */
  shouldRequireToolApproval?: boolean;
  /**
   * `true` when only a local model may see the content. Absent means no.
   */
  requiresLocalModel?: boolean;
  /**
   * Safety stages that did not look at the content, by stage name and reason
   * (gs1-honest-safety-results).
   */
  notEvaluatedStages?: Array<{ stage: string; reason: string }>;
  /**
   * The guardrails asked to end the run when a stage did not evaluate.
   */
  shouldFailOnNotEvaluated?: boolean;
}

/**
 * Inspects what goes into and comes out of a run.
 *
 * @see {@link RunnerIdentity}
 * @see {@link GuardrailInspectionResult}
 */
export interface GuardrailPipeline {
  /**
   * Returns the guardrails to use for one run, so the run keeps its own state.
   *
   * @param identity Who the run acts for.
   * @returns The guardrails for that run.
   */
  createRunScope?(identity?: RunnerIdentity | null): GuardrailPipeline;
  /**
   * Checks the text a user sent.
   *
   * @param text The user's text.
   * @param identity Who the run acts for.
   * @returns The verdict.
   */
  inspectInput(text: string, identity?: RunnerIdentity | null): GuardrailInspectionResult | Promise<GuardrailInspectionResult>;
  /**
   * Checks data that came from outside, such as a document or a tool result.
   *
   * @param source Where the data came from.
   * @param content The data.
   * @returns The verdict.
   */
  inspectUntrustedData(source: string, content: string): GuardrailInspectionResult | Promise<GuardrailInspectionResult>;
  /**
   * Checks the text the model wrote.
   *
   * @param output The model's text.
   * @param expectedJsonSchema The schema the text must follow, when the run has an output schema.
   * @param identity Who the run acts for.
   * @returns The verdict.
   */
  inspectOutput(
    output: string,
    expectedJsonSchema?: unknown,
    identity?: RunnerIdentity | null,
  ): GuardrailInspectionResult | Promise<GuardrailInspectionResult>;
}

/**
 * The kind of problem a guardrail found.
 *
 * @see {@link GuardrailFinding}
 */
export type GuardrailCategoryKind = "PII" | "Secret" | "PromptInjection" | "IndirectInjection" | "MarkdownExfil" | "SchemaInvalid";

/**
 * How serious a guardrail finding is.
 *
 * @see {@link GuardrailFinding}
 */
export type GuardrailSeverity = "Low" | "Medium" | "High" | "Critical";

/**
 * What a guardrail did about a finding.
 *
 * @see {@link GuardrailFinding}
 */
export type GuardrailActionKind = "Allow" | "Mask" | "Sanitize" | "RequireApprovalOnTools" | "BlockRun";

/**
 * One problem a guardrail found, the rule that found it, its severity and what was done.
 *
 * @see {@link GuardrailCategoryKind}
 * @see {@link GuardrailSeverity}
 * @see {@link GuardrailInspectionResult}
 */
export interface GuardrailFinding {
  /**
   * The id of the rule that found the problem.
   */
  ruleId: string;
  /**
   * The kind of problem.
   */
  category: GuardrailCategoryKind;
  /**
   * How serious it is.
   */
  severity: GuardrailSeverity;
  /**
   * What the guardrail did about it.
   */
  actionTaken: GuardrailActionKind;
  /**
   * A description of the problem, with no sensitive data in it.
   */
  description: string;
}
