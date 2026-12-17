import type { ToolReversibilityKind } from "../tools/tool-declaration.js";

/**
 * What a person decided about a tool call: `approved` or `denied`.
 *
 * @see {@link ApprovalEvent}
 */
export type ApprovalResultKind = "approved" | "denied";

/**
 * A person's accept or reject choice for one piece of a proposed change.
 *
 * @see {@link ApprovalEvent}
 */
export interface ApprovalHunk {
  /**
   * The id of the piece of the change.
   */
  hunkId: string;
  /**
   * `true` when the person accepted this piece.
   */
  accepted: boolean;
  /**
   * A short label for the piece, shown to the person.
   */
  label?: string;
}

/**
 * A person's decision on a tool call: approved or denied, with any edited input, reason and
 * per-piece choices.
 *
 * @see {@link tool}
 * @see {@link ApprovalResultKind}
 * @see {@link RunRecord}
 */
export interface ApprovalEvent {
  /**
   * The id of the tool call the decision is about.
   */
  toolCallId: string;
  /**
   * The name of the tool.
   */
  toolName: string;
  /**
   * What the person decided.
   */
  result: ApprovalResultKind;
  /**
   * The control state hash the person saw when deciding.
   */
  expectedBaseStateHash?: string;
  /**
   * Whether the tool's effect can be undone.
   */
  toolReversibility?: ToolReversibilityKind;
  /**
   * The tool that undoes this one.
   */
  compensatingToolName?: string;
  /**
   * The input the person edited before approving. Absent when the input was not changed.
   */
  editedInput?: unknown;
  /**
   * Why the person denied the call. Absent when it was approved.
   */
  denialReason?: string;
  /**
   * The person's choice for each piece of the change. Absent when the change was decided as a
   * whole.
   */
  hunks?: ApprovalHunk[];
  /**
   * Why approval was asked for, when it was not a plain policy rule.
   */
  reason?: "low_confidence" | "approval_policy";
  /**
   * The confidence that led to the request, between 0 and 1.
   */
  confidence?: number;
  /**
   * The id of the document the call is about.
   */
  documentId?: string;
}

/**
 * A tool call that is waiting for a person to approve or deny it.
 *
 * @see {@link tool}
 * @see {@link ToolReversibilityKind}
 * @see {@link RunRecord}
 */
export interface ApprovalRequest {
  /**
   * The id of the request.
   */
  requestId: string;
  /**
   * The id of the tool call that waits.
   */
  toolCallId: string;
  /**
   * The name of the tool.
   */
  toolName: string;
  /**
   * The input the model supplied.
   */
  input?: unknown;
  /**
   * The control state hash the call expects.
   */
  expectedBaseStateHash?: string;
  /**
   * Whether the tool's effect can be undone.
   */
  toolReversibility?: ToolReversibilityKind;
  /**
   * The tool that undoes this one.
   */
  compensatingToolName?: string;
  /**
   * Why approval was asked for, when it was not a plain policy rule.
   */
  reason?: "low_confidence" | "approval_policy";
  /**
   * The confidence that led to the request, between 0 and 1.
   */
  confidence?: number;
  /**
   * The id of the document the call is about.
   */
  documentId?: string;
}
