import type { RunRecord } from "./run-record.js";

/**
 * Runs a prompt and returns its run record. Diagnostics replay takes one as a parameter and the
 * caller wraps Core's
 * runner in it, so Diagnostics does not depend on Core.
 *
 * @see {@link RunRecord}
 */
export interface RunExecutor<TRun = RunRecord> {
  /**
   * Runs the prompt.
   *
   * @param prompt The prompt to run.
   * @param context Names the run this one replays.
   * @returns The record of the new run.
   */
  run(prompt: string, context: { sourceRunId: string }): TRun | Promise<TRun>;
}
