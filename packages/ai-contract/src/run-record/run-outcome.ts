/**
 * The three ways a run can end from the customer's point of view: the agent `resolved` it alone,
 * a person `assisted`, or it was `escalated` to a person.
 *
 * @type {ReadonlyArray<string>}
 * @see {@link TOOL_REVERSIBILITY_KINDS}
 */
export const OUTCOME_KINDS = Object.freeze(["resolved", "assisted", "escalated"]);

/**
 * How a run ended for the user: resolved, assisted or escalated.
 *
 * @see {@link OutcomeRecord}
 */
export type OutcomeKind = "resolved" | "assisted" | "escalated";

/**
 * The outcome of a run, with an optional quality score.
 *
 * @see {@link OutcomeKind}
 * @see {@link RunRecord}
 */
export interface OutcomeRecord {
  /**
   * How the run ended for the user.
   */
  state: OutcomeKind;
  /**
   * A quality score between 0 and 1. Absent when the run was not scored.
   */
  qualityScore?: number;
}
