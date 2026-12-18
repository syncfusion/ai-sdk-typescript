import { computeCanonicalSha256 } from "@syncfusion/ai-contract";
import type { PolicyIdentity } from "../authorization/policy-types.js";
import type { McpServerContext } from "./mcp-context.js";

export function validateOAuthScopes(ctx: McpServerContext, identity: PolicyIdentity | null | undefined): boolean {
  const { requiredOAuthScopes } = ctx;
  if (requiredOAuthScopes.size === 0) return true;
  const raw = identity?.claims?.scope ?? identity?.claims?.scp ?? "";
  const granted = new Set(String(raw).split(/[\s,]+/).filter(Boolean));
  return [...requiredOAuthScopes].every((s) => granted.has(s));
}

export async function emitAudit(ctx: McpServerContext, runId: string, identity: PolicyIdentity | null | undefined, eventType: string, payload: unknown, extra: { toolName?: string; approvalActorId?: string; approved?: boolean } = {}): Promise<void> {
  const { auditSink, newId, now } = ctx;
  if (!auditSink || !identity) return;
  await auditSink.writeAuditRecord({
    id: newId(),
    timestampUtc: now().toISOString(),
    tenantId: identity.tenantId ?? "",
    userId: identity.userId ?? "",
    runId,
    eventType,
    toolName: extra.toolName,
    approvalActorId: extra.approvalActorId,
    isApproved: extra.approved,
    payloadSha256: computeCanonicalSha256(payload ?? {}),
  });
}
