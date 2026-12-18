import type { RunExecutor, RunRecord } from "@syncfusion/ai-contract";
import type { RunScore } from "../evaluation/eval-types.js";

/**
 * Runs a prompt again, so that its record can be compared with an earlier one.
 *
 * @see {@link replay}
 * @see {@link replayWithScorers}
 */
export type EvalRunner = RunExecutor<RunRecord>;

/**
 * What a replay with scorers found.
 *
 * @see {@link RunScore}
 * @see {@link replayWithScorers}
 * @see {@link OnlineQualityScorer}
 */
export interface ReplayReport {
  /**
   * The id of the recorded run that was replayed.
   */
  sourceRunId: string;
  /**
   * The run the replay produced.
   */
  run: RunRecord;
  /**
   * `true` when every score passed.
   */
  passed: boolean;
  /**
   * The score of each scorer.
   */
  scores: RunScore[];
}

/**
 * How the controller treats a cassette.
 *
 * @see {@link ReplayController}
 */
export type ReplayMode = "record" | "replay" | "record-or-replay";
