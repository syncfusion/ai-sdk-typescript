# @syncfusion/ai-governance

Governance and safety controls for applications that run Syncfusion AI SDK agents. The package provides role-based tool authorization, approval validation, guardrails, PII recognition, audit sinks, tenant isolation, MCP authorization, SSRF validation, SQL safety checks, and execution credential gating.

## Installation

```shell
npm install @syncfusion/ai-core @syncfusion/ai-contract @syncfusion/ai-providers @syncfusion/ai-governance
```

Requires Node.js 20 or later.

## Role-Gated Tools

```ts
import { jsonSchema, tool } from "@syncfusion/ai-contract";
import { SfRunner } from "@syncfusion/ai-core";
import { ToolAuthorizationEnforcer } from "@syncfusion/ai-governance";

const empty = jsonSchema<Record<string, never>>({
  type: "object",
  properties: {},
});

const deleteRecords = tool({
  name: "delete_records",
  description: "Delete all rows in a table",
  inputSchema: empty,
  execute: async () => "deleted",
});

const runner = new SfRunner({
  provider,
  identity: {
    tenantId: "acme",
    userId: "alice",
    roles: new Set(["analyst"]),
    claims: {},
  },
  authorization: new ToolAuthorizationEnforcer([
    {
      toolName: "delete_records",
      requiredRoles: new Set(["admin"]),
    },
  ]),
  tools: [deleteRecords],
});
```

## Human Approval

Tools marked with `requiresApproval` pause execution until the application decides whether to continue:

```ts
const refund = tool({
  name: "refund",
  description: "Refund an order",
  inputSchema: empty,
  requiresApproval: true,
  execute: async () => "refunded",
});

const result = await runner.resume({
  runId,
  toolCallId,
  approved: true,
});
```

Use `ApprovalDecisionValidator` to validate a completed approval decision against a paused call.

## Main Features

- **Tool authorization:** `ToolAuthorizationEnforcer` and `SfToolAuthorization` use tenant identity and role rules.
- **Approval validation:** `ApprovalDecisionValidator` validates approval status and matching decision records.
- **Guardrails:** `SfGuardrails` and `GuardrailStreamScanner` inspect input or streamed output.
- **PII:** built-in PII types, `GuardrailOnnxNerClassifier`, and `PresidioAnonymizer` recognize or transform personal data.
- **Audit:** `ComplianceAuditInMemorySink`, `ComplianceAuditFileSink`, and `verifyTenantAuditChain` maintain and verify audit records.
- **Tenant isolation:** `TenantIsolationGuard` prevents cross-tenant access.
- **Network safety:** `SsrfUrlValidator` validates URLs and optionally pins DNS resolution.
- **SQL safety:** `SqlSafetyAnalyzer` identifies read-only, write, and DDL statements.
- **Credentials:** `ExecutionCredentialGate` checks credential availability and fetch behavior.
- **MCP:** `createSfMcpServer()` exposes governed MCP tools and server authorization types.
- **External policy types:** `OpaPolicyEngine`, `PolicyDecision`, `PolicyIdentity`, `PolicyToolCall`, and `ToolAuthorizationRule` support OPA-style policy integration.

## Package Limitations

- The cloud content-safety adapter returns no findings by default.
- The NER classifier falls back to built-in recognition rules unless host inference is supplied.

## Related Packages

- [AI Contract](../ai-contract)
- [AI Core](../ai-core)
- [AI Providers](../ai-providers)
- [AI Diagnostics](../ai-diagnostics)
