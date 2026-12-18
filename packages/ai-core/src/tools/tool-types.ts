/** Types of the tools a runner calls. */
import type { AIError, GuardrailFinding, JsonValue, RunMessage, RunSpan, StandardSchemaResult, ToolDeclaration, ToolExecutionOptions, ToolResult } from "@syncfusion/ai-contract";
import type { ToolApprovalCall } from "../approvals/tool-approval-call.js";

/**
 * What a tool handler that throws does to the run: `"feed-back"` gives the model the error text and
 * goes on; `"fail"` fails the run with `tool.handler_failed`.
 *
 * @see {@link SfRunner}
 * @see {@link RunContext}
 */
export type ToolErrorPolicy = "feed-back" | "fail";

/**
 * What a tool reports about how its run should be traced.
 *
 * @see {@link RunnerTool}
 */
export interface ToolSpanMetadata {
  /**
   * The kind.
   */
  kind?: RunSpan["kind"];
  /**
   * The state.
   */
  state?: RunSpan["state"];
  /**
   * The provider.
   */
  provider?: string;
  /**
   * The id of the session.
   */
  sessionId?: string;
  /**
   * The duration, in milliseconds.
   */
  durationMs?: number;
  /**
   * The exit code.
   */
  exitCode?: number | null;
}

/**
 * A tool as the runner holds it: the contract declaration, plus the handler and trace hints.
 *
 * @see {@link ToolSpanMetadata}
 * @see {@link SfRunner}
 * @see {@link RunnerToolInput}
 */
export type RunnerTool = ToolDeclaration & {
  handler: (input: Record<string, unknown>, signal?: AbortSignal, options?: ToolExecutionOptions) => unknown;
  /**
   * Set by `tool()` for a typed tool: the validator the runner runs after the JSON Schema check.
   */
  validateInput?: (input: JsonValue) => Promise<StandardSchemaResult<JsonValue>>;
  span?: ToolSpanMetadata;
  /**
   * A read-only tool is exempt from the low-confidence review gate.
   */
  readOnlyHint?: boolean;
  /**
   * Called when a person denies the tool call, for example to cancel a remote request.
   */
  onDenied?: (input: unknown) => unknown;
};

/**
 * A tool as the `tools` option takes it: a {@link RunnerTool}, or a typed tool made by `tool()`,
 * whose handler wants a typed input.
 *
 * @see {@link RunnerTool}
 * @see {@link RunnerToolSetMember}
 * @see {@link RunnerTools}
 */
export type RunnerToolInput = Omit<RunnerTool, "handler"> & {
  handler: (input: never, signal?: AbortSignal, options?: ToolExecutionOptions) => ToolResult;
};

/**
 * A member of a tool set: its key names it, so `name` may be left out.
 *
 * @see {@link RunnerToolInput}
 * @see {@link RunnerTools}
 */
export type RunnerToolSetMember = Omit<RunnerToolInput, "name"> & { name?: string };

/**
 * The `tools` option: an array of named tools, or a Vercel tool set `{ [name]: tool }`.
 *
 * @see {@link RunnerToolInput}
 * @see {@link RunnerToolSetMember}
 * @see {@link RunnerOptions}
 */
export type RunnerTools = ReadonlyArray<RunnerToolInput> | { readonly [name: string]: RunnerToolSetMember };

/**
 * The richer result a tool handler may return in place of plain text.
 *
 * @see {@link ToolSpanMetadata}
 */
export interface ToolResultEnvelope {
  /**
   * The text.
   */
  text: string;
  /**
   * Whether failed.
   */
  failed?: boolean;
  /**
   * The span.
   */
  span?: ToolSpanMetadata;
  /**
   * The guardrail findings.
   */
  guardrailFindings?: GuardrailFinding[];
}

/**
 * What `repairToolCall` receives for a call that failed.
 *
 * @see {@link ToolApprovalCall}
 * @see {@link RunnerTool}
 * @see {@link RepairToolCall}
 */
export interface RepairToolCallOptions {
  /**
   * The call that failed: its id, the tool name the model gave, and its input.
   */
  toolCall: ToolApprovalCall;
  /**
   * Why it failed: `tool.not_found` for an unknown or inactive tool, `tool.input_invalid` for an
   * input that does not match.
   */
  error: AIError;
  /**
   * The tools the model could call on this step, by name.
   */
  tools: Readonly<Record<string, RunnerTool>>;
  /**
   * A frozen snapshot of the messages the model saw, up to and including the turn that made the
   * call.
   */
  messages: ReadonlyArray<Readonly<RunMessage>>;
}

/**
 * Fixes a call to an unknown or inactive tool, or with an invalid input. It is called once per
 * call. A returned call is checked
 * again and used when valid; `null`, `undefined`, an invalid result or a throw keeps the failed
 * result (a throw adds the warning `tool_repair_failed`).
 *
 * @see {@link RepairToolCallOptions}
 * @see {@link ToolApprovalCall}
 * @see {@link SfRunner}
 */
export type RepairToolCall = (options: RepairToolCallOptions) => ToolApprovalCall | null | undefined | Promise<ToolApprovalCall | null | undefined>;
