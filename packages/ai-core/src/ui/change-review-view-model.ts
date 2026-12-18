/** Builds the view model of a change review. */
import { ChangeReviewConflictState } from "./change-review-conflict-state.js";
import type { ChangeReviewEditedInput, ChangeReviewKind, ChangeReviewOptions, ChangeReviewStore, ChangeReviewTabularOptions } from "./change-review-types.js";
import { ChangeReviewHunk } from "./change-review-hunk.js";
import { ChangeReviewCellChange } from "./change-review-cell-change.js";
import type { ChangeReviewCellChangeOptions } from "./change-review-cell-change.js";
import { stateHash } from "./state-hash.js";

/**
 * The state of a screen where a person reviews the changes an agent proposes, and accepts or
 * rejects each piece.
 *
 * A review holds a list of pieces (hunks). It can be built from a table of cell changes, or from a
 * unified patch (the
 * format of `git diff`). The person accepts or rejects each hunk, and
 * {@link ChangeReviewViewModel#applySelected} applies only the
 * accepted ones, and tells the run which tool input was approved. When what the agent wants to
 * change was modified in
 * the meantime, the review has a conflict state and refuses to apply until the person has chosen a
 * version.
 *
 * @example
 * ```js
 * import { ChangeReviewViewModel } from "@syncfusion/ai-ui-core";
 *
 * const review = ChangeReviewViewModel.fromUnifiedPatch(patchText, { runId, toolCallId, store });
 * review.setHunkAccepted("hunk-2", false);
 * console.log(review.applySummaryLabel); // "Apply Selected (1/2)"
 * await review.applySelected();
 * ```
 *
 * @see {@link ChangeReviewConflictState}
 * @see {@link InlinePromptViewModel}
 */
const REDACTION_MARKER = /\[REDACTED(?::[^\]]+)?\]/;

/**
 * The state behind a change-review card: its pieces, any conflict, and applying the accepted ones.
 *
 *
 * @example
 * ```ts
 * import { ChangeReviewViewModel } from "@syncfusion/ai-core/ui";
 *
 * const patch = "--- a/n.txt\n+++ b/n.txt\n@@ -1 +1 @@\n-old\n+new\n";
 * const review = ChangeReviewViewModel.fromUnifiedPatch(patch);
 * console.log(review.hunks.length, review.hunks[0].isAccepted); // 1 true
 * review.rejectAll();
 * console.log(review.hunks[0].isAccepted); // false
 * ```
 *
 * @see {@link SfRunner}
 */
export class ChangeReviewViewModel {
  /**
   * The conflict, or null if the change applies cleanly.
   *
   * @see {@link SfRunner}
   */
  get conflictState(): ChangeReviewConflictState | null {
    return this.#conflictState;
  }

  #conflictState: ChangeReviewConflictState | null;
  /**
   * The current state hash, or null.
   *
   * @see {@link SfRunner}
   */
  get currentStateHash(): string | null {
    return this.#currentStateHash;
  }

  #currentStateHash: string | null;
  /**
   * The state hash the change is based on, or null.
   *
   * @see {@link SfRunner}
   */
  readonly expectedBaseStateHash: string | null;
  /**
   * Whether the user is editing, which blocks applying the change.
   *
   * @see {@link SfRunner}
   */
  get isDirtyEditorLocked(): boolean {
    return this.#isDirtyEditorLocked;
  }

  #isDirtyEditorLocked: boolean;
  /**
   * The kind of content.
   *
   * @see {@link SfRunner}
   */
  readonly kind: ChangeReviewKind;
  /**
   * The run, or null.
   *
   * @see {@link SfRunner}
   */
  readonly runId: string | null;
  /**
   * The tool call that proposed the change, or null.
   *
   * @see {@link SfRunner}
   */
  readonly toolCallId: string | null;
  /**
   * The tool, or null.
   *
   * @see {@link SfRunner}
   */
  readonly toolName: string | null;
  #hunks!: ChangeReviewHunk[];
  #onApplyAccepted: ChangeReviewOptions["onApplyAccepted"];
  #store: ChangeReviewStore | null;

