/** One hunk of a change review. */
import { ChangeReviewCellChange } from "./change-review-cell-change.js";

/**
 * One piece of a proposed change that a person can accept or reject on its own.
 *
 * @see {@link ChangeReviewViewModel}
 */
/**
 * The options of a `ChangeReviewHunk`.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewHunkInit {
  /**
   * The id.
   */
  id: string;
  /**
   * The summary.
   */
  summary: string;
  /**
   * Whether accepted.
   */
  isAccepted?: boolean;
  /**
   * The old text.
   */
  oldText?: string | null;
  /**
   * The new text.
   */
  newText?: string | null;
  /**
   * The tabular change.
   */
  tabularChange?: ChangeReviewCellChange | null;
}

/**
 * One piece of a proposed change that a person can accept or reject.
 *
 *
 * @example
 * ```ts
 * import { ChangeReviewHunk } from "@syncfusion/ai-core/ui";
 *
 * const hunk = new ChangeReviewHunk({ id: "h1", summary: "Rename", oldText: "a", newText: "b" });
 * console.log(hunk.isAccepted); // true
 * ```
 *
 * @see {@link SfRunner}
 */
export class ChangeReviewHunk {
  /**
   * true if the reviewer accepted it.
   *
   * @see {@link SfRunner}
   */
  readonly isAccepted: boolean;
  /**
   * The part identifier.
   *
   * @see {@link SfRunner}
   */
  readonly id: string;
  /**
   * The proposed text, or null.
   *
   * @see {@link SfRunner}
   */
  readonly newText: string | null;
  /**
   * The current text, or null.
   *
   * @see {@link SfRunner}
   */
  readonly oldText: string | null;
  /**
   * A short description.
   *
   * @see {@link SfRunner}
   */
  readonly summary: string;
  /**
   * The change, for a table cell, or null.
   *
   * @see {@link SfRunner}
   */
  readonly tabularChange: ChangeReviewCellChange | null;
  /**
   * @param {object} options
   * @param {string} options.hunkId The id of the piece.
   * @param {string} options.summary A short description.
   * @param {boolean} [options.accepted=true] Whether the piece is accepted. It is accepted at
   * first.
   * @param {string | null} [options.oldText] The text before.
   * @param {string | null} [options.newText] The text after.
   * @param {ChangeReviewCellChange | null} [options.tabularChange] The cell change, for a table.
   * @see {@link SfRunner}
   */
  constructor({ id: hunkId, summary, isAccepted: accepted = true, oldText = null, newText = null, tabularChange = null }: ChangeReviewHunkInit) {
    this.id = hunkId;
    this.summary = summary;
    this.isAccepted = Boolean(accepted);
    this.oldText = oldText;
    this.newText = newText;
    this.tabularChange = tabularChange;
  }
}
