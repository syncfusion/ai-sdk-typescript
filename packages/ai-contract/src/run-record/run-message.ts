import type { CitationSource } from "../model/citation-source.js";

/**
 * Who wrote a {@link RunMessage}: the `user`, the `assistant` or a `tool`.
 *
 * @see {@link RunMessage}
 */
export type RunMessageKind = "user" | "assistant" | "tool";

/**
 * One message in a run: a user, assistant or tool turn, with optional reasoning and citations.
 *
 * @see {@link RunMessageKind}
 * @see {@link CitationSource}
 * @see {@link NeedsApprovalOptions}
 */
export interface RunMessage {
  /**
   * Who wrote the message.
   */
  role: RunMessageKind;
  /**
   * The message text. Absent for a turn that only called tools.
   */
  text?: string;
  /**
   * The reasoning the model returned. Absent when it returned none.
   */
  reasoning?: string;
  /**
   * The sources the message cites. Absent when it cites none.
   */
  citations?: CitationSource[];
  /**
   * `true` while the message is still streaming. Absent once it is complete.
   */
  partial?: boolean;
  /**
   * The id of the tool call. Set on tool messages.
   */
  toolCallId?: string;
  /**
   * The name of the tool. Set on tool messages.
   */
  toolName?: string;
  /**
   * `true` when the tool failed. Set on tool messages.
   */
  failed?: boolean;
}
