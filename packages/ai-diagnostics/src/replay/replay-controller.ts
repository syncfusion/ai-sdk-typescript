import { trackAiSdk } from "@syncfusion/ai-contract";
import { replay } from "./replay.js";
import type { RunRecord } from "@syncfusion/ai-contract";
import type { ReplayMode } from "./replay-types.js";

/**
 * Decides, for each test, whether to play back a saved run or to run the live agent, and saves new
 * runs.
 *
 * In `record-or-replay` mode a saved run is played back and a missing one is run live and saved. In
 * `replay` mode a missing run is an error,
 * so a test can never call a live model by accident.
 *
 * @example
 * ```js
 * const controller = new ReplayController({ mode: "replay", seededRuns: [savedRun] });
 * const run = await controller.execute(savedRun.id, () => runner.run("Hello"));
 * ```
 * @see {@link ReplayMode}
 */
export class ReplayController {
  /**
   * Whether a run that is not saved may be run live (`record-or-replay`) or only replayed
   * (`replay`).
   *
   * @see {@link ReplayController}
   * @see {@link ReplayMode}
   */
  mode: ReplayMode;
  #cassettes = new Map<string, RunRecord>();

  /**
   * @param {object} [options]
   * @param {"record-or-replay" | "replay" | string} [options.mode="record-or-replay"] Whether a
   * missing run may be run live.
   * @param {object[]} [options.seededRuns] Runs that are saved already.
   * @see {@link ReplayController}
   * @see {@link ReplayMode}
   */
  constructor({ mode = "record-or-replay", seededRuns = [] }: { mode?: ReplayMode; seededRuns?: RunRecord[] } = {}) {
    this.mode = mode;
    trackAiSdk("EvalReplay");
    for (const run of seededRuns) {
      if (run?.id) this.#cassettes.set(run.id, run);
    }
  }

  /**
   * Saves a run, so it can be played back later.
   *
   * @param {object} run The run. It needs an `id`.
   * @see {@link ReplayController}
   */
  seed(run: RunRecord): void {
    if (run?.id) this.#cassettes.set(run.id, run);
  }

  /**
   * Gets a run: the saved one, or a live one.
   *
   * @param {string} keyOrRunId The key of the run.
   * @param {() => Promise<object>} liveRunner Runs the agent live. It is called only when the run
   * is not saved and the mode allows it.
   * @returns {Promise<object>} The run. A saved run has `sourceRunId` set.
   * @throws {Error} In `replay` mode, when the run is not saved.
   * @see {@link ReplayController}
   */
  async execute(keyOrRunId: string, liveRunner: () => RunRecord | Promise<RunRecord>): Promise<RunRecord> {
    if (this.mode === "replay" || this.mode === "record-or-replay") {
      if (this.#cassettes.has(keyOrRunId)) {
        const recorded = this.#cassettes.get(keyOrRunId) as RunRecord;
        return { ...recorded, sourceRunId: recorded.id };
      }
      if (this.mode === "replay") {
        throw new Error(`No recorded cassette found for '${keyOrRunId}' in replay mode.`);
      }
    }
    const live = await liveRunner();
    this.#cassettes.set(keyOrRunId, live);
    return live;
  }
}
