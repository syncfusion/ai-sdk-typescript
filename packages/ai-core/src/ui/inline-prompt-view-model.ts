/** Builds the view model of an inline prompt. */
import { asInlinePromptRun } from "./inline-prompt-types.js";
import type { InlinePromptRun, InlinePromptStore, InlinePromptSubmission } from "./inline-prompt-types.js";
import { ChangeReviewViewModel } from "./change-review-view-model.js";
import type { ChangeReviewKind } from "./change-review-types.js";
import { stateHash } from "./state-hash.js";
import { ChangeReviewHunk } from "./change-review-hunk.js";

/**
 * The tool whose output is the proposed replacement text for an inline prompt.
 */
const PROPOSAL_TOOL_NAME = "propose_replacement";

/**
 * The replacement text from the proposal tool's output in a run, or "" when the run made no
 * proposal.
 */
function proposalFromRun(run: InlinePromptRun | null | undefined): string {
  const msg = [...(run?.messages ?? [])].reverse().find((m) => m?.role === "tool" && m?.toolName === PROPOSAL_TOOL_NAME);
  const text = typeof msg?.text === "string" ? msg.text : "";
  return unwrapUntrustedData(text);
}

/**
 * Tool output is wrapped as `<untrusted_data_<nonce> source="...">…</untrusted_data_<nonce>>` by
 * the governance layer.
 * The proposal is the text inside the wrapper, with the escaped closing tag restored. Plain text
 * passes through.
 */
function unwrapUntrustedData(text: string): string {
  const m = /^<untrusted_data_[A-Za-z0-9]+ source="[^"]*">([\s\S]*)<\/untrusted_data_[A-Za-z0-9]+>$/.exec(text);
  return m ? m[1].replace(/&lt;\/untrusted_data/gi, "</untrusted_data") : text;
}

/**
 * The small prompt box that opens next to a selection in a control, for example next to the
 * selected text in an editor.
 *
 * The person selects something, opens the prompt with
 * `InlinePromptViewModel#openForSelection`, and types an
 * instruction such as "make this shorter". `InlinePromptViewModel#submitInlinePrompt` sends
 * it with the selection as context
 * and returns a `ChangeReviewViewModel` that shows the replacement to accept or reject.
 *
 * @example
 * ```js
 * const prompt = new InlinePromptViewModel({ store });
 * prompt.openForSelection("editor-1", rect, "The quick brown fox");
 * const review = await prompt.submitInlinePrompt("Make this shorter");
 * await review.applySelected();
 * ```
 *
 * @see {@link SfRunner}
 */
export class InlinePromptViewModel {
  /**
   * The review of the result, or null before a prompt is submitted.
   *
   * @see {@link SfRunner}
   */
  get changeReview(): ChangeReviewViewModel | null {
    return this.#changeReview;
  }

  #changeReview: ChangeReviewViewModel | null;
  /**
   * The control the prompt is open for, or null.
   *
   * @see {@link SfRunner}
   */
  get controlId(): string | null {
    return this.#controlId;
  }

  #controlId: string | null;
  /**
   * The selected content, or null.
   *
   * @see {@link SfRunner}
   */
  get currentSelection() {
    return this.#currentSelection;
  }

  #currentSelection: unknown;
  /**
   * Whether the prompt is open.
   *
   * @see {@link SfRunner}
   */
  get isOpen(): boolean {
    return this.#isOpen;
  }

  #isOpen: boolean;
  /**
   * Gets or sets the text the user typed. The host can set it at any time.
   *
   * @see {@link SfRunner}
   */
  text: string;
  /**
   * The selection bounding rect.
   *
   * @see {@link SfRunner}
   */
  get selectionBoundingRect(): object | null {
    return this.#selectionBoundingRect;
  }

  #selectionBoundingRect: object | null;
  #store: InlinePromptStore | null;

  /**
   * @param {object} [options]
   * @param {object | null} [options.store] The session store that receives the prompt.
   * @see {@link SfRunner}
   */
  constructor({ store = null }: { store?: InlinePromptStore | null } = {}) {
    this.#store = store;
    this.#isOpen = false;
    this.#controlId = null;
    this.#selectionBoundingRect = null;
    this.#currentSelection = null;
    this.text = "";
    this.#changeReview = null;
  }

