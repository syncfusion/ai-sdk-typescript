import type { JsonValue } from "../canonical/json-value.js";
import type { AIError } from "../errors/ai-error.js";
import type { FinishReason } from "../model/finish-reason.js";
import type { RunResult, StoppedBy } from "./run-result.js";
import type { RunStep, RunUsage } from "./run-steps.js";

/**
 * The run started. Always the first event of `fullStream`.
 *
 * @see {@link RunEvent}
 */
export interface StartEvent {
  /**
   * The event type.
   */
  readonly type: "start";
}

/**
 * A step (one model call and the tool calls it asked for) started.
 *
 * @see {@link RunEvent}
 */
export interface StartStepEvent {
  /**
   * The event type.
   */
  readonly type: "start-step";
  /**
   * 0-based, continuing across a pause and resume.
   */
  readonly stepNumber: number;
}

/**
 * A piece of answer text.
 *
 * @see {@link RunEvent}
 */
export interface TextDeltaEvent {
  /**
   * The event type.
   */
  readonly type: "text-delta";
  /**
   * The piece of text.
   */
  readonly text: string;
}

/**
 * A piece of reasoning text.
 *
 * @see {@link RunEvent}
 */
export interface ReasoningDeltaEvent {
  /**
   * The event type.
   */
  readonly type: "reasoning-delta";
  /**
   * The piece of reasoning.
   */
  readonly text: string;
}

/**
 * The model started streaming the arguments of a tool call.
 *
 * @see {@link tool}
 * @see {@link RunEvent}
 */
export interface ToolInputStartEvent {
  /**
   * The event type.
   */
  readonly type: "tool-input-start";
  /**
   * The id of the tool call.
   */
  readonly id: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
}

/**
 * A piece of the arguments of a tool call.
 *
 * @see {@link tool}
 * @see {@link RunEvent}
 */
export interface ToolInputDeltaEvent {
  /**
   * The event type.
   */
  readonly type: "tool-input-delta";
  /**
   * The id of the tool call.
   */
  readonly id: string;
  /**
   * The piece of the argument text.
   */
  readonly delta: string;
}

/**
 * The arguments of a tool call are complete.
 *
 * @see {@link tool}
 * @see {@link RunEvent}
 */
export interface ToolInputEndEvent {
  /**
   * The event type.
   */
  readonly type: "tool-input-end";
  /**
   * The id of the tool call.
   */
  readonly id: string;
}

/**
 * The model asked for a tool call.
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link RunEvent}
 */
export interface ToolCallEvent {
  /**
   * The event type.
   */
  readonly type: "tool-call";
  /**
   * The id of the call.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
  /**
   * The input of the call.
   */
  readonly input: JsonValue;
}

/**
 * A tool call waits for a person.
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link RunEvent}
 */
export interface ToolApprovalRequestEvent {
  /**
   * The event type.
   */
  readonly type: "tool-approval-request";
  /**
   * The id of the call.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
  /**
   * The input of the call.
   */
  readonly input: JsonValue;
  /**
   * Why the call waits, when the policy gave a reason.
   */
  readonly reason?: string;
}

/**
 * A tool call returned.
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link RunEvent}
 */
export interface ToolResultEvent {
  /**
   * The event type.
   */
  readonly type: "tool-result";
  /**
   * The id of the call.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
  /**
   * The input of the call.
   */
  readonly input: JsonValue;
  /**
   * What the tool returned, as text.
   */
  readonly output: string;
  /**
   * `true` for a result that is an envelope or verification failure.
   */
  readonly failed?: boolean;
}

/**
 * A tool call ended with an error (a throw, a timeout, an unknown tool or invalid input).
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link RunEvent}
 */
export interface ToolErrorEvent {
  /**
   * The event type.
   */
  readonly type: "tool-error";
  /**
   * The id of the call.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
  /**
   * The input of the call.
   */
  readonly input: JsonValue;
  /**
   * The error of the call.
   */
  readonly error: AIError;
}

/**
 * A tool call was denied, and its handler did not run.
 *
 * @see {@link tool}
 * @see {@link RunEvent}
 */
