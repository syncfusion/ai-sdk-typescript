import type { JsonValue } from "../canonical/json-value.js";
import type { RunMessage } from "../run-record/run-message.js";

/**
 * What a `requiresApproval` function receives with the tool input.
 *
 * @see {@link RunMessage}
 * @see {@link tool}
 * @see {@link NeedsApprovalPredicate}
 */
export interface NeedsApprovalOptions {
  /**
   * The id of the call being checked.
   */
  readonly toolCallId: string;
  /**
   * A frozen snapshot of the messages the model saw, up to and including the turn that requested
   * the call.
   */
  readonly messages: ReadonlyArray<Readonly<RunMessage>>;
  /**
   * This tool's entry of the run's `toolsContext`. Default: absent, when the run gave the tool
   * none.
   */
  readonly context?: JsonValue;
}

/**
 * Decides whether one call needs a person's approval. A throw fails the run with
 * `runner.step_hook_failed`.
 *
 * @see {@link NeedsApprovalOptions}
 * @see {@link ToolDeclaration}
 */
export type NeedsApprovalPredicate = (input: never, options: NeedsApprovalOptions) => boolean | Promise<boolean>;

/**
 * What a dynamic `description` function receives.
 *
 * @see {@link tool}
 * @see {@link DescriptionFactory}
 */
export interface DescriptionOptions {
  /**
   * The 0-based number of the model call the tool is offered on.
   */
  stepNumber: number;
  /**
   * The run's `runtimeContext`. Default: none.
   */
  runtimeContext?: object;
}

/**
 * Writes a tool's description for one model call. A throw fails the run with
 * `runner.step_hook_failed`.
 *
 * @see {@link DescriptionOptions}
 * @see {@link ToolDeclaration}
 */
export type DescriptionFactory = (options: DescriptionOptions) => string | Promise<string>;

/**
 * What a `toModelOutput` function receives.
 *
 * @see {@link JsonValue}
 * @see {@link ToModelOutput}
 */
export interface ToModelOutputOptions {
  /**
   * The id of the call.
   */
  toolCallId: string;
  /**
   * The input the handler got.
   */
  input: JsonValue;
  /**
   * What the handler returned.
   */
  output: JsonValue | Error | undefined;
}

/**
 * What the model reads as a tool's result: text, or JSON that is sent as its JSON text.
 *
 * @see {@link JsonValue}
 * @see {@link ToModelOutput}
 */
export type ToolModelOutput = { type: "text"; value: string } | { type: "json"; value: JsonValue };

/**
 * Turns a handler's result into what the model reads, in place of the default serialization. A
 * throw is a tool error `tool.handler_failed`.
 *
 * @see {@link ToModelOutputOptions}
 * @see {@link ToolModelOutput}
 * @see {@link ToolDeclaration}
 */
export type ToModelOutput = (options: ToModelOutputOptions) => ToolModelOutput | Promise<ToolModelOutput>;
