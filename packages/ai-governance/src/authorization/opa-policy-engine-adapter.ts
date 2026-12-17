import type { OpaDecision, OpaIdentity, OpaToolDeclaration, OpaEvaluator } from "./policy-types.js";
import type { GuardrailEvaluationState } from "../guardrails/guardrail-types.js";

/**
 * Connects an Open Policy Agent (OPA) style policy to the tool authorization, with a safe default
 * when no policy engine is given.
 *
 * The default rule refuses a call with no tenant, and asks for approval for a destructive tool or
 * one that cannot be undone, unless the caller is an admin.
 *
 * @see {@link GuardrailEvaluationState}
 */
export class OpaPolicyEngineAdapter {
  #evaluator: OpaEvaluator;
  #hasHostEvaluator: boolean;

  /**
   * @param {object} [options]
   * @param {((identity: object, declaration: object, args: object | null) => {allowed: boolean,
   * requiresApproval: boolean, reason: string | null}) | null} [options.evaluator] Decides for a
   * call. The default rule is used when it is left out.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  constructor({ evaluator = null }: { evaluator?: OpaEvaluator | null } = {}) {
    this.#hasHostEvaluator = evaluator !== null;
    this.#evaluator = evaluator ?? OpaPolicyEngineAdapter.#defaultRegoEvaluator;
  }

  /**
   * Says whether a host evaluator decides. Without one, the built-in rule decides, which is
   * `not_evaluated` with the reason `rules_fallback`, and its reasons start with `rules.opa:`.
   *
   * @returns {{state: string, reason?: string}} The state.
   * @see {@link GuardrailEvaluationState}
   */
  evaluationState(): GuardrailEvaluationState {
    return this.#hasHostEvaluator ? { state: "evaluated" } : { state: "not_evaluated", reason: "rules_fallback" };
  }

  /**
   * Decides what to do with a tool call.
   *
   * @param {object} identity Who is calling.
   * @param {object} declaration The declaration of the tool.
   * @param {object | null} [args] The input of the call.
   * @returns {{allowed: boolean, requiresApproval: boolean, reason: string | null}} The decision.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  evaluatePolicy(identity: OpaIdentity | null | undefined, declaration: OpaToolDeclaration | null | undefined, args: unknown = null): OpaDecision {
    return this.#evaluator(identity, declaration, args);
  }

  static #defaultRegoEvaluator(identity: OpaIdentity | null | undefined, declaration: OpaToolDeclaration | null | undefined): OpaDecision {
    const tenantId = identity?.tenantId ?? identity?.TenantId ?? "";
    if (!String(tenantId).trim()) {
      return { isAllowed: false, isApprovalRequired: false, reason: "rules.opa:deny:missing_tenant_id" };
    }
    const roles = [...(identity?.roles ?? identity?.Roles ?? [])].map((r) => String(r).toLowerCase());
    const reversibility = String(declaration?.toolReversibility ?? declaration?.ToolReversibilityKind ?? "").toLowerCase();
    const mutation = String(declaration?.mutation ?? declaration?.Mutation ?? "read-only").toLowerCase();
    if ((reversibility === "irreversible-external" || mutation === "destructive") && !roles.includes("admin")) {
      return { isAllowed: true, isApprovalRequired: true, reason: "rules.opa:require_approval:destructive_non_admin" };
    }
    return {
      isAllowed: true,
      isApprovalRequired: Boolean(declaration?.requiresApproval ?? declaration?.NeedsApproval),
      reason: null,
    };
  }
}
