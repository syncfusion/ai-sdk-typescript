/** The conflict state of a change review. */
/**
 * The situation where the thing the agent wants to change was modified by someone else after the
 * agent read it.
 *
 * It holds the three versions that a person needs to decide: the one the agent started from, the
 * one that is there now,
 * and the one the agent proposes. `resolutionChoice` stays empty until the person picks one.
 *
 * @see {@link ChangeReviewViewModel}
 */
/**
 * The options of a `ChangeReviewConflictState`.
 *
 * @see {@link SfRunner}
 */
export interface ChangeReviewConflictStateOptions {
  /**
   * The expected base state hash.
   */
  expectedBaseStateHash: string;
  /**
   * The current state hash.
   */
  currentStateHash: string;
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
   * The resolution choice. Default: none.
   */
  resolutionChoice?: string | null;
}

/**
 * The three versions behind a conflict (base, current and proposed) and how the person resolved it.
 *
 *
 * @example
 * ```ts
 * import { ChangeReviewConflictState } from "@syncfusion/ai-core/ui";
 *
 * const state = new ChangeReviewConflictState({
 *   expectedBaseStateHash: "sha256:aaa",
 *   currentStateHash: "sha256:bbb",
 * });
 * console.log(state.isDirtyEditorLocked); // false
 * ```
 *
 * @see {@link SfRunner}
 */
export class ChangeReviewConflictState {
  /**
   * The state the agent started from, or null.
   *
   * @see {@link SfRunner}
   */
  readonly baseState: unknown;
  /**
   * The state hash the document has now.
   *
   * @see {@link SfRunner}
   */
  readonly currentStateHash: string;
  /**
   * The state the user has now, or null.
   *
   * @see {@link SfRunner}
   */
  readonly currentUserState: unknown;
  /**
   * The state hash the agent based its change on.
   *
   * @see {@link SfRunner}
   */
  readonly expectedBaseStateHash: string;
  /**
   * true if the user is editing, so the change cannot be applied.
   *
   * @see {@link SfRunner}
   */
  readonly isDirtyEditorLocked: boolean;
  /**
   * The state the agent proposes, or null.
   *
   * @see {@link SfRunner}
   */
  readonly proposedAgentState: unknown;
  /**
   * The reviewer's choice, KeepUser or AcceptAgent, or null if unresolved.
   *
   * @see {@link SfRunner}
   */
  readonly resolutionChoice: string | null;
  /**
   * @param {object} options
   * @param {string} options.expectedBaseStateHash The state the agent started from.
   * @param {string} options.currentStateHash The state the thing is in now.
   * @param {boolean} [options.isDirtyEditorLocked=false] Whether the person is editing it right
   * now.
   * @param {unknown} [options.baseState] The version the agent started from.
   * @param {unknown} [options.currentUserState] The version that is there now.
   * @param {unknown} [options.proposedAgentState] The version the agent proposes.
   * @param {string | null} [options.resolutionChoice] The version the person picked, when they
   * picked one.
   * @see {@link SfRunner}
   */
  constructor({
    expectedBaseStateHash,
    currentStateHash,
    isDirtyEditorLocked = false,
    baseState = null,
    currentUserState = null,
    proposedAgentState = null,
    resolutionChoice = null,
  }: ChangeReviewConflictStateOptions) {
    this.expectedBaseStateHash = expectedBaseStateHash;
    this.currentStateHash = currentStateHash;
    this.isDirtyEditorLocked = Boolean(isDirtyEditorLocked);
    this.baseState = baseState;
    this.currentUserState = currentUserState;
    this.proposedAgentState = proposedAgentState;
    this.resolutionChoice = resolutionChoice;
  }
}
