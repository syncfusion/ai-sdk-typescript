/** Callback events and the callbacks of a run. */
import type { AIError, AIProvider, JsonValue, ModelCallSettings, ModelMessage, RunFailureKind, RunMessage, RunRecord, RunResult, RunStep } from "@syncfusion/ai-contract";
import type { RuntimeContext } from "./runtime-context.js";
import type { RunUpdate } from "./run-updates.js";

/**
 * What `onError` receives: the failed run's record and reason, or the error that was thrown.
 *
 * @see {@link UpdateHandler}
 */
export interface RunErrorEvent {
  /**
   * The failed run's record, or null when an exception was thrown.
   */
  record?: RunRecord;
  /**
   * Why the run failed, or null.
   */
  failureReason?: RunFailureKind;
  /**
   * The exception, or null when the run failed.
   */
  error?: Error;
}

/**
 * The provider and model id a step calls.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface CallbackModel {
  /**
   * The provider, such as `openai`. Default: none.
   */
  provider?: string;
  /**
   * The model id. Default: none.
   */
  modelId?: string;
}

/**
 * What `onStart` receives.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface RunStartEvent<TContext extends RuntimeContext = RuntimeContext> {
  /**
   * The id of the run.
   */
  runId: string;
  /**
   * The model the run starts with.
   */
  model: CallbackModel;
  /**
   * The call settings of the run.
   */
  settings: ModelCallSettings;
  /**
   * The run's `runtimeContext`. Default: none.
   */
  runtimeContext?: TContext;
}

/**
 * What `onStepStart` receives.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface StepStartEvent<TContext extends RuntimeContext = RuntimeContext> {
  /**
   * The 0-based step number, continuing across a pause and resume.
   */
  stepNumber: number;
  /**
   * The model the step calls.
   */
  model: CallbackModel;
  /**
   * The messages the step starts with, as a frozen copy.
   */
  messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * The run's `runtimeContext`. Default: none.
   */
  runtimeContext?: TContext;
}

/**
 * One tool call, as the tool callbacks see it.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface CallbackToolCall {
  /**
   * The id of the call.
   */
  toolCallId: string;
  /**
   * The name of the tool.
   */
  toolName: string;
  /**
   * The input of the call.
   */
  input: JsonValue;
}

/**
 * What `onToolExecutionStart` receives.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface ToolExecutionStartEvent {
  /**
   * The call that starts.
   */
  toolCall: CallbackToolCall;
  /**
   * The messages the handler sees, as a frozen copy.
   */
  messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * The tool's entry of `toolsContext`. Default: none.
   */
  toolContext?: JsonValue;
}

/**
 * How a tool call ended, as `onToolExecutionEnd` sees it.
 *
 * @see {@link ToolErrorPolicy}
 */
export type ToolExecutionOutput = { type: "tool-result"; output: string } | { type: "tool-error"; error: AIError };

/**
 * What `onToolExecutionEnd` receives.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface ToolExecutionEndEvent extends ToolExecutionStartEvent {
  /**
   * How long the handler took, in milliseconds.
   */
  toolExecutionMs: number;
  /**
   * What the call returned, or the error it ended with.
   */
  toolOutput: ToolExecutionOutput;
}

/**
 * What `prepareStep` receives before each model call.
 *
 * @see {@link PrepareStep}
 */
export interface PrepareStepEvent<TContext extends RuntimeContext = RuntimeContext> {
  /**
   * The 0-based step number; it continues across a pause and resume.
   */
  stepNumber: number;
  /**
   * The steps of the run so far.
   */
  steps: readonly RunStep[];
  /**
   * The messages the call would send, as a frozen copy.
   */
  messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * The model the call would use.
   */
  model: CallbackModel;
  /**
   * The run's `runtimeContext`, as `prepareStep` last set it. Default: none.
   */
  runtimeContext?: TContext;
  /**
   * The run's `toolsContext`, as `prepareStep` last set it. Default: none.
   */
  toolsContext?: Record<string, JsonValue>;
}

/**
 * What `prepareStep` returns: changes for the coming model call. An omitted field changes nothing.
 *
 * @see {@link PrepareStep}
 */
export interface PrepareStepResult<TContext extends RuntimeContext = RuntimeContext> extends ModelCallSettings {
  /**
   * The provider for this call, used instead of routing. Default: none.
   */
  provider?: AIProvider;
  /**
   * The only tools offered on this call, by name. Default: none.
   */
  activeTools?: readonly string[];
  /**
   * The messages sent on this call instead of the history. The record keeps its own. Default: none.
   */
  messages?: ModelMessage[];
  /**
   * The system prompt of this call. Default: none.
   */
  instructions?: string;
  /**
   * A new `runtimeContext` for this call and every later step. Default: none.
   */
  runtimeContext?: TContext;
  /**
   * A new `toolsContext` for this call and every later step. Default: none.
   */
  toolsContext?: Record<string, JsonValue>;
}

/**
 * Runs before each model call and may change what that call sends. The run fails with
 * `runner.step_hook_failed` when it throws.
 *
 * @see {@link PrepareStepEvent}
 * @see {@link PrepareStepResult}
 * @see {@link SfRunner}
 */
export type PrepareStep<TContext extends RuntimeContext = RuntimeContext> = (
  event: PrepareStepEvent<TContext>,
) => PrepareStepResult<TContext> | undefined | void | Promise<PrepareStepResult<TContext> | undefined | void>;

/**
 * Hooks that let a host react to a run without reading its stream. Each may return a promise, which
 * the runner awaits.
 *
 * @see {@link RunUpdate}
 * @see {@link RunErrorEvent}
 * @see {@link RunnerOptions}
 */
export interface UpdateHandler<TContext extends RuntimeContext = RuntimeContext> {
  /**
   * Once, when the run starts.
   *
   * @param event The run id, model, settings and `runtimeContext`.
   */
  onStart?(event: RunStartEvent<TContext>): void | Promise<void>;
  /**
   * At the start of each step, before its model call.
   *
   * @param event The step number, model, messages and `runtimeContext`.
   */
  onStepStart?(event: StepStartEvent<TContext>): void | Promise<void>;
  /**
   * When a tool handler starts.
   */
  onToolExecutionStart?: (event: ToolExecutionStartEvent) => void | Promise<void>;
  /**
   * When a tool handler ends, with its output or its error.
   */
  onToolExecutionEnd?: (event: ToolExecutionEndEvent) => void | Promise<void>;
  /**
   * Every update, in order, before it reaches the consumer.
   */
  onChunk?: (update: RunUpdate) => void | Promise<void>;
  /**
   * A step that ended: after its tool results, or at once for a step without tools.
   */
  onStepEnd?: (step: RunStep) => void | Promise<void>;
  /**
   * Once, after the `run.completed` update.
   */
  onEnd?: (result: RunResult) => void | Promise<void>;
  /**
   * Once, after `run.failed`, or when the run throws.
   */
  onError?: (event: RunErrorEvent) => void | Promise<void>;
}
