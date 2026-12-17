import type { PolicyDecision, PolicyIdentity, ToolAuthorizationRule, OpaPolicyEngine, PolicyToolCall } from "./policy-types.js";
import { satisfiesStatic, stripRegoComments, findMatchingCloseBrace, skipRegoSeparators, findRegoLineEnd, parseRegoDefaultStatement, splitRegoBlockBody, areAllRegoConditionsTrue } from "./rego-subset.js";

/**
 * Two-phase tool authorization, approval-actor verification, and declarative Rego-subset policy
 * evaluation.
 * Supported Rego subset grammar:
 * DefaultRule  := "default" "decision" (":=" | "=") ('"approved"' | '"denied"' |
 * '"requires_user_approval"')
 * DecisionRule := "decision" (":=" | "=") ('"approved"' | '"denied"' | '"requires_user_approval"')
 * "{" Condition ((";" | LF) Condition)* "}"
 *   Condition    := ["not"] 'input.identity.roles["' RoleName '"]'
 *                 | Path ("==" | "!=" | ">=" | "<=" | ">" | "<") (Literal | Path)
 *   Path         := "input.toolName" | "input.identity.tenantId" | "input.identity.userId"
 *                 | "input.identity.claims.<key>" | "input.arguments.<key>" | "input.input.<key>"
 * Any statement or condition line outside this grammar throws SyntaxError.
 *
 * @example
 * ```ts
 * import { ToolAuthorizationEnforcer } from "@syncfusion/ai-governance";
 *
 * const enforcer = new ToolAuthorizationEnforcer([
 *   { toolName: "refund_order", requiredRoles: new Set(["finance"]) },
 * ]);
 * const call = { name: "refund_order", input: { orderId: 42 } };
 *
 * const finance = { tenantId: "t1", userId: "u1", roles: new Set(["finance"]) };
 * const support = { tenantId: "t1", userId: "u2", roles: new Set(["support"]) };
 * console.log(await enforcer.evaluatePolicy(call, finance)); // approved
 * console.log(await enforcer.evaluatePolicy(call, support)); // denied
 * ```
 *
 * @see {@link ToolAuthorizationRule}
 * @see {@link OpaPolicyEngine}
 */
export class SfToolAuthorization {
  #policies: Map<string, ToolAuthorizationRule>;
  #opaEngine: OpaPolicyEngine | null;

  /**
   * @param {ToolAuthorizationRule[]} [policies]
   * @param {{evaluate: (toolName: string, args: unknown, identity: TenantIdentityContext) =>
   * Promise<string>|string}} [opaEngine]
   * @see {@link ToolAuthorizationRule}
   * @see {@link OpaPolicyEngine}
   */
  constructor(policies: ToolAuthorizationRule[] = [], opaEngine: OpaPolicyEngine | null = null) {
    this.#policies = new Map(policies.map((policy): [string, ToolAuthorizationRule] => [policy.toolName, policy]));
    this.#opaEngine = opaEngine;
  }

  /**
   * Phase 1: drop every tool whose roles or claims the identity does not satisfy, before the model
   * sees the list.
   *
   * @see {@link PolicyIdentity}
   */
  async filterVisibleTools<T extends { name: string }>(declaredTools: T[], identity: PolicyIdentity): Promise<T[]> {
    return declaredTools.filter((declaration) => {
      const policy = this.#policies.get(declaration.name);
      return !policy || satisfiesStatic(policy, identity);
    });
  }

  /**
   * Phase 2: immediately before the handler, re-check roles, claims, argument validator and
   * declarative policy evaluator.
   *
   * @see {@link PolicyToolCall}
   * @see {@link PolicyIdentity}
   * @see {@link PolicyDecision}
   */
  async evaluatePolicy(call: PolicyToolCall, identity: PolicyIdentity): Promise<PolicyDecision> {
    const opaDecision = await this.#evaluateOpa(call, identity);
    if (opaDecision) return opaDecision;
    const policy = this.#policies.get(call.name);
    if (!policy) return "approved";
    if (!satisfiesStatic(policy, identity)) return "denied";
    if (policy.argumentValidator && !(await policy.argumentValidator(identity, call.input ?? {}))) {
      return "denied";
    }
    const regoDecision = SfToolAuthorization.#evaluateRegoText(policy, call, identity);
    if (regoDecision) return regoDecision;
    if (policy.policyEvaluator) {
      const decision = await policy.policyEvaluator(identity, call.input ?? {});
      return decision === "denied" || decision === "requires_user_approval" ? decision : "approved";
    }
    return "approved";
  }

