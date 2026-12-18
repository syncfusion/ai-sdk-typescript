// The shared telemetry vocabulary: one name table, the structural tracer and meter
// types, and one price and cost function. The tracer and meter are structural: any
// object shaped like the OpenTelemetry API objects works, and no package depends on
// OpenTelemetry. `ai-core` (live spans) and `ai-diagnostics` (saved-run export) read these.

/**
 * The version of the OpenTelemetry GenAI semantic conventions the names below follow. They are in
 * Development status upstream.
 *
 * @see {@link TELEMETRY_NAMES}
 */
export const TELEMETRY_SEMCONV_VERSION = "1.41.0";

/**
 * Every span, attribute and metric name the SDK emits, live and exported. A convention change is an
 * edit to this one table.
 * The shared fixture `contract/fixtures/telemetry/cases.json` lists the same names.
 *
 * @see {@link TELEMETRY_SEMCONV_VERSION}
 */
export const TELEMETRY_NAMES = Object.freeze({
  RunSpan: "sf.ai.run",
  ApprovalSpan: "sf.ai.approval",
  GuardrailSpan: "sf.ai.guardrail",
  OperationName: "gen_ai.operation.name",
  ProviderName: "gen_ai.provider.name",
  RequestModel: "gen_ai.request.model",
  RequestTemperature: "gen_ai.request.temperature",
  RequestTopP: "gen_ai.request.top_p",
  RequestMaxTokens: "gen_ai.request.max_tokens",
  ResponseModel: "gen_ai.response.model",
  ResponseId: "gen_ai.response.id",
  ResponseFinishReasons: "gen_ai.response.finish_reasons",
  UsageInputTokens: "gen_ai.usage.input_tokens",
  UsageOutputTokens: "gen_ai.usage.output_tokens",
  TokenType: "gen_ai.token.type",
  PromptName: "gen_ai.prompt.name",
  PromptVersion: "gen_ai.prompt.version",
  SystemInstructions: "gen_ai.system_instructions",
  AgentName: "gen_ai.agent.name",
  AgentId: "gen_ai.agent.id",
  AgentDescription: "gen_ai.agent.description",
  ConversationId: "gen_ai.conversation.id",
  ToolName: "gen_ai.tool.name",
  ToolCallId: "gen_ai.tool.call.id",
  ToolType: "gen_ai.tool.type",
  ToolDescription: "gen_ai.tool.description",
  InputMessages: "gen_ai.input.messages",
  OutputMessages: "gen_ai.output.messages",
  ToolCallArguments: "gen_ai.tool.call.arguments",
  ToolCallResult: "gen_ai.tool.call.result",
  DataSourceId: "gen_ai.data_source.id",
  RetrievalTopK: "gen_ai.retrieval.top_k",
  RetrievalQueryText: "gen_ai.retrieval.query.text",
  RetrievalDocuments: "gen_ai.retrieval.documents",
  ErrorType: "error.type",
  TraceRedacted: "sf.ai.trace_redacted",
  RunId: "sf.ai.run.id",
  RunStatus: "sf.ai.run.status",
  FailureReason: "sf.ai.failure_reason",
  TenantId: "sf.ai.tenant.id",
  Feature: "sf.ai.feature",
  Attempt: "sf.ai.attempt",
  CostEstimatedUsd: "sf.ai.cost.estimated_usd",
  ApprovalResult: "sf.ai.approval.result",
  GuardrailStageKind: "sf.ai.guardrail.stage",
  GuardrailState: "sf.ai.guardrail.state",
  GuardrailFindings: "sf.ai.guardrail.findings",
  GuardrailBlocked: "sf.ai.guardrail.blocked",
  GuardrailCategoryKind: "sf.ai.guardrail.category",
  GuardrailActionKind: "sf.ai.guardrail.action",
  ErrorCode: "sf.ai.error.code",
  MetricRuns: "sf.ai.runs",
  MetricRunDuration: "sf.ai.run.duration",
  MetricTokenUsage: "gen_ai.client.token.usage",
  MetricOperationDuration: "gen_ai.client.operation.duration",
  MetricCost: "sf.ai.cost.usd",
  MetricErrors: "sf.ai.errors",
  MetricGuardrailFindings: "sf.ai.guardrail.findings",
  MetricProxyRefusals: "sf.ai.proxy.refusals",
  ProxyReason: "sf.ai.proxy.reason",
});
