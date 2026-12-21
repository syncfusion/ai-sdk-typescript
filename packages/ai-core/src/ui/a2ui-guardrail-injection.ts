// Turns a UI error into a deduplicated guardrail span, finding and diagnostic card
// on a run record.
import type { RunRecord, RunSpan } from "@syncfusion/ai-contract";
import { A2UiErrorGuardrailBridge } from "./a2ui-error-guardrail-bridge.js";
import type { A2UiErrorInput, A2UiErrorRecord } from "./a2ui-types.js";

const ERROR_TYPES: Record<string, string> = {
  "a2ui.catalog.whitelist": "validation_error",
  "a2ui.schema.invalid": "schema_error",
  "a2ui.render.failure": "render_error",
};
const SEVERITIES: Record<string, string> = { Low: "warning", Medium: "warning", High: "error", Critical: "critical" };
const REMEDIATION: Record<string, string> = {
  validation_error: "Verify the component type is in the approved catalog and its prop types are valid.",
  schema_error: "Update the surface content to match the A2UI schema.",
  render_error: "Check the component for runtime exceptions and the props it receives.",
};

function hash(text: string) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/**
 * Builds the diagnostic card for a guardrail record: the policy card plus an id, a summary and a
 * remediation.
 *
 * @param {object} record The result of `A2UiErrorGuardrailBridge.record`.
 * @param {string} errorType `validation_error`, `schema_error` or `render_error`.
 * @param {string} cardId The id of the card.
 */
/**
 * The card that explains an error in an AI-generated interface.
 *
 * @see {@link SfRunner}
 */
export interface A2UiGuardrailDiagnosticCard {
  /**
   * The surface that failed.
   */
  surfaceId: string;
  /**
   * The component type that is not allowed, or an empty string.
   */
  disallowedComponentType: string;
  /**
   * The reason.
   */
  reason: string;
  /**
   * The guardrail rule that matched.
   */
  ruleId: string;
  /**
   * The card, derived from the error so the same error gets the same id.
   */
  id: string;
  /**
   * validation_error, schema_error or render_error.
   */
  errorType: string;
  /**
   * What went wrong.
   */
  summary: string;
  /**
   * How to fix it.
   */
  remediation: string;
}

/**
 * The part of a run that a guardrail span is added to.
 *
 * @see {@link SfRunner}
 */
export type A2UiGuardrailRun = Pick<RunRecord, "id" | "spans" | "guardrailFindings">;

/**
 * What `injectA2UiGuardrail` returns: the run with the span added, the card and the span.
 *
 * @see {@link SfRunner}
 */
export interface A2UiInjectionResult<R extends A2UiGuardrailRun = RunRecord> {
  /**
   * A copy of the run with the error added.
   */
  run: R;
  /**
   * The diagnostic card.
   */
  card: A2UiGuardrailDiagnosticCard;
  /**
   * The guardrail span that records the error.
   */
  span: RunSpan;
  /**
   * true when the same error was already on the run, so only its occurrence count went up.
   */
  isDuplicate: boolean;
}

/**
 * The options of `injectA2UiGuardrail`.
 *
 * @see {@link SfRunner}
 */
export interface A2UiGuardrailInjectionOptions {
  /**
   * The id of the surface. Default: none.
   */
  surfaceId?: string;
  /**
   * The component stack. Default: none.
   */
  componentStack?: string | null;
  /**
   * The component. Default: none.
   */
  component?: string;
  /**
   * The source. Default: none.
   */
  source?: string;
  /**
   * The timestamp. Default: none.
   */
  timestamp?: string;
}

/**
 * Builds a diagnostic card from an A2UI error record, with the error type, a summary and a
 * remediation hint.
 *
 * @example
 * ```ts
 * import { A2UiErrorGuardrailBridge, generateDiagnosticCard } from "@syncfusion/ai-core/ui";
 *
 * const errorRecord = A2UiErrorGuardrailBridge.record("run-1", "Unknown component Foo", "s1");
 * const card = generateDiagnosticCard(errorRecord, "render", "card-1");
 * console.log(card.id, card.errorType); // card-1 render
 * ```
 *
 * @param record The record.
 * @param errorType The error type.
 * @param cardId The id of the card.
 *
 * @see {@link SfRunner}
 */