  /**
   * Opens the prompt for a selection.
   *
   * @param {string} controlId The control the selection is in.
   * @param {{x: number, y: number, width: number, height: number} | object} selectionBoundingRect
   * Where the selection is on screen, so the prompt can be placed next to it.
   * @param {unknown} currentSelection The selected content.
   * @throws {TypeError} When `controlId` is empty.
   * @see {@link SfRunner}
   */
  openForSelection(controlId: string, selectionBoundingRect: object, currentSelection: unknown) {
    if (!controlId) throw new TypeError("InlinePromptViewModel requires a non-empty controlId.");
    this.#controlId = controlId;
    this.#selectionBoundingRect = selectionBoundingRect;
    this.#currentSelection = currentSelection;
    this.text = "";
    this.#changeReview = null;
    this.#isOpen = true;
  }

  /**
   * Hides the prompt.
   *
   * @see {@link SfRunner}
   */
  dismiss() {
    this.#isOpen = false;
    this.#controlId = null;
    this.#selectionBoundingRect = null;
    this.#currentSelection = null;
    this.#changeReview = null;
    this.text = "";
  }

  /**
   * Hides the prompt. It is the same as `InlinePromptViewModel#dismiss`.
   *
   * @see {@link SfRunner}
   */
  close() {
    this.dismiss();
  }

  /**
   * Sends the instruction to the assistant, with the selection as context, and prepares the review
   * of the result.
   *
   * @param {string} promptText The instruction.
   * @param {object} [options]
   * @param {string} [options.proposedReplacementText] The replacement to show. The assistant's last
   * answer is used when it is left out.
   * @param {"Text" | "Tabular" | "JsonOrCode"} [options.reviewKind="Text"] The kind of review.
   * @returns {Promise<ChangeReviewViewModel>} The review of the proposed replacement. It is also
   * kept as `changeReview`.
   * @throws {Error} When the prompt was not opened for a selection.
   * @see {@link SfRunner}
   */
  async submitInlinePrompt(
    promptText: string,
    { proposedReplacementText = undefined, reviewKind = "Text" }: { proposedReplacementText?: string; reviewKind?: ChangeReviewKind } = {},
  ): Promise<ChangeReviewViewModel> {
    if (!this.#isOpen || !this.#controlId) {
      throw new Error("InlinePromptViewModel must be opened for a selection before submitting.");
    }
    this.text = promptText;
    const submission: Omit<InlinePromptSubmission, "isEphemeral"> = {
      text: promptText,
      mentions: [
        {
          id: `${this.#controlId}.CurrentSelection`,
          label: `${this.#controlId}.CurrentSelection`,
          sourceKind: "Control",
          isExplicitlyMentioned: true,
          payload: this.#currentSelection,
        },
      ],
      attachments: [],
    };
    // Ephemeral: the draft is not recorded in the conversation. The run's proposal tool output is
    // the replacement.
    const run = asInlinePromptRun(await this.#store?.submitPrompt({ ...submission, isEphemeral: true }));
    const oldText =
      typeof this.#currentSelection === "string"
        ? this.#currentSelection
        : JSON.stringify(this.#currentSelection ?? "");
    const newText = proposedReplacementText ?? proposalFromRun(run);
    // Only text selections are stamped: a non-text selection has no single byte form shared by both
    // SDKs.
    const expectedBaseStateHash =
      typeof this.#currentSelection === "string" ? await stateHash(this.#currentSelection) : null;
    this.#changeReview = new ChangeReviewViewModel({
      kind: reviewKind,
      expectedBaseStateHash,
      // No proposal means no hunks: the review is empty and nothing can be accepted.
      hunks: newText
        ? [
            new ChangeReviewHunk({
              id: "inline-1",
              summary: `${oldText} -> ${newText}`,
              isAccepted: true,
              oldText,
              newText,
            }),
          ]
        : [],
      runId: run?.id ?? null,
      store: this.#store,
    });
    return this.#changeReview;
  }
}
