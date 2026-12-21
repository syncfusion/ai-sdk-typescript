/** Types of tool approval. */
import type { JsonValue, RunMessage } from "@syncfusion/ai-contract";
import type { RuntimeContext } from "../runner/runtime-context.js";
import type { ToolApprovalCall, ToolApprovalStatus } from "./tool-approval-call.js";
import type { RunnerTool } from "../tools/tool-types.js";

/**
 * What a `toolApproval` function receives for one tool call.
 *
 * @see {@link ToolApprovalCall}
 * @see {@link RunnerTool}
 * @see {@link ToolApprovalFunction}
 */
export interface ToolApprovalFunctionOptions<TContext extends RuntimeContext = RuntimeContext> {
  /**
   * The call being checked.
   */
  toolCall: ToolApprovalCall;
  /**
   * The tools of the run, by name.
   */
  tools: Readonly<Record<string, RunnerTool>>;
  /**
   * A frozen snapshot of the messages the model saw, up to and including the turn that requested
   * the call.
   */
  messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * The run's `toolsContext`. Default: none.
   */
  toolsContext?: Record<string, JsonValue>;
  /**
   * The run's `runtimeContext`. Default: none.
   */
  runtimeContext?: TContext;
}

/**
 * What a per-tool `toolApproval` map function receives.
 *
 * @see {@link ToolApprovalEntry}
 */
export interface ToolApprovalEntryOptions<TContext extends RuntimeContext = RuntimeContext> {
  /**
   * The id of the call being checked.
   */
  toolCallId: string;
  /**
   * A frozen snapshot of the messages the model saw, up to and including the turn that requested
   * the call.
   */
  messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * This tool's entry of the run's `toolsContext`. Default: none.
   */
  toolContext?: JsonValue;
  /**
   * The run's `runtimeContext`. Default: none.
   */
  runtimeContext?: TContext;
}

/**
 * Decides the approval status of every tool call of the run.
 *
 * @see {@link ToolApprovalFunctionOptions}
 * @see {@link ToolApprovalStatus}
 * @see {@link ToolApproval}
 */
export type ToolApprovalFunction<TContext extends RuntimeContext = RuntimeContext> = (
  options: ToolApprovalFunctionOptions<TContext>,
) => ToolApprovalStatus | Promise<ToolApprovalStatus>;

/**
 * One entry of a `toolApproval` map: a fixed status, or a function of the call's input.
 *
 * @see {@link ToolApprovalStatus}
 * @see {@link ToolApprovalEntryOptions}
 * @see {@link ToolApproval}
 */
export type ToolApprovalEntry<TContext extends RuntimeContext = RuntimeContext> =
  | ToolApprovalStatus
  | ((input: JsonValue, options: ToolApprovalEntryOptions<TContext>) => ToolApprovalStatus | Promise<ToolApprovalStatus>);

/**
 * The `toolApproval` option: one function for every call, or a map from tool name to an entry (own
 * names only).
 *
 * @see {@link ToolApprovalFunction}
 * @see {@link ToolApprovalEntry}
 * @see {@link SfRunner}
 */
export type ToolApproval<TContext extends RuntimeContext = RuntimeContext> =
  | ToolApprovalFunction<TContext>
  | { readonly [toolName: string]: ToolApprovalEntry<TContext> };
