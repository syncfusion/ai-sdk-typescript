# @syncfusion/ai-governance

What an agent may see and do, for the Syncfusion® AI SDK for TypeScript: tool authorization by role, approval validation, guardrails and PII redaction, an audit chain, and SSRF and SQL safety checks. It runs inside your process; no policy service is called unless you plug one in.

## Install

```bash
npm install @syncfusion/ai-core @syncfusion/ai-contract @syncfusion/ai-providers @syncfusion/ai-governance
```

Requires Node.js 20 or later.

## Quick start: role-gated tools

```ts
import { SfRunner } from "@syncfusion/ai-core";
import { jsonSchema, tool } from "@syncfusion/ai-contract";
import { ToolAuthorizationEnforcer } from "@syncfusion/ai-governance";

const empty = jsonSchema<Record<string, never>>({ type: "object", properties: {} });
const deleteRecords = tool({ name: "delete_records", description: "Delete all rows of a table.", inputSchema: empty, execute: async () => "deleted" });
const refund = tool({ name: "refund", description: "Refund an order.", inputSchema: empty, requiresApproval: true, execute: async () => "refunded" });

const runner = new SfRunner({
  provider, // any provider from @syncfusion/ai-providers
  // Who is asking. The policy reads the roles from here.
  identity: { tenantId: "acme", userId: "alice", roles: new Set(["analyst"]), claims: {} },
  // Only an admin may use delete_records; other roles never see it and a call is refused.
  authorization: new ToolAuthorizationEnforcer([{ toolName: "delete_records", requiredRoles: new Set(["admin"]) }]),
  tools: [deleteRecords, refund], // refund pauses the run until your app approves it
});
```

A tool declared with `requiresApproval` pauses the run until your app decides; resume with `runner.resume({ runId, toolCallId, approved })`.

## Main features

- **Tool authorization:** `SfToolAuthorization` and role-based enforcement.
- **Approvals:** `ApprovalDecisionValidator` checks that an approval matches the paused call.
- **Guardrails:** `SfGuardrails`, prompt-injection screening, PII masking and stream scanning. A safety stage that did not inspect the content says so.
- **Trace redaction:** `TraceStoreRedactor` removes personal data before traces are stored.
- **Audit:** `ComplianceAuditFileSink`, `ComplianceAuditInMemorySink` and `verifyTenantAuditChain`.
- **Network and SQL safety:** `SsrfUrlValidator`, `SqlSafetyAnalyzer`, `ExecutionCredentialGate`.
- **External policy:** `OpaPolicyEngineAdapter` plugs in an OPA server.

## Things to know

- The cloud content-safety adapter returns no findings by default.
- The NER classifier falls back to built-in rules unless you supply host inference.
