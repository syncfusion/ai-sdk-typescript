/** Types of change review: stores, inputs, decisions, kinds and options. */
import { ChangeReviewHunk } from "./change-review-hunk.js";
import type { ChangeReviewHunkInit } from "./change-review-hunk.js";
import { ChangeReviewCellChange } from "./change-review-cell-change.js";

/**
 * The session store that is told the decision of a change review.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewStore {
  /**
   * Decides the approval.
   *
   * @param decision The decision.
   * @returns The approval.
   */
  decideApproval(decision: ChangeReviewDecision): unknown;
}

/**
 * One cell change in the tool input the person approved.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewCellChangeInput {
  /**
   * The row key.
   */
  rowKey: string;
  /**
   * The name of the column.
   */
  columnName: string;
  /**
   * The old value.
   */
  oldValue: unknown;
  /**
   * The new value.
   */
  newValue: unknown;
  /**
   * The old formula. Default: none.
   */
  oldFormula?: string;
  /**
   * The new formula. Default: none.
   */
  newFormula?: string;
}

/**
 * The tool input for the pieces that are accepted.
 *
 * @see {@link SfRunner}
 */
export type ChangeReviewEditedInput = { changes: ChangeReviewCellChangeInput[] } | { replacementText: string };

/**
 * The decision a change review sends to the run.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewDecision {
  /**
   * The id of the run.
   */
  runId: string;
  /**
   * The id of the call.
   */
  callId: string;
  /**
   * Whether approved.
   */
  isApproved: boolean;
  /**
   * The edited arguments.
   */
  editedArguments: ChangeReviewEditedInput;
  /**
   * The hunks.
   */
  hunks: Array<{ hunkId: string; accepted: boolean }>;
}

/**
 * The kinds of change a review can show: `Text`, `Tabular` and `JsonOrCode`.
 *
 * @type {ReadonlyArray<string>}
 *
 * @see {@link SfRunner}
 */
export const CHANGE_REVIEW_KINDS = Object.freeze(["Text", "Tabular", "JsonOrCode"]);

/**
 * The kind of change under review: text, table, or JSON and code.
 *
 * @see {@link SfRunner}
 */
export type ChangeReviewKind = "Text" | "Tabular" | "JsonOrCode";

/**
 * The options of a `ChangeReviewViewModel`.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewOptions {
  /**
   * The kind. Default: none.
   */
  kind?: ChangeReviewKind;
  /**
   * The hunks. Default: none.
   */
  hunks?: Array<ChangeReviewHunk | ChangeReviewHunkInit>;
  /**
   * The id of the run. Default: `"run-1"`.
   */
  runId?: string | null;
  /**
   * The id of the tool call. Default: none.
   */
  toolCallId?: string | null;
  /**
   * The name of the tool. Default: none.
   */
  toolName?: string | null;
  /**
   * The expected base state hash. Default: `"sha256:base"`.
   */
  expectedBaseStateHash?: string | null;
  /**
   * The current state hash. Default: `"sha256:current"`.
   */
  currentStateHash?: string | null;
  /**
   * Whether dirty editor locked. Default: none.
   */
  isDirtyEditorLocked?: boolean;
  /**
   * The base state. Default: none.
   */
  baseState?: unknown;
  /**
   * The current user state. Default: none.
   */
  currentUserState?: unknown;
  /**
   * The proposed agent state. Default: none.
   */
  proposedAgentState?: unknown;
  /**
   * The callback for on apply accepted. Default: none.
   */
  onApplyAccepted?: ((acceptedHunks: ChangeReviewHunk[]) => void | Promise<void>) | null;
  /**
   * The store. Default: none.
   */
  store?: ChangeReviewStore | null;
}

/**
 * The options of `ChangeReviewViewModel.fromTabularChanges`: the constructor's, and a callback for
 * cell changes.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewTabularOptions extends Omit<ChangeReviewOptions, "kind" | "hunks"> {
  /**
   * The callback for on apply tabular. Default: none.
   */
  onApplyTabular?: (changes: ChangeReviewCellChange[]) => void | Promise<void>;
}
