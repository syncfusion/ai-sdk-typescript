import { TELEMETRY_NAMES } from "./otel-names.js";
import { estimateCostUsd } from "./otel-pricing.js";
import type { ModelTokenCounts } from "../model/model-token-counts.js";
import type { TelemetryAttributes } from "./otel-api.js";
import type { TelemetryPricing } from "./otel-pricing.js";

/**
 * Who a span belongs to. Live telemetry and the saved-run export both pass it to the builders,
 * so the same run gets the same names and attributes either way.
 *
 * @see {@link buildRunSpanAttributes}
 */
export interface TelemetrySpanScope {
  /** The id of the run. */
  runId: string;
  /** The tenant of the run, if any. */
  tenantId?: string;
  /** The feature name the host set, if any. */
  feature?: string;
}

function scopeAttributes(scope: TelemetrySpanScope): TelemetryAttributes {
  const attributes: TelemetryAttributes = { [TELEMETRY_NAMES.RunId]: scope.runId };
  if (scope.tenantId) attributes[TELEMETRY_NAMES.TenantId] = scope.tenantId;
  if (scope.feature) attributes[TELEMETRY_NAMES.Feature] = scope.feature;
  return attributes;
}

/**
 * The attributes of a run span (`sf.ai.run`).
 *
 * @example
 * ```ts
 * import { buildRunSpanAttributes } from "@syncfusion/ai-contract";
 *
 * const attributes = buildRunSpanAttributes({ runId: "run-1", tenantId: "t1" });
 * console.log(attributes["sf.ai.run.id"]); // run-1
 * ```
 *
 * @param scope The run.
 * @returns The attributes.
 * @see {@link TelemetrySpanScope}
 */
export function buildRunSpanAttributes(scope: TelemetrySpanScope): TelemetryAttributes {
  return { [TELEMETRY_NAMES.OperationName]: "invoke_agent", ...scopeAttributes(scope) };
}

/**
 * The name of a model call span: `chat <model>`.
 *
 * @example
 * ```ts
 * import { chatSpanName } from "@syncfusion/ai-contract";
 *
 * console.log(chatSpanName("gpt-4o-mini")); // chat gpt-4o-mini
 * ```
 *
 * @param model The model id, if known.
 * @returns The span name.
 * @see {@link buildChatSpanAttributes}
 */
export function chatSpanName(model?: string): string {
  return model ? `chat ${model}` : "chat";
}

/**
 * The attributes a model call span has when it starts.
 *
 * @example
 * ```ts
 * import { buildChatSpanAttributes } from "@syncfusion/ai-contract";
 *
 * const attributes = buildChatSpanAttributes(
 *   { runId: "run-1" },
 *   { provider: "openai", model: "gpt-4o-mini", attempt: 1 },
 * );
 * console.log(attributes["gen_ai.request.model"]); // gpt-4o-mini
 * ```
 *
 * @param scope The run.
 * @param call The provider, model and attempt number, each optional.
 * @returns The attributes.
 * @see {@link chatSpanName}
 */
export function buildChatSpanAttributes(
  scope: TelemetrySpanScope,
  call: { provider?: string; model?: string; attempt?: number },
): TelemetryAttributes {
  const attributes: TelemetryAttributes = { [TELEMETRY_NAMES.OperationName]: "chat", ...scopeAttributes(scope) };
  if (call.attempt !== undefined) attributes[TELEMETRY_NAMES.Attempt] = call.attempt;
  if (call.provider) attributes[TELEMETRY_NAMES.ProviderName] = call.provider;
  if (call.model) attributes[TELEMETRY_NAMES.RequestModel] = call.model;
  return attributes;
}

/**
 * The attributes a model call span has once its result is known: token counts (numbers) and the
 * estimated cost, priced by {@link estimateCostUsd}.
 *
 * @example
 * ```ts
 * import { buildChatResultAttributes, indexPricing } from "@syncfusion/ai-contract";
 *
 * const pricing = indexPricing([{
 *   modelId: "gpt-4o-mini",
 *   inputCostPerMillionTokensUsd: 0.15,
 *   outputCostPerMillionTokensUsd: 0.6,
 * }]);
 * const attributes = buildChatResultAttributes({
 *   model: "gpt-4o-mini",
 *   tokenCounts: { input: 1000, output: 500 },
 *   pricing,
 * });
 * console.log(attributes["sf.ai.cost.estimated_usd"]); // 0.00045
 * ```
 *
 * @param call The model id, the token counts and the pricing index from {@link indexPricing}.
 * @returns The attributes.
 * @see {@link buildChatSpanAttributes}
 */
export function buildChatResultAttributes(call: {
  model?: string;
  tokenCounts?: Partial<ModelTokenCounts>;
  pricing: ReadonlyMap<string, TelemetryPricing>;
}): TelemetryAttributes {
  const attributes: TelemetryAttributes = {};
  const tokens = call.tokenCounts;
  if (tokens?.input !== undefined) attributes[TELEMETRY_NAMES.UsageInputTokens] = tokens.input;
  if (tokens?.output !== undefined) attributes[TELEMETRY_NAMES.UsageOutputTokens] = tokens.output;
  const cost = estimateCostUsd(call.pricing, call.model, tokens);
  if (cost !== undefined) attributes[TELEMETRY_NAMES.CostEstimatedUsd] = cost;
  return attributes;
}

/**
 * The name of a tool call span: `execute_tool <name>`.
 *
 * @example
 * ```ts
 * import { toolSpanName } from "@syncfusion/ai-contract";
 *
 * console.log(toolSpanName("get_weather")); // execute_tool get_weather
 * ```
 *
 * @param toolName The tool name, if known.
 * @returns The span name.
 * @see {@link buildToolSpanAttributes}
 */
export function toolSpanName(toolName?: string): string {
  return toolName ? `execute_tool ${toolName}` : "execute_tool";
}

/**
 * The attributes of a tool call span. A tool span never carries model attributes.
 *
 * @example
 * ```ts
 * import { buildToolSpanAttributes } from "@syncfusion/ai-contract";
 *
 * const attributes = buildToolSpanAttributes(
 *   { runId: "run-1" },
 *   { name: "get_weather", callId: "call-1" },
 * );
 * console.log(attributes["gen_ai.tool.name"]); // get_weather
 * ```
 *
 * @param scope The run.
 * @param tool The tool name and call id, each optional.
 * @returns The attributes.
 * @see {@link toolSpanName}
 */
export function buildToolSpanAttributes(scope: TelemetrySpanScope, tool: { name?: string; callId?: string }): TelemetryAttributes {
  const attributes: TelemetryAttributes = { [TELEMETRY_NAMES.OperationName]: "execute_tool", ...scopeAttributes(scope) };
  if (tool.name) attributes[TELEMETRY_NAMES.ToolName] = tool.name;
  if (tool.callId) attributes[TELEMETRY_NAMES.ToolCallId] = tool.callId;
  attributes[TELEMETRY_NAMES.ToolType] = "function";
  return attributes;
}
