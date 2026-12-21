/**
 * The reason chips a person can pick when they mark an answer as unhelpful.
 *
 * Using a fixed list keeps feedback comparable across applications and lets the rating API
 * reject a reason it does not know.
 *
 * @type {ReadonlyArray<string>}
 * @see {@link OUTCOME_KINDS}
 */
export const CANONICAL_FEEDBACK_REASON_CHIPS = Object.freeze([
  "Inaccurate",
  "Outdated source",
  "Missing source",
  "Wrong tool called",
  "Formatting",
]);

/**
 * A reason a person can pick when they rate an answer down.
 *
 * @see {@link OutcomeRecord}
 */
export type FeedbackReasonChipKind = "Inaccurate" | "Outdated source" | "Missing source" | "Wrong tool called" | "Formatting";
