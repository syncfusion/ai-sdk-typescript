/** Types of the inline prompt: runs, submissions and the store. */
import type { RunMessage } from "@syncfusion/ai-contract";
import { isJsonObject } from "./a2ui-json-object.js";
import type { ChangeReviewStore } from "./change-review-types.js";

/**
 * A run that answered an inline prompt: its id and its messages.
 *
 * @see {@link SfRunner}
 */
export interface InlinePromptRun {
  /**
   * The id.
   */
  id?: string;
  /**
   * The messages.
   */
  messages?: ReadonlyArray<Pick<RunMessage, "role" | "toolName" | "text">>;
}

/**
 * Reads what a session store returned for a prompt. The store's result type is its own, so only an
 * object is kept.
 *
 * @internal
 */
export function asInlinePromptRun(value: unknown): InlinePromptRun | null {
  return isJsonObject(value) ? (value as InlinePromptRun) : null;
}

/**
 * The prompt an inline prompt sends to the session store.
 *
 * @see {@link SfRunner}
 */
export interface InlinePromptSubmission {
  /**
   * The text.
   */
  text: string;
  /**
   * The mentions.
   */
  mentions: Array<{
    id: string;
    label: string;
    sourceKind: "Control";
    isExplicitlyMentioned: boolean;
    payload: unknown;
  }>;
  /**
   * The attachments.
   */
  attachments: never[];
  /**
   * Whether ephemeral.
   */
  isEphemeral: boolean;
}

/**
 * The session store that receives an inline prompt.
 *
 * @see {@link SfRunner}
 */
export interface InlinePromptStore extends ChangeReviewStore {
  /**
   * Submits the prompt.
   *
   * @param submission The submission.
   * @returns The prompt.
   */
  submitPrompt(submission: InlinePromptSubmission): unknown;
}
