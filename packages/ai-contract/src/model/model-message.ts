import type { RunMessageKind } from "../run-record/run-message.js";
import type { ToolInputExample } from "../tools/tool-declaration.js";

/**
 * A message as it is sent to a model.
 *
 * @see {@link tool}
 * @see {@link ModelRequest}
 */
export interface ModelMessage {
  /**
   * Who wrote the message, such as `user`, `assistant` or `tool`. Absent when the adapter infers
   * it.
   */
  role?: RunMessageKind;
  /**
   * The message text. Absent for a tool call that has no text.
   */
  text?: string;
  /**
   * The id of the tool call this message answers or makes. Set on tool messages.
   */
  toolCallId?: string;
  /**
   * The name of the tool this message answers or makes. Set on tool messages.
   */
  toolName?: string;
  /**
   * The input the model gave the tool. Set on the message that makes the call.
   */
  toolInput?: unknown;
}

/**
 * A tool as it is offered to a model.
 *
 * @see {@link tool}
 * @see {@link ToolInputExample}
 * @see {@link ModelRequest}
 */
export interface ModelToolDeclaration {
  /**
   * The tool name the model uses to call it.
   */
  name: string;
  /**
   * What the tool does, written for the model. Absent when the tool has no description.
   */
  description?: string;
  /**
   * A JSON Schema for the tool's input. Absent when the tool takes no input.
   */
  inputSchema?: Record<string, unknown>;
  /**
   * Example inputs of the tool. Anthropic gets them as `input_examples`; the other providers append
   * them to the description. Default: none.
   */
  inputExamples?: ToolInputExample[];
}