export function generateDiagnosticCard(
  record: Pick<A2UiErrorRecord, "diagnosticCard" | "guardrailFinding">,
  errorType: string,
  cardId: string,
): A2UiGuardrailDiagnosticCard {
  return {
    ...record.diagnosticCard,
    id: cardId,
    errorType,
    summary: record.guardrailFinding.description,
    remediation: REMEDIATION[errorType] ?? REMEDIATION.render_error,
  };
}

/**
 * Adds a UI error to a run as a guardrail span and finding. The same error again (same type,
 * component, surface and reason)
 * raises `sf.ai.a2ui.occurrences` on the first span and adds nothing else.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { injectA2UiGuardrail } from "@syncfusion/ai-core/ui";
 *
 * const model = { complete: async () => ({ text: "Rome." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const result = injectA2UiGuardrail(record, "Unknown component Foo", { surfaceId: "s1" });
 * console.log(result.isDuplicate, result.run.spans.length); // false 2
 * ```
 *
 * @param {object} run The run record. It is not changed.
 * @param {string | Error | object} errorInput The error.
 * @param {object} [options]
 * @param {string} [options.surfaceId] The surface.
 * @param {string} [options.componentStack] The component stack of an error boundary.
 * @param {string} [options.component] The renderer or schema component. Defaults to the disallowed
 * component type or `unknown`.
 * @param {string} [options.source] `renderer`, `schema` or `session`.
 * @param {string} [options.timestamp] When the error happened. Defaults to now.
 * @returns {{run: object, card: object, span: object, duplicate: boolean}} The new run, the card,
 * the span and whether it was a repeat.
 *
 * @see {@link SfRunner}
 */
export function injectA2UiGuardrail<R extends A2UiGuardrailRun>(
  run: R,
  errorInput: A2UiErrorInput | null | undefined,
  { surfaceId = "default-surface", componentStack, component, source, timestamp }: A2UiGuardrailInjectionOptions = {},
): A2UiInjectionResult<R> {
  const record = A2UiErrorGuardrailBridge.record(run.id, errorInput, surfaceId, componentStack);
  const errorType = ERROR_TYPES[record.guardrailFinding.ruleId] ?? "render_error";
  const componentName = component ?? (record.diagnosticCard.disallowedComponentType || "unknown");
  const signature = hash(`${errorType}|${componentName}|${surfaceId}|${record.guardrailFinding.description}`);
  const cardId = `diag-${signature}`;
  const card = generateDiagnosticCard(record, errorType, cardId);
  const spans = [...(run.spans ?? [])];
  const existing = spans.findIndex((s) => s.kind === "guardrail" && s.attributes?.["sf.ai.a2ui.signature"] === signature);
  if (existing >= 0) {
    const prior = spans[existing];
    const count = Number(prior.attributes?.["sf.ai.a2ui.occurrences"] ?? "1") + 1;
    spans[existing] = { ...prior, attributes: { ...prior.attributes, "sf.ai.a2ui.occurrences": String(count) } };
    return { run: { ...run, spans }, card, span: spans[existing], isDuplicate: true };
  }
  const span: RunSpan = {
    ...record.guardrailSpan,
    startOffset: spans.length,
    attributes: {
      "sf.ai.a2ui.signature": signature,
      "sf.ai.a2ui.errorType": errorType,
      "sf.ai.a2ui.severity": SEVERITIES[record.guardrailFinding.severity] ?? "error",
      "sf.ai.a2ui.component": componentName,
      "sf.ai.a2ui.source": source ?? (errorType === "schema_error" ? "schema" : "renderer"),
      "sf.ai.a2ui.timestamp": timestamp ?? new Date().toISOString(),
      "sf.ai.a2ui.diagnosticCardId": cardId,
      "sf.ai.a2ui.occurrences": "1",
    },
  };
  return {
    run: { ...run, spans: [...spans, span], guardrailFindings: [...(run.guardrailFindings ?? []), record.guardrailFinding] },
    card,
    span,
    isDuplicate: false,
  };
}