export interface ToolOutputDeniedEvent {
  /**
   * The event type.
   */
  readonly type: "tool-output-denied";
  /**
   * The id of the call.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
}

/**
 * A step ended.
 *
 * @see {@link RunStep}
 * @see {@link FinishReason}
 * @see {@link RunEvent}
 */
export interface FinishStepEvent {
  /**
   * The event type.
   */
  readonly type: "finish-step";
  /**
   * The step. Its `warnings` are filled only on the final result.
   */
  readonly step: RunStep;
  /**
   * Why the step's model call stopped, when the provider said.
   */
  readonly finishReason: FinishReason | undefined;
  /**
   * The tokens of the step's model call.
   */
  readonly usage: RunUsage;
}

/**
 * The run completed or paused. The last event of such a run.
 *
 * @see {@link FinishReason}
 * @see {@link RunUsage}
 * @see {@link RunEvent}
 */
export interface FinishEvent {
  /**
   * The event type.
   */
  readonly type: "finish";
  /**
   * The finish reason of the last step.
   */
  readonly finishReason: FinishReason | undefined;
  /**
   * The tokens of the whole run.
   */
  readonly totalUsage: RunUsage;
  /**
   * Why the loop ended.
   */
  readonly stoppedBy: StoppedBy | undefined;
  /**
   * The result of the run.
   */
  readonly result: RunResult;
}

/**
 * The run was cancelled. The last event of such a run.
 *
 * @see {@link RunEvent}
 */
export interface AbortEvent {
  /**
   * The event type.
   */
  readonly type: "abort";
  /**
   * Why the run was cancelled, when known.
   */
  readonly reason?: string;
}

/**
 * The run failed. The last event of such a run.
 *
 * @see {@link AIError}
 * @see {@link RunEvent}
 */
export interface ErrorEvent {
  /**
   * The event type.
   */
  readonly type: "error";
  /**
   * Why the run failed.
   */
  readonly error: AIError;
}

/**
 * A snapshot of the structured answer so far. Untrusted: it can change and can be missing fields.
 *
 * @see {@link RunEvent}
 * @see {@link ElementEvent}
 */
export interface PartialOutputEvent {
  /**
   * The event type.
   */
  readonly type: "partial-output";
  /**
   * 1 for the first answer, 2 for the repair turn.
   */
  readonly attempt: number;
  /**
   * The number of text pieces of this attempt received so far.
   */
  readonly afterChunk: number;
  /**
   * The answer so far, with open structures closed.
   */
  readonly value: JsonValue;
  /**
   * RFC 6901 pointers of the finished values, in completion order; the root is `""`.
   */
  readonly completePaths: readonly string[];
}

/**
 * A finished item of an array property of the structured answer. Untrusted until the run
 * finishes.
 *
 * @see {@link RunEvent}
 * @see {@link PartialOutputEvent}
 */
export interface ElementEvent {
  /**
   * The event type.
   */
  readonly type: "element";
  /**
   * 1 for the first answer, 2 for the repair turn.
   */
  readonly attempt: number;
  /**
   * The number of text pieces of this attempt received so far.
   */
  readonly afterChunk: number;
  /**
   * The RFC 6901 pointer of the array property, for example `/invoices`.
   */
  readonly path: string;
  /**
   * The index of the item in the array.
   */
  readonly index: number;
  /**
   * The item.
   */
  readonly value: JsonValue;
}

/**
 * One event of `fullStream`, keyed by `type`.
 *
 * @see {@link StartEvent}
 * @see {@link StartStepEvent}
 */
export type RunEvent =
  | StartEvent
  | StartStepEvent
  | TextDeltaEvent
  | ReasoningDeltaEvent
  | ToolInputStartEvent
  | ToolInputDeltaEvent
  | ToolInputEndEvent
  | ToolCallEvent
  | ToolApprovalRequestEvent
  | ToolResultEvent
  | ToolErrorEvent
  | ToolOutputDeniedEvent
  | FinishStepEvent
  | FinishEvent
  | PartialOutputEvent
  | ElementEvent
  | AbortEvent
  | ErrorEvent;