  /**
   * @param {object} [options]
   * @param {"Text" | "Tabular" | "JsonOrCode"} [options.kind="Text"] The kind of change. See
   * `CHANGE_REVIEW_KINDS`.
   * @param {Array<ChangeReviewHunk | object>} [options.hunks] The pieces of the change.
   * @param {string | null} [options.runId] The run that proposed the change.
   * @param {string | null} [options.toolCallId] The tool call that proposed the change.
   * @param {string | null} [options.toolName] The tool that proposed the change.
   * @param {string | null} [options.expectedBaseStateHash] The state the agent started from.
   * @param {string | null} [options.currentStateHash] The state now. A difference from the expected
   * one makes the review a conflict.
   * @param {boolean} [options.isDirtyEditorLocked=false] Whether the person is editing the target
   * right now. It also makes the review a conflict.
   * @param {unknown} [options.baseState] The version the agent started from, for the conflict
   * screen.
   * @param {unknown} [options.currentUserState] The version that is there now, for the conflict
   * screen.
   * @param {unknown} [options.proposedAgentState] The version the agent proposes, for the conflict
   * screen.
   * @param {(acceptedHunks: ChangeReviewHunk[]) => void | Promise<void>} [options.onApplyAccepted]
   * Called with the accepted pieces, to apply them.
   * @param {object | null} [options.store] The session store that is told the decision.
   * @see {@link SfRunner}
   */
  constructor({
    kind = "Text",
    hunks = [],
    runId = null,
    toolCallId = null,
    toolName = null,
    expectedBaseStateHash = null,
    currentStateHash = null,
    isDirtyEditorLocked = false,
    baseState = null,
    currentUserState = null,
    proposedAgentState = null,
    onApplyAccepted = null,
    store = null,
  }: ChangeReviewOptions = {}) {
    this.kind = kind;
    this.#hunks = hunks.map((h) => (h instanceof ChangeReviewHunk ? h : new ChangeReviewHunk(h)));
    this.runId = runId;
    this.toolCallId = toolCallId;
    this.toolName = toolName;
    this.expectedBaseStateHash = expectedBaseStateHash;
    this.#currentStateHash = currentStateHash ?? expectedBaseStateHash;
    this.#isDirtyEditorLocked = Boolean(isDirtyEditorLocked);
    this.#onApplyAccepted = onApplyAccepted;
    this.#store = store;

    const hashMismatch =
      Boolean(this.expectedBaseStateHash) &&
      Boolean(this.#currentStateHash) &&
      this.expectedBaseStateHash !== this.#currentStateHash;

    this.#conflictState =
      hashMismatch || this.#isDirtyEditorLocked
        ? new ChangeReviewConflictState({
            expectedBaseStateHash: this.expectedBaseStateHash ?? "sha256:base",
            currentStateHash: this.#currentStateHash ?? "sha256:current",
            isDirtyEditorLocked: this.#isDirtyEditorLocked,
            baseState,
            currentUserState,
            proposedAgentState,
          })
        : null;
  }

  /**
   * A copy of the pieces of the change.
   *
   * @type {ChangeReviewHunk[]}
   * @see {@link SfRunner}
   */
  get hunks(): ChangeReviewHunk[] {
    return [...this.#hunks];
  }

  /**
   * The number of pieces.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  get totalCount() {
    return this.#hunks.length;
  }

  /**
   * The number of pieces that are accepted.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  get acceptedCount() {
    return this.#hunks.filter((h) => h.isAccepted).length;
  }

  /**
   * The text for the apply button, such as `Apply Selected (2/3)`.
   *
   * @type {string}
   * @see {@link SfRunner}
   */
  get applySummaryLabel() {
    return `Apply Selected (${this.acceptedCount}/${this.totalCount})`;
  }

  /**
   * Whether the review is waiting for the person to resolve a conflict before it can be applied.
   *
   * @type {boolean}
   * @see {@link SfRunner}
   */
  get isStaleConflict() {
    return this.#conflictState !== null && this.#conflictState.resolutionChoice === null;
  }

  /**
   * Whether an accepted piece still holds a redaction marker (such as `[REDACTED:EMAIL]`) from
   * masked tool output.
   * Applying it would write the marker into the document, so the review blocks the apply.
   *
   * @type {boolean}
   * @see {@link SfRunner}
   */
  get hasRedactedAcceptedChange() {
    return this.#hunks.some((h) => h.isAccepted && REDACTION_MARKER.test(String(h.newText ?? "")));
  }

  /**
   * Builds a review for changes to table cells.
   *
   * @param {Array<ChangeReviewCellChange | object>} [changes] The changed cells.
   * @param {object} [options] The other options of the constructor. `onApplyTabular` receives the
   * accepted cell changes.
   * @returns {ChangeReviewViewModel} A review of kind `Tabular`, with one hunk for each cell.
   * @see {@link SfRunner}
   */
  static fromTabularChanges(
    changes: Array<ChangeReviewCellChange | ChangeReviewCellChangeOptions> = [],
    options: ChangeReviewTabularOptions = {},
  ) {
    const tabularList = changes.map((c) => (c instanceof ChangeReviewCellChange ? c : new ChangeReviewCellChange(c)));
    const hunks = tabularList.map(
      (c) =>
        new ChangeReviewHunk({
          id: c.rowKey,
          summary: `${c.rowKey}.${c.columnName}: ${c.oldFormula ?? c.oldValue} -> ${c.newFormula ?? c.newValue}`,
          isAccepted: true,
          tabularChange: c,
        }),
    );
    return new ChangeReviewViewModel({
      ...options,
      kind: "Tabular",
      hunks,
      onApplyAccepted: options.onApplyTabular
        ? async (acceptedHunks: ChangeReviewHunk[]) => {
            await options.onApplyTabular?.(
              acceptedHunks.map((h) => h.tabularChange).filter((c): c is ChangeReviewCellChange => c !== null),
            );
          }
        : options.onApplyAccepted,
    });
  }

  /**
   * Builds a review from a unified patch, the format of `git diff`.
   *
   * @param {string} unifiedPatch The patch text. File headers are skipped, and each `@@` section
   * becomes one hunk.
   * @param {object} [options] The other options of the constructor.
   * @returns {ChangeReviewViewModel} A review of kind `Text`.
   * @see {@link SfRunner}
   */
  static fromUnifiedPatch(unifiedPatch: string | null | undefined, options: Omit<ChangeReviewOptions, "kind" | "hunks"> = {}) {
    const lines = String(unifiedPatch ?? "").replace(/\r\n/g, "\n").split("\n");
    const hunks: ChangeReviewHunk[] = [];
    let currentOld: string[] = [];
    let currentNew: string[] = [];
    let currentHeader: string | null = null;
    let hunkIdx = 0;

    const flushHunk = () => {
      if (currentHeader === null && currentOld.length === 0 && currentNew.length === 0) return;
      hunkIdx += 1;
      hunks.push(
        new ChangeReviewHunk({
          id: `hunk-${hunkIdx}`,
          summary: currentHeader ?? `@@ hunk ${hunkIdx} @@`,
          isAccepted: true,
          oldText: currentOld.join("\n"),
          newText: currentNew.join("\n"),
        }),
      );
      currentOld = [];
      currentNew = [];
      currentHeader = null;
    };

    for (const line of lines) {
      if (line.startsWith("@@ ")) {
        flushHunk();
        currentHeader = line;
      } else if (
        currentHeader === null &&
        (line.startsWith("--- ") || line.startsWith("+++ ") || line.startsWith("diff ") || line.startsWith("index "))
      ) {
        continue;
      } else if (line.startsWith("\\ No newline")) {
        continue;
      } else if (line.startsWith("+")) {
        currentNew.push(line.slice(1));
      } else if (line.startsWith("-")) {
        currentOld.push(line.slice(1));
      } else if (currentHeader !== null) {
        const ctx = line.startsWith(" ") ? line.slice(1) : line;
        currentOld.push(ctx);
        currentNew.push(ctx);
      }
    }
    flushHunk();

    return new ChangeReviewViewModel({
      ...options,
      kind: "Text",
      hunks,
    });
  }

  /**
   * Counts the added and removed lines in a unified patch.
   *
   * @param {string} unifiedPatch The patch text.
   * @returns {{added: number, removed: number}} The number of lines that start with `+` and with
   * `-`, not counting the file headers.
   * @see {@link SfRunner}
   */
  static computeDiffStats(unifiedPatch: string | null | undefined) {
    let added = 0;
    let removed = 0;
    let inHunk = false;
    for (const line of String(unifiedPatch ?? "").replace(/\r\n/g, "\n").split("\n")) {
      if (line.startsWith("@@ ")) {
        inHunk = true;
      } else if (!inHunk && (line.startsWith("--- ") || line.startsWith("+++ "))) {
        continue;
      } else if (line.startsWith("+")) {
        added += 1;
      } else if (line.startsWith("-")) {
        removed += 1;
      }
    }
    return { added, removed };
  }

  /**
   * Accepts or rejects one piece.
   *
   * @param {string} hunkId The piece.
   * @param {boolean} accepted `true` to accept it.
   * @see {@link SfRunner}
   */
  setHunkAccepted(hunkId: string, accepted: boolean) {
    this.#hunks = this.#hunks.map((h) =>
      h.id === hunkId ? new ChangeReviewHunk({ ...h, isAccepted: Boolean(accepted) }) : h,
    );
  }

  /**
   * Accepts every piece.
   *
   * @see {@link SfRunner}
   */
  acceptAll() {
    this.#hunks = this.#hunks.map((h) => new ChangeReviewHunk({ ...h, isAccepted: true }));
  }

  /**
   * Rejects every piece.
   *
   * @see {@link SfRunner}
   */
  rejectAll() {
    this.#hunks = this.#hunks.map((h) => new ChangeReviewHunk({ ...h, isAccepted: false }));
  }

  /**
   * Updates the target's current state and recomputes the 3-way conflict.
   *
   * `currentText` is hashed with SHA-256 the same way the base was stamped. A changed hash, or an
   * editor that is
   * being typed in, makes the review a conflict. A new conflict has no resolution yet, so the
   * person must choose again.
   *
   * @param {object} [options]
   * @param {string} [options.currentText] The target's text now. Left out, the current hash is
   * kept.
   * @param {boolean} [options.isDirtyEditorLocked=false] Whether the person is editing the target
   * right now.
   * @returns {Promise<void>}
   * @see {@link SfRunner}
   */
  async updateCurrentState({ currentText = undefined, isDirtyEditorLocked = false }: { currentText?: string | null; isDirtyEditorLocked?: boolean } = {}) {
    if (currentText !== undefined && currentText !== null) this.#currentStateHash = await stateHash(currentText);
    this.#isDirtyEditorLocked = Boolean(isDirtyEditorLocked);
    const hashMismatch =
      Boolean(this.expectedBaseStateHash) &&
      Boolean(this.#currentStateHash) &&
      this.expectedBaseStateHash !== this.#currentStateHash;
    if (!hashMismatch && !this.#isDirtyEditorLocked) {
      this.#conflictState = null;
      return;
    }
    const previous = this.#conflictState;
    this.#conflictState = new ChangeReviewConflictState({
      expectedBaseStateHash: this.expectedBaseStateHash ?? "sha256:base",
      currentStateHash: this.#currentStateHash ?? "sha256:current",
      isDirtyEditorLocked: this.#isDirtyEditorLocked,
      baseState: previous?.baseState ?? null,
      currentUserState: previous?.currentUserState ?? null,
      proposedAgentState: previous?.proposedAgentState ?? null,
      resolutionChoice: null,
    });
  }

