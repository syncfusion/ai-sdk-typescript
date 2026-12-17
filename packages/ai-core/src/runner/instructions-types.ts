/** Where the instructions of a run come from. */
import type { RunnerIdentity } from "@syncfusion/ai-contract";

/**
 * What a dynamic `instructions` function is given: the run it will serve.
 *
 * @see {@link InstructionsSource}
 */
export interface InstructionsContext {
  /**
   * The id of the run.
   */
  runId: string;
  /**
   * The conversation the run belongs to, or null. Default: none.
   */
  threadId?: string;
  /**
   * The tenant identity of the runner, or null. Default: none.
   */
  identity?: RunnerIdentity;
  /**
   * Aborts the instructions function's work when the run is aborted. Default: none.
   */
  abortSignal?: AbortSignal;
}

/**
 * The system prompt as text, or a function that computes it once per run.
 *
 * @see {@link InstructionsContext}
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export type InstructionsSource = string | ((context: InstructionsContext) => string | Promise<string>);
