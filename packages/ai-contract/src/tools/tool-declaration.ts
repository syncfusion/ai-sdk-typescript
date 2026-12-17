import type { JsonValue } from "../canonical/json-value.js";
import type { RunMessage } from "../run-record/run-message.js";
import type { ControlToolMutabilityKind } from "./control-tool-mutability.js";
import type { DescriptionFactory, NeedsApprovalPredicate, ToModelOutput } from "./tool-authoring.js";

/**
 * The two kinds of side effect a tool can declare through `toolReversibility`.
 *
 * A `compensatable` tool can be undone by a later compensating action (for example cancelling a
 * booking). An `irreversible-external` tool cannot (for example sending an email), so it is the
 * kind that deserves the strictest approval.
 *
 * @type {ReadonlyArray<string>}
 *
 * @see {@link tool}
 */
export const TOOL_REVERSIBILITY_KINDS = Object.freeze(["compensatable", "irreversible-external"]);

/**
 * The role of a tool: a general tool, a knowledge-retrieval tool, or a control action.
 *
 * @see {@link ToolDeclaration}
 */
export type ToolKind = "general" | "knowledge-retrieval" | "control-action" | "dynamic";

/**
 * Whether a tool's effect can be undone by a compensating tool, or is irreversible because it
 * leaves the system.
 *
 * @see {@link ToolDeclaration}
 * @see {@link ApprovalEvent}
 * @see {@link ApprovalRequest}
 */
export type ToolReversibilityKind = "compensatable" | "irreversible-external";

/**
 * An example input of a tool, shown to the model with the tool.
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link ModelToolDeclaration}
 */
export interface ToolInputExample {
  /**
   * The example input. It must match the tool's `inputSchema`.
   */
  input: JsonValue;
}

/**
 * What the model is told about a tool: its name, description and input schema, plus approval,
 * control and reversibility settings.
 *
 * @see {@link tool}
 * @see {@link DescriptionFactory}
 * @see {@link ToolAuthorizationPolicy}
 */
export interface ToolDeclaration {
  /**
   * The unique tool name the model uses to call it.
   */
  name: string;
  /**
   * What the tool does, written for the model; or a function that writes it before each model call
   * that offers the tool.
   */
  description: string | DescriptionFactory;
  /**
   * A JSON Schema describing the tool's input.
   */
  inputSchema: Record<string, unknown>;
  /**
   * Example inputs shown to the model. Each is checked against `inputSchema` when the runner is
   * built. Default: none.
   */
  inputExamples?: ToolInputExample[];
  /**
   * Turns the handler's result into what the model reads. Default: the runner's serialization.
   */
  toModelOutput?: ToModelOutput;
  /**
   * `true` when a person must approve each call before it runs, or a function that decides per
   * call. Absent means no approval is needed.
   */
  requiresApproval?: boolean | NeedsApprovalPredicate;
  /**
   * The role of the tool. Absent means a general tool.
   */
  kind?: ToolKind;
  /**
   * The id of the control the tool acts on. Set for control-action tools.
   */
  controlId?: string;
  /**
   * What the tool changes. Set for control-action tools.
   */
  mutability?: ControlToolMutabilityKind;
  /**
   * The control state hash the tool call expects; a call fails when the control has changed since.
   */
  expectedBaseStateHash?: string;
  /**
   * The control state hash now, filled in when the call is checked.
   */
  currentStateHash?: string;
  /**
   * `true` when the tool is offered to the model only on demand. Absent means it is always offered.
   */
  deferLoading?: boolean;
  /**
   * Whether the tool's effect can be undone. Absent for a tool with no side effects.
   */
  toolReversibility?: ToolReversibilityKind;
  /**
   * The tool that undoes this one. Set when `toolReversibility` is `compensatable`.
   */
  compensatingToolName?: string;
  /**
   * When false, the runner does not check this tool's arguments. Default true.
   */
  strictToolInputs?: boolean;
  /**
   * A JSON Schema for this tool's entry of the run's `toolsContext`, checked when a run starts.
   * Absent means the entry is not checked.
   */
  contextSchema?: Record<string, JsonValue>;
}

/**
 * What a tool handler receives as its third argument: which call it serves, and the model-visible
 * history of the run.
 *
 * @see {@link tool}
 * @see {@link RunMessage}
 * @see {@link ToolExecute}
 */
export interface ToolExecutionOptions {
  /**
   * The id of the call this handler serves.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool being run.
   */
  readonly toolName: string;
  /**
   * The id of the run.
   */
  readonly runId: string;
  /**
   * The id of the thread the run belongs to. Defaults to `undefined` when the run has no thread.
   */
  readonly threadId?: string;
  /**
   * A frozen snapshot of the messages the model saw, up to and including the turn that requested
   * this call. Never given to out-of-process tools.
   */
  readonly messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * The run's abort signal. The same value as the handler's second argument. Absent when the run
   * cannot be aborted; there is no default signal.
   */
  readonly abortSignal?: AbortSignal;
  /**
   * This tool's entry of the run's `toolsContext`. Default: absent, when the run gave the tool
   * none. It is never recorded.
   */
  readonly context?: JsonValue;
}
