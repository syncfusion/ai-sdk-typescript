import { RunStatusSpanScorer } from "./run-status-span-scorer.js";
import { PiiLeakAbsenceScorer } from "./pii-leak-absence-scorer.js";
import type { RunRecord } from "@syncfusion/ai-contract";
import type { ScorerContext, EvalScorer } from "./eval-types.js";
import type { ReplayReport } from "../replay/replay-types.js";

/**
 * Scores a share of the finished runs in production, and marks each run with the result.
 *
 * The runs to score are chosen from the run id, so the same run is always in or out of the sample.
 * A scored run gets the attributes
 * `sf.ai.eval.online_passed` and `sf.ai.eval.online_score`.
 *
 * @example
 * ```js
 * const scorer = new OnlineQualityScorer({ sampleRate: 0.1 });
 * const report = await scorer.enqueueCompletedRun(finishedRun);
 * ```
 * @see {@link EvalScorer}
 * @see {@link ReplayReport}
 */
export class OnlineQualityScorer {
  #sampleRate: number;
  #scorers: readonly EvalScorer[];
  #evaluatedReports: ReplayReport[] = [];

  /**
   * @param {object} [options]
   * @param {number} [options.sampleRate=1] The share of the runs to score, from 0 to 1.
   * @param {Array<{score: Function}> | null} [options.scorers] The scorers. The default is the
   * status and span scorer and the private data scorer.
   * @see {@link OnlineQualityScorer}
   * @see {@link EvalScorer}
   */
  constructor({ sampleRate = 1.0, scorers = null }: { sampleRate?: number; scorers?: readonly EvalScorer[] | null } = {}) {
    this.#sampleRate = Math.max(0, Math.min(1, Number(sampleRate)));
    this.#scorers = scorers ?? [new RunStatusSpanScorer(), new PiiLeakAbsenceScorer()];
  }

  /**
   * A copy of the reports of the runs that were scored.
   *
   * @type {object[]}
   * @see {@link OnlineQualityScorer}
   * @see {@link ReplayReport}
   */
  get evaluatedReports(): ReplayReport[] {
    return [...this.#evaluatedReports];
  }

  /**
   * Tells whether a run is in the sample.
   *
   * @param {string} runId The run.
   * @returns {boolean} `true` when the run is chosen. The same id always gives the same answer.
   * @see {@link OnlineQualityScorer}
   */
  shouldSample(runId: string | null | undefined): boolean {
    if (this.#sampleRate <= 0) return false;
    if (this.#sampleRate >= 1) return true;
    let h = 2166136261;
    const str = String(runId ?? "");
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const bucket = ((h >>> 0) % 10000) / 10000;
    return bucket < this.#sampleRate;
  }

  /**
   * Scores a finished run, if it is in the sample.
   *
   * @param {object} run The finished run.
   * @param {object} [context] More information for the scorers.
   * @returns {Promise<{sourceRunId: string, run: object, passed: boolean, scores: object[]} |
   * null>} The report, or `null` when the run is not in the sample.
   * @see {@link OnlineQualityScorer}
   * @see {@link ScorerContext}
   * @see {@link ReplayReport}
   */
  async enqueueCompletedRun(run: RunRecord | null | undefined, context: ScorerContext = {}): Promise<ReplayReport | null> {
    if (!run || !this.shouldSample(run.id)) return null;
    const scores = this.#scorers.map((s) => s.score(run, context));
    const passed = scores.every((s) => s.passed);
    const avgScore = scores.length === 0 ? 1.0 : scores.reduce((a, b) => a + b.score, 0) / scores.length;
    const annotated: RunRecord = {
      ...run,
      attributes: {
        ...(run.attributes ?? {}),
        "sf.ai.eval.online_passed": passed ? "true" : "false",
        "sf.ai.eval.online_score": String(Number(avgScore.toFixed(4))),
      },
    };
    const report: ReplayReport = {
      sourceRunId: run.id,
      run: annotated,
      passed,
      scores,
    };
    this.#evaluatedReports.push(report);
    return report;
  }
}
