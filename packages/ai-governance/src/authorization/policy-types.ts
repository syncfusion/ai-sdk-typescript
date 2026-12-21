import type { ToolReversibilityKind } from "@syncfusion/ai-contract";

/**
 * @typedef {object} TenantIdentityContext
 * @property {string} tenantId
 * @property {string} userId
 * @property {ReadonlySet<string>} roles
 * @property {Readonly<Record<string, string>>} claims
 * @property {string} [delegatedAccessToken] A token for calling downstream services as the user.
 * Treat it as a secret: the SDK never logs it or writes it to a run record, span or audit record.
 *
 * @typedef {object} ToolAuthorizationRule
 * @property {string} toolName
 * @property {ReadonlySet<string>} [requiredRoles] the identity needs at least one of these roles
 * @property {Readonly<Record<string, string>>} [requiredClaims] the identity needs every claim,
 * with an equal value
 * @property {(identity: TenantIdentityContext, input: unknown) => boolean | Promise<boolean>}
 * [argumentValidator]
 * @property {string} [approvalRole]
 * @property {boolean} [isSelfApprovalAllowed]
 * @property {string} [regoSubsetPolicyText]
 * @property {string} [regoPolicyText]
 */

/**
 * The decision about a tool call.
 *
 * @see {@link ToolAuthorizationRule}
 */
export type PolicyDecision = "approved" | "denied" | "requires_user_approval";

/**
 * Who makes a call, as the policies read it.
 *
 * @see {@link ToolAuthorizationRule}
 * @see {@link OpaPolicyEngine}
 * @see {@link McpServerEntityGraph}
 */
export type PolicyIdentity = {
  /**
   * The tenant of the caller.
   */
  tenantId?: string;
  /**
   * The user.
   */
  userId?: string;
  /**
   * The roles of the user.
   */
  roles?: Set<string>;
  /**
   * The claims of the user.
   */
  claims?: Record<string, unknown>;
};

/**
 * The rules for one tool.
 *
 * @see {@link PolicyIdentity}
 * @see {@link PolicyDecision}
 */
export interface ToolAuthorizationRule {
  /**
   * The tool the rule is for.
   */
  toolName: string;
  /**
   * The caller needs at least one of these roles.
   */
  requiredRoles?: Set<string>;
  /**
   * Claims the caller must have, with their values.
   */
  requiredClaims?: Record<string, unknown>;
  /**
   * Checks the arguments of a call. A call it rejects is denied.
   */
  argumentValidator?(identity: PolicyIdentity, input: unknown): boolean | Promise<boolean>;
  /**
   * A policy in the supported Rego subset.
   */
  regoSubsetPolicyText?: string;
  /**
   * A full Rego policy, evaluated by the {@link OpaPolicyEngine}.
   */
  regoPolicyText?: string;
  /**
   * Your own decision for a call.
   */
  policyEvaluator?(identity: PolicyIdentity, input: unknown): PolicyDecision | Promise<PolicyDecision>;
  /**
   * `true` offers the tool through the MCP server.
   */
  isExposedViaMcp?: boolean;
  /**
   * Opts the tool out of the approval an MCP call needs by default. Defaults to `false`: a tool
   * called through the MCP server waits for a person's approval.
   */
  isMcpApprovalSkipped?: boolean;
  /**
   * `true` lets the user who started a call also approve it. Default `false`: self-approval is
   * denied unless the policy opts in.
   */
  isSelfApprovalAllowed?: boolean;
  /**
   * The role an approver needs.
   */
  approvalRole?: string;
}

/**
 * An engine that decides in place of the policies of the enforcer, or in addition to them.
 *
 * @see {@link PolicyIdentity}
 */
export interface OpaPolicyEngine {
  /**
   * Evaluates a call against a Rego policy and returns the decision text, or nothing.
   */
  evaluate?(toolName: string, input: unknown, identity: PolicyIdentity): string | null | undefined | Promise<string | null | undefined>;
}

/**
 * A tool call, as the policies read it.
 *
 * @see {@link TenantIsolationKind}
 */
export interface PolicyToolCall {
  /**
   * The tool name.
   */
  name: string;
  /**
   * The arguments of the call.
   */
  input?: unknown;
}

/**
 * The decision of the OPA adapter.
 *
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export interface OpaDecision {
  isAllowed: boolean;
  isApprovalRequired: boolean;
  reason: string | null;
}

/**
 * Who asks, as the OPA adapter reads it. Both spellings are read.
 *
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export interface OpaIdentity {
  tenantId?: string;
  TenantId?: string;
  roles?: Iterable<string>;
  Roles?: Iterable<string>;
}

/**
 * The tool the OPA adapter decides about. Both spellings are read.
 *
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export interface OpaToolDeclaration {
  toolReversibility?: ToolReversibilityKind;
  ToolReversibilityKind?: ToolReversibilityKind;
  mutation?: string;
  Mutation?: string;
  requiresApproval?: boolean;
  NeedsApproval?: boolean;
}

/**
 * Decides what a tool may do for an identity.
 *
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export type OpaEvaluator = (identity: OpaIdentity | null | undefined, declaration: OpaToolDeclaration | null | undefined, args?: unknown) => OpaDecision;