  /**
   * Records the person's choice in a conflict, and lets the review be applied.
   *
   * `KeepUser` rejects every piece, so the person's version stays. `AcceptAgent` accepts every
   * piece. Nothing happens when there is no conflict.
   *
   * @param {"KeepUser" | "AcceptAgent" | string} resolutionChoice The version the person picked.
   * @see {@link SfRunner}
   */
  resolveThreeWayConflict(resolutionChoice: "KeepUser" | "AcceptAgent" | string) {
    if (!this.#conflictState) return;
    if (resolutionChoice === "KeepUser") {
      this.rejectAll();
    } else if (resolutionChoice === "AcceptAgent") {
      this.acceptAll();
    }
    this.#isDirtyEditorLocked = false;
    this.#conflictState = new ChangeReviewConflictState({
      ...this.#conflictState,
      isDirtyEditorLocked: false,
      resolutionChoice,
    });
  }

  /**
   * Lists which pieces are accepted, in the form the approval needs.
   *
   * @returns {Array<{hunkId: string, accepted: boolean}>} The decision for each piece.
   * @see {@link SfRunner}
   */
  buildApprovalHunks(): Array<{ hunkId: string; accepted: boolean }> {
    return this.#hunks.map((h) => ({ hunkId: h.id, accepted: h.isAccepted }));
  }

  /**
   * Builds the tool input for the pieces that are accepted, so the tool only does what the person
   * agreed to.
   *
   * @returns {{changes: object[]} | {replacementText: string}} The cell changes for a table review,
   * or the replacement text for the other kinds.
   * @see {@link SfRunner}
   */
  buildFilteredEditedInput(): ChangeReviewEditedInput {
    const accepted = this.#hunks.filter((h) => h.isAccepted);
    if (this.kind === "Tabular") {
      return {
        changes: accepted
          .map((h) => h.tabularChange)
          .filter((t): t is ChangeReviewCellChange => t !== null)
          .map((t) => ({
            rowKey: t.rowKey,
            columnName: t.columnName,
            oldValue: t.oldValue,
            newValue: t.newValue,
            ...(t.oldFormula ? { oldFormula: t.oldFormula } : {}),
            ...(t.newFormula ? { newFormula: t.newFormula } : {}),
          })),
      };
    }
    return {
      replacementText: accepted.map((h) => h.newText ?? h.summary).join("\n"),
    };
  }

  /**
   * Applies the accepted pieces, and tells the run what the person decided.
   *
   * It calls `onApplyAccepted` with the accepted pieces. When the review belongs to a run and a
   * store, it then
   * sends the decision to the run with the edited tool input. The run is approved when at least one
   * piece is accepted.
   *
   * @returns {Promise<boolean>} `false` when a conflict is not resolved yet and nothing was
   * applied, otherwise `true`.
   * @see {@link SfRunner}
   */
  async applySelected() {
    if (this.isStaleConflict || this.hasRedactedAcceptedChange) return false;
    const accepted = this.#hunks.filter((h) => h.isAccepted);
    await this.#onApplyAccepted?.(accepted);
    if (this.#store && this.runId && this.toolCallId) {
      await this.#store.decideApproval({
        runId: this.runId,
        callId: this.toolCallId,
        isApproved: accepted.length > 0,
        editedArguments: this.buildFilteredEditedInput(),
        hunks: this.buildApprovalHunks(),
      });
    }
    return true;
  }
}
