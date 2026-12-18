/** Passes A2UI errors to the guardrails. */
import type { GuardrailFinding, GuardrailSeverity, RunSpan } from "@syncfusion/ai-contract";
import { A2UiPolicyDiagnosticCard } from "./a2ui-types.js";
import type { A2UiErrorInput, A2UiErrorRecord } from "./a2ui-types.js";

/**
 * Turns an error from an AI-generated interface into a safe record for the guardrails.
 *
 * Errors can hold details that should not be shown. This class replaces them with a short, safe
 * reason, picks a rule and
 * a severity (an unapproved component is `High`, a render failure is `Medium`), and builds the
 * span, the finding and the
 * diagnostic card that the run record needs.
 *
 *
 *
 * @example
 * ```ts
 * import { A2UiErrorGuardrailBridge } from "@syncfusion/ai-core/ui";
 *
 * const errorRecord = A2UiErrorGuardrailBridge.record("run-1", "Unknown component Foo", "s1");
 * console.log(errorRecord.guardrailFinding.ruleId); // a2ui.render.failure
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiErrorGuardrailBridge {
  /**
   * Builds the guardrail record for a surface error.
   *
   * @param {string} runId The run. `run-1` is used when it is left out.
   * @param {string | Error | {code?: string, message?: string, componentType?: string}} errorInput
   * The error: a message, an `Error`, or an error object.
   * @param {string} [surfaceId="default-surface"] The surface.
   * @param {string} [componentStack] The component stack, for an error caught by an error boundary.
   * Only its first line is used.
   * @returns {{runId: string, surfaceId: string, guardrailSpan: object, guardrailFinding: object,
   * diagnosticCard: A2UiPolicyDiagnosticCard}} The record.
   * @see {@link SfRunner}
   */
  static record(
    runId: string | null | undefined,
    errorInput: A2UiErrorInput | null | undefined,
    surfaceId = "default-surface",
    componentStack: string | null | undefined = undefined,
  ): A2UiErrorRecord {
    let ruleId = "a2ui.render.failure";
    let severity: GuardrailSeverity = "Medium";
    let disallowedType = "unknown";
    let safeReason = `A2UI surface '${surfaceId}' reported a render error.`;

    if (typeof errorInput === "string") {
      const trimmed = errorInput.trim();
      if (trimmed.toLowerCase().startsWith("unknown component type")) {
        ruleId = "a2ui.catalog.whitelist";
        severity = "High";
        const idx = trimmed.indexOf(":");
        disallowedType = idx >= 0 ? trimmed.slice(idx + 1).trim() : "unknown";
        safeReason = `Blocked unapproved A2UI component '${disallowedType}' on surface '${surfaceId}'.`;
      } else {
        safeReason = trimmed;
      }
    } else if (errorInput instanceof Error) {
      ruleId = "a2ui.render.failure";
      severity = "Medium";
      safeReason = componentStack
        ? `A2UI component boundary caught an exception on surface '${surfaceId}' (${String(componentStack).trim().split("\n")[0]}).`
        : `A2UI component boundary caught an exception on surface '${surfaceId}'.`;
    } else if (errorInput && typeof errorInput === "object") {
      const code = String(errorInput.code ?? errorInput.Code ?? "").trim().toUpperCase();
      const msg = errorInput.message ?? errorInput.Message ?? null;
      const comp = errorInput.componentType ?? errorInput.component ?? null;
      if (comp) disallowedType = String(comp);
      if (code === "UNKNOWN_COMPONENT_TYPE" || code === "UNSUPPORTED_COMPONENT") {
        ruleId = "a2ui.catalog.whitelist";
        severity = "High";
        safeReason = msg ?? `Blocked unapproved A2UI component '${disallowedType}' on surface '${surfaceId}'.`;
      } else {
        ruleId = "a2ui.schema.invalid";
        severity = "High";
        safeReason = msg ?? `A2UI schema validation failed ('${code}') on surface '${surfaceId}'.`;
      }
    }

    const guardrailSpan: RunSpan = { kind: "guardrail", startOffset: 0, state: "error" };
    const guardrailFinding: GuardrailFinding = {
      ruleId,
      category: "SchemaInvalid",
      severity,
      actionTaken: "Sanitize",
      description: safeReason,
    };
    const diagnosticCard = new A2UiPolicyDiagnosticCard({
      id: surfaceId,
      disallowedComponentType: disallowedType,
      reason: safeReason,
    });
    return {
      runId: runId ?? "run-1",
      surfaceId,
      guardrailSpan,
      guardrailFinding,
      diagnosticCard,
    };
  }
}

/**
 * Builds the guardrail record for an error in an AI-generated interface. It is
 * `A2UiErrorGuardrailBridge.record`.
 *
 * @param {string} runId The run.
 * @param {string | Error | object} errorInput The error.
 * @param {string} [surfaceId="default-surface"] The surface.
 * @param {string} [componentStack] The component stack.
 * @returns {object} The record.
 *
 * @example
 * ```js
 * const record = recordA2UiError(run.id, "Unknown component type: Video", "surface-1");
 * // record.guardrailFinding.ruleId === "a2ui.catalog.whitelist"
 * ```
 *
 * @see {@link SfRunner}
 */
export function recordA2UiError(
  runId: string | null | undefined,
  errorInput: A2UiErrorInput | null | undefined,
  surfaceId = "default-surface",
  componentStack: string | null | undefined = undefined,
): A2UiErrorRecord {
  return A2UiErrorGuardrailBridge.record(runId, errorInput, surfaceId, componentStack);
}

// ============================================================================
// ChangeReviewViewModel, InlinePromptViewModel, ArtifactWorkspaceViewModel
// ============================================================================
