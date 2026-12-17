import type { PolicyIdentity } from "../authorization/policy-types.js";
import type { McpServerContext } from "./mcp-context.js";
import { validateOAuthScopes } from "./mcp-audit.js";
import { invokeTool, listTools } from "./mcp-tool-invocation.js";
import type { McpServerInvokeOptions, McpServerJsonRpcRequest } from "./mcp-types.js";
import { TenantIsolationGuard } from "../policy/tenant-isolation.js";

export async function handleJsonRpc(ctx: McpServerContext, requestPayload: string | McpServerJsonRpcRequest, identity: PolicyIdentity | null | undefined, optionsOverride: McpServerInvokeOptions = {}): Promise<Record<string, unknown>> {
  const { multiTenantMode, uiSurfaces } = ctx;
  const req: McpServerJsonRpcRequest = typeof requestPayload === "string" ? JSON.parse(requestPayload) : requestPayload;
  const id = req?.id ?? 1;
  const method = req?.method ?? "";

  if (!validateOAuthScopes(ctx, identity)) {
    return { jsonrpc: "2.0", id, error: { code: -32001, message: "OAuth 2.1 scope validation failed." } };
  }

  switch (method) {
    case "tools/list": {
      const visible = await listTools(ctx, identity);
      return { jsonrpc: "2.0", id, result: { tools: visible } };
    }
    case "tools/call": {
      const params = req.params ?? {};
      const msg = await invokeTool(
        ctx,
        { id: `rpc-${id}`, name: params.name as string, input: params.arguments ?? {} },
        identity,
        optionsOverride,
      );
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: Boolean(msg.failed),
          isPartial: Boolean(msg.partial),
          content: [{ type: "text", text: msg.text }],
        },
      };
    }
    case "resources/list": {
      TenantIsolationGuard.requireTenantId(identity?.tenantId, multiTenantMode);
      const resources = [...uiSurfaces.keys()].map((uri) => ({
        uri,
        mimeType: "application/vnd.syncfusion.a2ui+json",
      }));
      return { jsonrpc: "2.0", id, result: { resources } };
    }
    case "resources/read":
      return readResource(ctx, req, id, identity);
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method '${method}' not found.` } };
  }
}

async function readResource(ctx: McpServerContext, req: McpServerJsonRpcRequest, id: string | number, identity: PolicyIdentity | null | undefined): Promise<Record<string, unknown>> {
  const { multiTenantMode, uiSurfaces, entityGraph } = ctx;
  TenantIsolationGuard.requireTenantId(identity?.tenantId, multiTenantMode);
  const uri = req.params?.uri ?? "";
  if (uri.startsWith("ui://") && uiSurfaces.has(uri)) {
    return { jsonrpc: "2.0", id, result: { contents: [{ uri, text: uiSurfaces.get(uri) }] } };
  }
  if (uri.startsWith("entity://") && entityGraph) {
    const entityId = uri.slice("entity://".length);
    const facts = await entityGraph.getActiveEntityFacts(identity?.tenantId, entityId, identity as PolicyIdentity);
    return { jsonrpc: "2.0", id, result: { contents: [{ uri, facts }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32002, message: `Resource '${uri}' not found.` } };
}
