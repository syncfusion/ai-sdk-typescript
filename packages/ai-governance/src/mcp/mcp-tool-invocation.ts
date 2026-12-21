import { TenantIdentityScope } from "@syncfusion/ai-contract";
import type { TenantIdentityContext, ToolDeclaration } from "@syncfusion/ai-contract";
import { COMPLIANCE_AUDIT_EVENT_KINDS } from "../audit/audit-types.js";
import type { PolicyDecision, PolicyIdentity } from "../authorization/policy-types.js";
import type { McpServerContext } from "./mcp-context.js";
import { emitAudit, validateOAuthScopes } from "./mcp-audit.js";
import type { McpServerTool, McpServerToolCall, McpServerInvokeOptions, McpServerToolMessage } from "./mcp-types.js";
import { TenantIsolationGuard } from "../policy/tenant-isolation.js";

export async function listTools(ctx: McpServerContext, identity: PolicyIdentity | null | undefined): Promise<ToolDeclaration[]> {
  const { tools, authorization, multiTenantMode } = ctx;
  TenantIsolationGuard.requireTenantId(identity?.tenantId, multiTenantMode);
  if (!validateOAuthScopes(ctx, identity)) {
    throw new Error("Missing required OAuth 2.1 scope for MCP server access.");
  }
  const mcpDeclared = [...tools.values()]
    .filter((t) => t.isExposed || authorization?.isExposedViaMcp?.(t.name))
    .map(({ handler: _h, ...decl }): ToolDeclaration => decl);
  return authorization ? authorization.filterVisibleTools(mcpDeclared, identity as PolicyIdentity) : mcpDeclared;
}

export async function invokeTool(ctx: McpServerContext, call: McpServerToolCall, identity: PolicyIdentity | null | undefined, { isUserApproved: userApproved = false, approverIdentity = null, runId }: McpServerInvokeOptions = {}): Promise<McpServerToolMessage> {
  const { tools, multiTenantMode, newId } = ctx;
  TenantIsolationGuard.requireTenantId(identity?.tenantId, multiTenantMode);
  const activeRunId = runId ?? newId();
  if (!validateOAuthScopes(ctx, identity)) {
    await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ToolAuthorizationDenied, { id: call.id, reason: "oauth_scope_missing" }, { toolName: call.name, approved: false });
    return { role: "tool", toolCallId: call.id, toolName: call.name, failed: true, text: "Missing required OAuth 2.1 scope for MCP tool invocation." };
  }
  const visible = await listTools(ctx, identity);
  const tool = tools.get(call.name);
  if (!tool || !visible.some((d) => d.name === call.name)) {
    await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ToolAuthorizationDenied, { id: call.id, input: call.input }, { toolName: call.name, approved: false });
    return { role: "tool", toolCallId: call.id, toolName: call.name, failed: true, text: `Tool '${call.name}' is not exposed or visible via MCP.` };
  }

  const decision = await evaluateDecision(ctx, call, identity);
  if (decision === "denied") {
    await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ToolAuthorizationDenied, { id: call.id, input: call.input }, { toolName: call.name, approved: false });
    return { role: "tool", toolCallId: call.id, toolName: call.name, failed: true, text: `Tool '${call.name}' is not authorized for the current identity.` };
  }

  const approvalFailure = await requireApproval(ctx, call, identity, tool, decision, { userApproved, approverIdentity }, activeRunId);
  if (approvalFailure) return approvalFailure;

  await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ToolAuthorized, { id: call.id, input: call.input }, { toolName: call.name, approved: true });
  return runToolAndScan(ctx, call, identity, tool, activeRunId);
}

async function evaluateDecision(ctx: McpServerContext, call: McpServerToolCall, identity: PolicyIdentity | null | undefined): Promise<PolicyDecision> {
  const { authorization } = ctx;
  return authorization
    ? authorization.evaluatePolicy
      ? await authorization.evaluatePolicy({ ...call, input: call.input }, identity as PolicyIdentity)
      : (await authorization.authorizeExecution?.({ ...call, input: call.input }, identity as PolicyIdentity))
        ? "approved"
        : "denied"
    : "approved";
}

// Returns the message that ends the call, or null when the call may run.
async function requireApproval(ctx: McpServerContext, call: McpServerToolCall, identity: PolicyIdentity | null | undefined, tool: McpServerTool, decision: PolicyDecision, approval: { userApproved: boolean; approverIdentity: PolicyIdentity | null }, activeRunId: string): Promise<McpServerToolMessage | null> {
  const { authorization } = ctx;
  const { userApproved, approverIdentity } = approval;
  // An MCP call needs a person's approval unless the policy of the tool opts out.
  const isApprovalRequired = tool.requiresApproval || decision === "requires_user_approval" || !authorization?.isMcpApprovalSkipped?.(tool.name);
  if (isApprovalRequired) {
    if (!authorization?.authorizeApproval) {
      // D-090: without an approval enforcer nobody can vouch for the approver, so the call
      // never runs.
      await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ApprovalRequested, { id: call.id, input: call.input }, { toolName: call.name });
      return { role: "tool", toolCallId: call.id, toolName: call.name, failed: true, text: "approval_not_configured" };
    }
    if (!userApproved) {
      await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ApprovalRequested, { id: call.id, input: call.input }, { toolName: call.name });
      return { role: "tool", toolCallId: call.id, toolName: call.name, partial: true, text: "requires_user_approval" };
    }
    const actor = (approverIdentity ?? identity) as PolicyIdentity;
    if (!(await authorization.authorizeApproval(call.name, identity as PolicyIdentity, actor))) {
      await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ApprovalDecided, { id: call.id, approved: false }, { toolName: call.name, approvalActorId: actor.userId, approved: false });
      return { role: "tool", toolCallId: call.id, toolName: call.name, failed: true, text: `Approver '${actor.userId}' is not authorized to approve tool '${call.name}'.` };
    }
    await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ApprovalDecided, { id: call.id, approved: true }, { toolName: call.name, approvalActorId: actor.userId, approved: true });
  }
  return null;
}

async function runToolAndScan(ctx: McpServerContext, call: McpServerToolCall, identity: PolicyIdentity | null | undefined, tool: McpServerTool, activeRunId: string): Promise<McpServerToolMessage> {
  const { guardrails } = ctx;
  const rawOutput = String((await TenantIdentityScope.run(identity as TenantIdentityContext, () => tool.handler((call.input ?? {}) as Parameters<McpServerTool["handler"]>[0]))) ?? "");
  let processed = rawOutput;
  if (guardrails && processed) {
    const inspected = await guardrails.inspectUntrustedData(`mcp:${call.name}`, processed);
    processed = inspected.processedContent;
    if (inspected.findings.length > 0) {
      await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.GuardrailTriggered, { findings: inspected.findings }, { toolName: call.name });
    }
    if (!inspected.isAllowed) {
      return { role: "tool", toolCallId: call.id, toolName: call.name, failed: true, text: "policy_blocked" };
    }
  }
  await emitAudit(ctx, activeRunId, identity, COMPLIANCE_AUDIT_EVENT_KINDS.ToolExecuted, { id: call.id, result: processed }, { toolName: call.name });
  return { role: "tool", toolCallId: call.id, toolName: call.name, text: processed };
}
