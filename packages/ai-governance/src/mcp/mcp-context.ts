import type { McpServerEntityGraph, McpServerAuthorizationEnforcer, McpServerOptions, McpServerTool } from "./mcp-types.js";
import type { GuardrailPipeline } from "@syncfusion/ai-contract";
import type { ComplianceAuditSink } from "../audit/audit-types.js";
import { TenantIsolationMode } from "../policy/tenant-isolation.js";
import type { TenantIsolationKind } from "../policy/tenant-isolation.js";

export interface McpServerContext {
  tools: Map<string, McpServerTool>;
  authorization: McpServerAuthorizationEnforcer | null;
  guardrails: GuardrailPipeline | null;
  auditSink: ComplianceAuditSink | null;
  multiTenantMode: TenantIsolationKind;
  entityGraph: McpServerEntityGraph | null;
  uiSurfaces: Map<string, string>;
  requiredOAuthScopes: Set<string>;
  endpointPath: string;
  now: () => Date;
  newId: () => string;
}

export function createMcpContext(options: McpServerOptions): McpServerContext {
  const tools = new Map((options.tools ?? []).map((t): [string, McpServerTool] => [t.name, t]));
  const authorization = options.authorization ?? null;
  const guardrails = options.guardrails ?? null;
  const auditSink = options.auditSink ?? null;
  const multiTenantMode = options.multiTenantMode ?? TenantIsolationMode.Enforced;
  const entityGraph = options.entityGraph ?? null;
  const uiSurfaces = new Map(Object.entries(options.uiSurfaces ?? {}));
  const requiredOAuthScopes = new Set<string>(options.requiredOAuthScopes ?? []);
  const endpointPath = options.endpointPath ?? "/mcp";
  const now = options.now ?? (() => new Date());
  let counter = 0;
  const newId = options.idFactory ?? (() => `mcp-${++counter}`);
  return { tools, authorization, guardrails, auditSink, multiTenantMode, entityGraph, uiSurfaces, requiredOAuthScopes, endpointPath, now, newId };
}
