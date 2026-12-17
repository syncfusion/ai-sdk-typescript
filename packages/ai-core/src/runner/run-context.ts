/** The context, input and instructions of a run. */
import type { OutputSchema } from "../structured-output/output-spec.js";
import type { StopCondition } from "./stop-conditions.js";
import type { ApprovalHunk, JsonValue, ModelCallSettings, OutcomeRecord, RunMessage, RunnerIdentity, RunnerKind } from "@syncfusion/ai-contract";
import type { SchemaNode } from "../tools/tool-input-schema.js";
import type { InstructionsSource } from "./instructions-types.js";
import type { RuntimeContext } from "./runtime-context.js";
import type { PrepareStep, UpdateHandler } from "./run-callbacks-types.js";
import type { ToolApproval } from "../approvals/tool-approval-types.js";
import type { RepairToolCall, RunnerTools, ToolErrorPolicy } from "../tools/tool-types.js";
import type { RunTimeouts } from "./runner-options.js";
import type { RunnerThreadStore } from "../history/runner-stores.js";

/**
 * A message given as the input of a run. Missing parts are filled in: the role defaults to `user`.
 * The text is in `content`.
 *
 * @see {@link RunInputObject}
 * @see {@link RunInput}
 * @see {@link RunContext}
 */
export type RunInputMessage = Partial<Omit<RunMessage, "text">> & { content?: string; toolInput?: unknown; toolCalls?: readonly { toolCallId: string; toolName: string; input: object }[] };

interface RunInputObjectBase {
  /**
   * The system prompt for this run. It replaces the runner `instructions`; an empty string clears
   * them.
   */
  instructions?: InstructionsSource;
  /**
   * The id of the thread.
   */
  threadId?: string;
  /**
   * The scope.
   */
  scope?: string;
}

/**
 * The object form of the input of a run: a `prompt` or the `messages`, not both.
 *
 * @see {@link RunInputMessage}
 * @see {@link RunInput}
 */
export type RunInputObject =
  | (RunInputObjectBase & { prompt: string; messages?: undefined })
  | (RunInputObjectBase & { messages: RunInputMessage[]; prompt?: undefined });

/**
 * What a run accepts as input: the user's message, a message history, or an object that holds
 * either.
 *
 * @see {@link RunInputMessage}
 * @see {@link RunInputObject}
 * @see {@link SfRunner}
 */
export type RunInput = string | RunInputMessage[] | RunInputObject;

/**
 * The options of `runStructuredStreaming`: the run options and the schema of the answer.
 *
 * @see {@link RunContext}
 * @see {@link SchemaNode}
 * @see {@link SfRunner}
 */
export interface StructuredStreamingOptions extends Omit<RunContext, "outputSchema"> {
  /**
   * The output schema.
   */
  outputSchema: SchemaNode;
}

/**
 * The per-run values of `run`, `resume` and their streaming forms.
 *
 * @see {@link UpdateHandler}
 * @see {@link PrepareStep}
 * @see {@link ToolActionContext}
 */
