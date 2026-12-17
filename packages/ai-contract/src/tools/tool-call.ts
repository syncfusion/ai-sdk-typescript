import type { ModelToolDeclaration } from "../model/model-message.js";

/**
 * A tool call a model asked for. `input` is the parsed JSON the model supplied and is not checked.
 *
 * @see {@link tool}
 * @see {@link ModelTurn}
 */
export interface ToolCall {
  /**
   * The id of the call; the tool result carries the same id.
   */
  id: string;
  /**
   * The tool the model asked for. Absent when the provider sent a fragment without a name.
   */
  name?: string;
  /**
   * The parsed input the model supplied. It is not checked against the tool's schema.
   */
  input: unknown;
}

/**
 * A tool call that a framework, such as a Vercel AI SDK agent, already ran with its own tool. The
 * runner records the
 * call and its output and never runs it again. Approval and authorization do not apply to it.
 *
 * @see {@link tool}
 * @see {@link ModelToolDeclaration}
 * @see {@link ModelTurn}
 */
export interface ToolExecutedCall {
  /**
   * The id of the call.
   */
  id: string;
  /**
   * The name of the tool that ran.
   */
  name: string;
  /**
   * The input the tool ran with.
   */
  input: NonNullable<ModelToolDeclaration["inputSchema"]>;
  /**
   * What the tool returned, as text.
   */
  output: string;
  /**
   * The tool threw; `output` holds the error text.
   */
  failed?: boolean;
}
