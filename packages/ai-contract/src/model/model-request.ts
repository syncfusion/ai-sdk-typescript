import type { ModelCallSettings } from "./model-call-settings.js";
import type { ModelMessage, ModelToolDeclaration } from "./model-message.js";
import type { SchemaNode } from "./schema-node.js";

/**
 * One request to a model: the messages so far and the tools it may call.
 *
 * @see {@link ModelCallSettings}
 * @see {@link ModelMessage}
 * @see {@link AIProvider}
 */
export interface ModelRequest extends ModelCallSettings {
  /**
   * The conversation so far.
   */
  messages?: ModelMessage[];
  /**
   * The system prompt for this call. It is not a message and is not stored in the run.
   */
  instructions?: string;
  /**
   * The tools the model may call. Absent when no tool is offered.
   */
  tools?: ModelToolDeclaration[];
  /**
   * A JSON Schema the answer must follow. Absent when the answer is free text.
   */
  outputSchema?: SchemaNode;
  /**
   * `true` when the answer must be JSON with no fixed schema (`Output.json`). Absent otherwise.
   */
  isJsonOutput?: boolean;
  /**
   * The schema name for providers that take one. Absent means `structured_output`.
   */
  outputName?: string;
  /**
   * What the answer is, for providers that take a description. Absent when none is set.
   */
  outputDescription?: string;
  /**
   * `true` when the caller asked for strict structured-output mode.
   */
  isStrictOutput?: boolean;
  /**
   * Aborts the call when it fires. A JavaScript caller that passes `signal` gets `TypeError`.
   */
  abortSignal?: AbortSignal;
  /**
   * The provider API version to call. Absent when the adapter uses its own.
   */
  apiVersion?: string;
  /**
   * Called with every raw chunk a streaming provider sends.
   */
  onChunk?: (chunk: unknown) => void;
  /**
   * Called for every piece a streaming provider sends, also tool-call fragments. The runner uses it
   * to time the gap between pieces.
   */
  onActivity?: () => void;
}
