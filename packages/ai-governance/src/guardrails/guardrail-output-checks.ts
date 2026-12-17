import type { GuardrailOutputJsonSchema } from "./guardrail-types.js";

// Copy of the Core helper so Governance depends on Contract only (v1-governance-independence).
function getJsonSchemaType(value: string | number | boolean | object | null | undefined): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number" && Number.isInteger(value)) return "integer";
  return typeof value;
}

export function matchesExpectedSchema(assistantOutput: string, expectedJsonSchema: GuardrailOutputJsonSchema): boolean {
  let parsed: Record<string, string | number | boolean | object | null> | undefined;
  let validJson = true;
  try {
    parsed = JSON.parse(assistantOutput);
  } catch {
    validJson = false;
  }
  if (validJson) {
    const missing = (expectedJsonSchema.required ?? []).filter((key) => parsed?.[key] === undefined);
    const wrongType = Object.entries(expectedJsonSchema.properties ?? {}).filter(
      ([key, def]) => parsed?.[key] !== undefined && def?.type && getJsonSchemaType(parsed[key]) !== def.type,
    );
    validJson = missing.length === 0 && wrongType.length === 0;
  }
  return validJson;
}

/**
 * @typedef {"Allow"|"Mask"|"Sanitize"|"RequireApprovalOnTools"|"BlockRun"} GuardrailActionKind
 *
 * @typedef {object} GuardrailFinding
 * @property {string} ruleId
 * @property {"PII"|"Secret"|"PromptInjection"|"IndirectInjection"|"MarkdownExfil"|"SchemaInvalid"}
 * category
 * @property {"Low"|"Medium"|"High"|"Critical"} severity
 * @property {GuardrailActionKind} actionTaken
 * @property {string} description
 *
 * @typedef {object} GuardrailInspectionResult
 * @property {boolean} isAllowed
 * @property {string} processedContent
 * @property {boolean} forceRequireApprovalOnTools
 * @property {boolean} forceRouteToLocalModel
 * @property {GuardrailFinding[]} findings
 *
 * @typedef {object} GuardrailsPipelineContract
 * @property {(promptText: string, identity: import("./governance.js").TenantIdentityContext) =>
 * Promise<GuardrailInspectionResult>} inspectInput
 * @property {(sourceIdentifier: string, untrustedContent: string) =>
 * Promise<GuardrailInspectionResult>} inspectUntrustedData
 * @property {(assistantOutput: string, expectedJsonSchema?: Record<string, unknown>) =>
 * Promise<GuardrailInspectionResult>} inspectOutput
 * @property {(run: object) => object} redactRunForTraceStore
 */

/** @internal */
export function findUnapprovedA2UiComponent(output: string, allowedSet: Set<string>): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return null;
  }
  const walk = (node: unknown): string | null => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item);
        if (found) return found;
      }
      return null;
    }
    const record = node as Record<string, unknown>;
    if (typeof record.componentType === "string" && !allowedSet.has(record.componentType)) {
      return record.componentType;
    }
    for (const child of Object.values(record)) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  return walk(parsed);
}
