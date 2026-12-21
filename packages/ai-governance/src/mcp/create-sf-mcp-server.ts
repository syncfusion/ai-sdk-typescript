import type { ToolDeclaration } from "@syncfusion/ai-contract";
import type { PolicyIdentity } from "../authorization/policy-types.js";
import { validateOAuthScopes } from "./mcp-audit.js";
import { createMcpContext } from "./mcp-context.js";
import { handleJsonRpc } from "./mcp-json-rpc.js";
import { invokeTool, listTools } from "./mcp-tool-invocation.js";
import type { McpServerOptions, McpServerToolCall, McpServerInvokeOptions, McpServerJsonRpcRequest, McpServerToolMessage } from "./mcp-types.js";

/**
 * Creates an MCP server inside your application that offers some of your tools to outside AI
 * clients, with the same safety rules as the rest of the SDK.
 *
 * Only tools that are marked `isExposed` are offered. Every call checks the tenant and the OAuth
 * scopes, then the authorization policy, asks for approval when it is needed, runs
 * the tool as the calling user, scans the result for unsafe content, and writes audit records. It
 * answers `tools/list`, `tools/call`, `resources/list` and `resources/read`.
 *
 *
 * @param {object} [options]
 * @param {object[]} [options.tools] The tools. Each has a `name`, a `handler` and, to offer it,
 * `isExposed: true`.
 * @param {ToolAuthorizationPolicy} [options.authorization] The authorization policy.
 * @param {object} [options.guardrails] The guardrails that scan results.
 * @param {{writeAuditRecord: Function}} [options.auditSink] Receives the audit records.
 * @param {"Optional" | "Enforced"} [options.multiTenantMode="Enforced"] Whether a tenant is
 * required.
 * @param {{getActiveEntityFacts: Function}} [options.entityGraph] A source of facts, offered as
 * `entity://` resources.
 * @param {Record<string, string>} [options.uiSurfaces] Interfaces, offered as `ui://` resources, by
 * address.
 * @param {string[]} [options.requiredOAuthScopes] The scopes that a caller must have.
 * @param {string} [options.endpointPath="/mcp"] The path that the server answers on.
 * @param {() => Date} [options.now] The clock, for tests.
 * @param {() => string} [options.idFactory] Creates ids, for tests.
 * @returns {{endpointPath: string, validateOAuthScopes: Function, listTools: (identity: object) =>
 * Promise<object[]>, invokeTool: (call: object, identity: object, options?: object) =>
 * Promise<object>, handleJsonRpc: (request: string | object, identity: object, options?: object) =>
 * Promise<object>}}
 *   The server. `handleJsonRpc` handles a JSON-RPC request.
 *
 * @example
 * ```js
 * const server = createSfMcpServer({ tools, authorization, auditSink,
 *   requiredOAuthScopes: ["mcp.tools"] });
 * const reply = await server.handleJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" },
 *   identity);
 * ```
 * @see {@link McpServerOptions}
 */
export function createSfMcpServer(options: McpServerOptions = {}) {
  const ctx = createMcpContext(options);
  return {
    endpointPath: ctx.endpointPath,
    validateOAuthScopes: (identity: PolicyIdentity | null | undefined) => validateOAuthScopes(ctx, identity),
    listTools: (identity: PolicyIdentity | null | undefined) => listTools(ctx, identity),
    invokeTool: (call: McpServerToolCall, identity: PolicyIdentity | null | undefined, { isUserApproved: userApproved = false, approverIdentity = null, runId }: McpServerInvokeOptions = {}) => invokeTool(ctx, call, identity, { isUserApproved: userApproved, approverIdentity, runId }),
    handleJsonRpc: (requestPayload: string | McpServerJsonRpcRequest, identity: PolicyIdentity | null | undefined, optionsOverride: McpServerInvokeOptions = {}) => handleJsonRpc(ctx, requestPayload, identity, optionsOverride),
  };
}
