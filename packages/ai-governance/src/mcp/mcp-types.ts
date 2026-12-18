import type { ToolDeclaration, ToolAuthorizationPolicy, GuardrailPipeline } from "@syncfusion/ai-contract";
import type { PolicyIdentity } from "../authorization/policy-types.js";
import type { TenantIsolationKind } from "../policy/tenant-isolation.js";
import type { ComplianceAuditSink } from "../audit/audit-types.js";

/**
 * A tool that the MCP server serves.
 *
 * @see {@link McpServerOptions}
 */
export type McpServerTool = ToolDeclaration & {
  handler: (input: Record<string, unknown>) => unknown;
  isExposed?: boolean;
};

/**
 * The decisions of the MCP server about who may see, run and approve a tool.
 *
 * @see {@link McpServerOptions}
 */
export type McpServerAuthorizationEnforcer = ToolAuthorizationPolicy & { isExposedViaMcp?(toolName: string): boolean; isMcpApprovalSkipped?(toolName: string): boolean };

/**
 * Where the MCP server reads the facts about an entity.
 *
 * @see {@link PolicyIdentity}
 * @see {@link McpServerOptions}
 */
export interface McpServerEntityGraph {
  /**
   * Returns the facts that are active for an entity, for the caller.
   */
  getActiveEntityFacts(tenantId: string | undefined, entityId: string, identity: PolicyIdentity): unknown;
}

/**
 * The options of {@link createSfMcpServer}.
 *
 * @see {@link McpServerTool}
 * @see {@link McpServerAuthorizationEnforcer}
 * @see {@link createSfMcpServer}
 */
export interface McpServerOptions {
  /**
   * The tools. A tool is offered when `isExposed` is `true` or the authorization policy exposes it.
   */
  tools?: McpServerTool[];
  /**
   * The authorization policy. Default: none.
   */
  authorization?: McpServerAuthorizationEnforcer | null;
  /**
   * The guardrails that scan results. Default: none.
   */
  guardrails?: GuardrailPipeline | null;
  /**
   * Receives the audit records. Default: none.
   */
  auditSink?: ComplianceAuditSink | null;
  /**
   * Whether a tenant is required. Default: `Enforced`.
   */
  multiTenantMode?: TenantIsolationKind;
  /**
   * A source of facts, offered as `entity://` resources. Default: none.
   */
  entityGraph?: McpServerEntityGraph | null;
  /**
   * Interfaces, offered as `ui://` resources, by address. Default: none.
   */
  uiSurfaces?: Record<string, string>;
  /**
   * The scopes that a caller must have. Default: none.
   */
  requiredOAuthScopes?: string[];
  /**
   * The path the server answers on. Default: `/mcp`.
   */
  endpointPath?: string;
  /**
   * The clock. Default: the system clock.
   */
  now?: () => Date;
  /**
   * Makes the ids of audit records. Default: `mcp-1`, `mcp-2` and so on.
   */
  idFactory?: () => string;
}

/**
 * A tool call of an MCP client.
 *
 * @see {@link McpServerInvokeOptions}
 */
export interface McpServerToolCall {
  /**
   * The id of the call.
   */
  id: string;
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
 * How a call of a tool was decided.
 *
 * @see {@link PolicyIdentity}
 */
export interface McpServerInvokeOptions {
  /**
   * `true` when a person approved the call. Default: `false`.
   */
  isUserApproved?: boolean;
  /**
   * Who approved the call.
   */
  approverIdentity?: PolicyIdentity | null;
  /**
   * The run the call belongs to, for the audit record.
   */
  runId?: string;
}

/**
 * What the MCP server answers to a tool call.
 *
 * @see {@link McpServerJsonRpcRequest}
 */
export interface McpServerToolMessage {
  /**
   * Always `tool`.
   */
  role: "tool";
  /**
   * The id of the call this answers.
   */
  toolCallId: string;
  /**
   * The tool that ran.
   */
  toolName: string;
  /**
   * `true` when the call failed.
   */
  failed?: boolean;
  /**
   * `true` when the call did not run because it is waiting for a person's approval.
   */
  partial?: boolean;
  /**
   * The result text.
   */
  text: string;
}

/**
 * A JSON-RPC request of an MCP client.
 *
 * @see {@link PresidioEntitySpan}
 */
export interface McpServerJsonRpcRequest {
  /**
   * The request id, echoed in the reply.
   */
  id?: string | number;
  /**
   * The method, such as `tools/call`.
   */
  method?: string;
  /**
   * The method parameters.
   */
  params?: { name?: string; arguments?: Record<string, unknown>; uri?: string };
}