export interface RunContext<TContext extends RuntimeContext = RuntimeContext> extends ModelCallSettings, UpdateHandler<TContext> {
  /**
   * Values for the loop's hooks and callbacks, such as the signed-in user: `stopWhen`, `onStart`,
   * `onStepStart`, and later
   * `prepareStep`, `toolApproval` and dynamic descriptions. Tools do not get it. It is never
   * recorded, traced or stored with a paused run;
   * a `resume` takes it again. Default: none.
   */
  runtimeContext?: TContext;
  /**
   * Whether this run's telemetry records the prompt and the tool arguments. It overrides the
   * `shouldRecordInputs` of the runner's `telemetry` option. Default: the runner's, which is off.
   */
  shouldRecordInputs?: boolean;
  /**
   * Whether this run's telemetry records the answer and the tool results. It overrides the
   * `shouldRecordOutputs` of the runner's `telemetry` option. Default: the runner's, which is off.
   */
  shouldRecordOutputs?: boolean;
  /**
   * One entry per tool, by tool name: passed to that tool's `execute` as `options.context`. A tool
   * with a `contextSchema` has its
   * entry checked when the run starts (`runner.context_invalid`). It is never recorded, traced or
   * stored with a paused run;
   * a `resume` takes it again. Default: none.
   */
  toolsContext?: Record<string, JsonValue>;
  /**
   * Runs before each model call of this run and may change it. It replaces the runner's. Default:
   * the runner's.
   */
  prepareStep?: PrepareStep<TContext>;
  /**
   * Decides, before each tool call runs, whether it runs, waits for a person or is denied. It
   * replaces the runner's. Default: the runner's.
   */
  toolApproval?: ToolApproval<TContext>;
  /**
   * Fixes a call to an unknown or inactive tool, or with an invalid input, once per call. It
   * replaces the runner's. Default: the runner's.
   */
  repairToolCall?: RepairToolCall;
  /**
   * How many handlers of one step may run at once: an integer of at least 1, or `Infinity`. It
   * replaces the runner's. Default: the runner's.
   */
  toolCallConcurrency?: number;
  /**
   * The only tools offered in this run, by name. A call to another tool is handled like a call to
   * an unknown tool. Default: all tools.
   */
  activeTools?: readonly string[];
  /**
   * What the final answer must be for this run. It replaces the runner's. Default: the runner's.
   */
  outputSchema?: OutputSchema;
  /**
   * Strict structured output for this run. It replaces the runner's. Default: the runner's.
   */
  isStrictOutput?: boolean;
  /**
   * `true` fills `RunUsage.raw` on each step with the provider's usage object. It replaces the
   * runner's. Default: the runner's.
   */
  shouldIncludeRawUsage?: boolean;
  /**
   * Time limits for this run. They replace the runner's field by field. Default: the runner's.
   */
  timeout?: number | RunTimeouts;
  /**
   * Stop conditions for this run. They replace the runner's, and the default `isStepCount(20)`.
   * Default: none.
   */
  stopWhen?: StopCondition<TContext> | readonly StopCondition<TContext>[];
  /**
   * What happens when a tool handler throws in this run. It overrides the runner's. Default: none.
   */
  toolErrorPolicy?: ToolErrorPolicy;
  /**
   * Emit `step.started` and `step.finished` for this run. It overrides the runner value.
   * Default: none.
   */
  shouldEmitStepEvents?: boolean;
  /**
   * Tools for this run only, added to the runner's tools. On a resume, pass the same tools
   * again: the paused run keeps
   * only their names and declaration hashes. Default: none.
   */
  tools?: RunnerTools;
  /**
   * The system prompt for this run. It replaces the runner `instructions`; an empty string clears
   * them. Default: none.
   */
  instructions?: InstructionsSource;
  /**
   * The id. Default: none.
   */
  id?: string;
  /**
   * The runner. Default: none.
   */
  runner?: {
    /**
     * The id of the runner.
     */
    id: string;
    /**
     * The kind of the runner. Default: none.
     */
    kind?: RunnerKind;
  };
  /**
   * The id of the runner. Default: none.
   */
  runnerId?: string;
  /**
   * The id of the thread. Default: none.
   */
  threadId?: string;
  /**
   * The scope. Default: none.
   */
  scope?: string;
  /**
   * The last sequence number. Default: none.
   */
  lastSequenceNumber?: number;
  /**
   * The outcome. Default: none.
   */
  outcome?: OutcomeRecord;
  /**
   * The messages. Default: none.
   */
  messages?: RunInputMessage[];
  /**
   * The prompt. Default: none.
   */
  prompt?: string;
  /**
   * Cancels the run when it is aborted. A JavaScript caller that passes `signal` gets `TypeError`.
   * Default: none.
   */
  abortSignal?: AbortSignal;
  /**
   * When `true`, the run is not read from or saved to the thread store. Default: none.
   */
  isEphemeral?: boolean;
  /**
   * The model span attributes. Default: none.
   */
  modelSpanAttributes?: Record<string, string>;
  /**
   * `resume` only: who is deciding the approval, when it is not the identity the runner acts for.
   * Default: none.
   */
  approverIdentity?: RunnerIdentity;
  /**
   * `resume` only: the tool input as the person edited it. Default: none.
   */
  editedInput?: unknown;
  /**
   * `resume` only: why the person denied the call. Default: none.
   */
  denialReason?: string;
  /**
   * `resume` only: the parts of a change the person accepted or rejected. Default: none.
   */
  hunks?: ApprovalHunk[];
}

/**
 * What {@link SfRunner#resume} and {@link SfRunner#resumeStream} take: the paused run, the tool
 * call, the decision and, as for a run, its options.
 *
 * @see {@link RunContext}
 * @see {@link SfRunner}
 */
export type ResumeRequest<TContext extends RuntimeContext = RuntimeContext> = Omit<RunContext<TContext>, "denialReason" | "id"> & {
  /**
   * The id of the paused run.
   */
  runId: string;
  /**
   * The id of the tool call that was waiting for approval.
   */
  toolCallId: string;
  /**
   * `true` to run the tool, `false` to deny it.
   */
  approved: boolean;
  /**
   * Why the person denied the call; the model reads it in the denied tool message. Default: none.
   */
  reason?: string;
};

/**
 * The per-run values with the thread store the later persistence package passes. It is not exported
 * from the package.
 *
 * @see {@link RunContext}
 */
export interface InternalRunContext extends RunContext {
  /**
   * The thread store. Default: none.
   */
  threadStore?: RunnerThreadStore | null;
}