  async #evaluateOpa(call: PolicyToolCall, identity: PolicyIdentity): Promise<PolicyDecision | null> {
    if (this.#opaEngine?.evaluate) {
      const opaDecision = await this.#opaEngine.evaluate(call.name, call.input ?? {}, identity);
      if (opaDecision === "denied" || opaDecision === "requires_user_approval") return opaDecision;
    }
    return null;
  }

  static #evaluateRegoText(policy: ToolAuthorizationRule, call: PolicyToolCall, identity: PolicyIdentity): PolicyDecision | null {
    const policyText = policy.regoSubsetPolicyText ?? policy.regoPolicyText;
    if (policyText) {
      const regoDecision = SfToolAuthorization.evaluateRegoSubsetPolicy(policyText, call.name, call.input ?? {}, identity);
      if (regoDecision === "denied" || regoDecision === "requires_user_approval") return regoDecision;
    }
    return null;
  }

  /**
   * Evaluates a small policy written in a subset of the Rego language, and says what to do with a
   * tool call.
   *
   * A policy has a default decision (`default decision := "approved"`) and rules
   * (`decision := "denied" { ... }`). A rule applies when all of its conditions are
   * true. A condition can check a role (`input.identity.roles["admin"]`, or `not` that), or compare
   * a value of the call with another value. The last rule that applies
   * wins. Text outside this subset is refused, so a typing mistake cannot silently allow a call.
   *
   * @param {string} regoSubsetPolicyText The policy.
   * @param {string} toolName The tool that is called.
   * @param {object} [args] The input of the call.
   * @param {TenantIdentityContext} [identity] Who is calling.
   * @returns {"approved" | "denied" | "requires_user_approval"} The decision.
   * @throws {SyntaxError} When the policy has a statement or a condition that is not in the
   * supported subset.
   *
   * @example
   * ```js
   * ToolAuthorizationEnforcer.evaluateRegoSubsetPolicy(
   * 'default decision := "approved"\ndecision := "denied" { not input.identity.roles["admin"];
   * input.toolName == "delete_user" }',
   *   "delete_user",
   *   {},
   *   { tenantId: "acme", userId: "u1", roles: new Set(["agent"]), claims: {} },
   * ); // "denied"
   * ```
   * @see {@link PolicyIdentity}
   * @see {@link PolicyDecision}
   */
  static evaluateRegoSubsetPolicy(regoSubsetPolicyText: string | null | undefined, toolName: string, args: unknown = {}, identity: PolicyIdentity | null | undefined = {}): PolicyDecision {
    const stripped = stripRegoComments(String(regoSubsetPolicyText ?? ""));
    let currentDecision: PolicyDecision = "approved";
    let idx = 0;
    while (idx < stripped.length) {
      idx = skipRegoSeparators(stripped, idx);
      if (idx >= stripped.length) break;

      const braceOpen = stripped.indexOf("{", idx);
      const lineEnd = findRegoLineEnd(stripped, idx);

      if (braceOpen < 0 || (lineEnd >= 0 && lineEnd < braceOpen)) {
        const end = lineEnd >= 0 ? lineEnd : stripped.length;
        const stmt = stripped.slice(idx, end).trim();
        idx = end;
        if (!stmt) continue;
        currentDecision = parseRegoDefaultStatement(stmt);
        continue;
      }

      const header = stripped.slice(idx, braceOpen).trim();
      const headerMatch = /^decision\s*:?=\s*"(approved|denied|requires_user_approval)"\s*$/i.exec(header);
      if (!headerMatch) {
        throw new SyntaxError(`Unsupported or unparseable Rego subset block header: '${header}'.`);
      }
      const target = headerMatch[1].toLowerCase() as PolicyDecision;
      const braceClose = findMatchingCloseBrace(stripped, braceOpen);
      if (braceClose < 0) {
        throw new SyntaxError(`Unclosed '{' in Rego subset policy near '${header}'.`);
      }
      const body = stripped.slice(braceOpen + 1, braceClose);
      const lines = splitRegoBlockBody(body, target);
      if (areAllRegoConditionsTrue(lines, toolName, args, identity)) {
        currentDecision = target;
      }
      idx = braceClose + 1;
    }
    return currentDecision;
  }

  /**
   * Tells whether a tool call may run.
   *
   * @param {{name: string, input?: object}} call The call.
   * @param {TenantIdentityContext} identity Who is calling.
   * @returns {Promise<boolean>} `false` when the decision is `denied`. A call that needs approval
   * is allowed here, and is handled by the approval step.
   * @see {@link PolicyToolCall}
   * @see {@link PolicyIdentity}
   */
  async authorizeExecution(call: PolicyToolCall, identity: PolicyIdentity): Promise<boolean> {
    return (await this.evaluatePolicy(call, identity)) !== "denied";
  }

  /**
   * Tells whether a tool is offered to outside MCP clients: its policy has `exposeViaMcp` set.
   *
   * @param {string} toolName The tool.
   * @returns {boolean} `true` when it is exposed.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  isExposedViaMcp(toolName: string): boolean {
    return Boolean(this.#policies.get(toolName)?.isExposedViaMcp);
  }

  /**
   * Tells whether the policy of a tool opts it out of the approval an MCP call needs by default.
   *
   * @param {string} toolName The tool.
   * @returns {boolean} `true` when the policy sets `isMcpApprovalSkipped`.
   * @see {@link ToolAuthorizationRule}
   */
  isMcpApprovalSkipped(toolName: string): boolean {
    return Boolean(this.#policies.get(toolName)?.isMcpApprovalSkipped);
  }

  /**
   * Verify that the approving actor belongs to the same tenant, holds any required
   * approval role, and respects self-approval rules.
   *
   * @see {@link PolicyIdentity}
   */
  async authorizeApproval(toolName: string, initiator: PolicyIdentity | null | undefined, approver: PolicyIdentity | null | undefined): Promise<boolean> {
    if (!initiator?.tenantId || !approver?.tenantId) return false;
    if (initiator.tenantId !== approver.tenantId) return false;
    const policy = this.#policies.get(toolName);
    if (!policy) return true;
    if (policy.isSelfApprovalAllowed !== true && initiator.userId === approver.userId) return false;
    if (policy.approvalRole && !approver.roles?.has(policy.approvalRole)) return false;
    return true;
  }
}
