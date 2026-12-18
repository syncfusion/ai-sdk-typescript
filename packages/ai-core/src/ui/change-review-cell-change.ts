/** One cell change of a change review. */
/**
 * One changed cell in a table: the row, the column, and the value or formula before and after.
 *
 * @see {@link ChangeReviewViewModel.fromTabularChanges}
 */
/**
 * The options of a `ChangeReviewCellChange`.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewCellChangeOptions {
  /**
   * The row key.
   */
  rowKey: string;
  /**
   * The name of the column.
   */
  columnName: string;
  /**
   * The old value. Default: none.
   */
  oldValue?: unknown;
  /**
   * The new value. Default: none.
   */
  newValue?: unknown;
  /**
   * The old formula. Default: none.
   */
  oldFormula?: string | null;
  /**
   * The new formula. Default: none.
   */
  newFormula?: string | null;
}

/**
 * One cell change in a table or spreadsheet review: row, column, old and new value, and formulas.
 *
 *
 * @example
 * ```ts
 * import { ChangeReviewCellChange } from "@syncfusion/ai-core/ui";
 *
 * const change = new ChangeReviewCellChange({
 *   rowKey: "r1",
 *   columnName: "Total",
 *   oldValue: 1,
 *   newValue: 2,
 * });
 * console.log(change.columnName, change.oldValue, change.newValue); // Total 1 2
 * ```
 *
 * @see {@link SfRunner}
 */
export class ChangeReviewCellChange {
  /**
   * The column the cell is in.
   *
   * @see {@link SfRunner}
   */
  readonly columnName: string;
  /**
   * The proposed formula, or null.
   *
   * @see {@link SfRunner}
   */
  readonly newFormula: string | null;
  /**
   * The proposed value, or null.
   *
   * @see {@link SfRunner}
   */
  readonly newValue: unknown;
  /**
   * The current formula, or null.
   *
   * @see {@link SfRunner}
   */
  readonly oldFormula: string | null;
  /**
   * The current value, or null.
   *
   * @see {@link SfRunner}
   */
  readonly oldValue: unknown;
  /**
   * The row the cell is in.
   *
   * @see {@link SfRunner}
   */
  readonly rowKey: string;
  /**
   * @param {object} options
   * @param {string} options.rowKey The key of the row.
   * @param {string} options.columnName The column.
   * @param {unknown} [options.oldValue] The value before.
   * @param {unknown} [options.newValue] The value after.
   * @param {string | null} [options.oldFormula] The formula before, for a spreadsheet.
   * @param {string | null} [options.newFormula] The formula after.
   * @see {@link SfRunner}
   */
  constructor({ rowKey, columnName, oldValue = null, newValue = null, oldFormula = null, newFormula = null }: ChangeReviewCellChangeOptions) {
    this.rowKey = rowKey;
    this.columnName = columnName;
    this.oldValue = oldValue;
    this.newValue = newValue;
    this.oldFormula = oldFormula;
    this.newFormula = newFormula;
  }
}
