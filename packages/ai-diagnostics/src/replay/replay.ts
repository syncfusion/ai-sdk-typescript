import { trackAiSdk } from "@syncfusion/ai-contract";
import type { RunRecord } from "@syncfusion/ai-contract";
import type { ScorerContext, EvalScorer } from "../evaluation/eval-types.js";
import type { EvalRunner, ReplayReport } from "./replay-types.js";

/**
 * Runs a recorded run again and checks the new result with a scoring function.
 *
 * The prompt of the original run is sent to the runner, and the produced run is scored. Use it to
 * see that a change did not break an agent.
 *
 * @param {object} run The recorded run. Its first message is the prompt.
 * @param {{run: (input: string, context?: object) => Promise<object>}} runner The runner to test.
 * @param {(produced: object) => boolean} score Returns `true` when the new run is good.
 * @returns {Promise<{sourceRunId: string, run: object, passed: boolean}>} The new run, marked with
 * the id of the original.
 * @throws {Error} When the scoring function rejects the new run.
 *
 * @example
 * ```js
 * import { replay } from "@syncfusion/ai-diagnostics";
 *
 * await replay(recordedRun, runner, (produced) => produced.status === "completed");
 * ```
 *
 * @see {@link replayWithScorers}
 */
export async function replay(run: RunRecord, runner: EvalRunner, score: (produced: RunRecord) => boolean): Promise<{ sourceRunId: string; run: RunRecord; passed: boolean }> {
  trackAiSdk("EvalReplay");
  const produced = await runner.run(run.messages?.[0]?.text ?? "", { sourceRunId: run.id });
  const result = { sourceRunId: run.id, run: { ...produced, sourceRunId: run.id }, passed: score(produced) };
  if (!result.passed) throw new Error("eval scorer rejected the replay");
  return result;
}

/**
 * Runs a recorded run again and checks the new result with scorers.
 *
 * Every scorer gives a result, and the replay passes only when all of them pass. The recorded run
 * is the expected one, unless
 * you give another in `context.expectedRun`.
 *
 * @param {object} run The recorded run. Its first message is the prompt.
 * @param {{run: Function}} runner The runner to test.
 * @param {Array<{score: (produced: object, context: object) => {passed: boolean}}>} [scorers] The
 * scorers, such as those in {@link EVAL_PACKS}.
 * @param {object} [context] More information for the scorers, such as `expectedRun`,
 * `validDocumentIds` or `excludedSecretsOrPiiLiterals`.
 * @returns {Promise<{sourceRunId: string, run: object, passed: boolean, scores: object[]}>} The new
 * run, and the result of each scorer.
 *
 * @example
 * ```js
 * import { replayWithScorers, EVAL_PACKS } from "@syncfusion/ai-diagnostics";
 *
 * const report = await replayWithScorers(recordedRun, runner, EVAL_PACKS.security);
 * if (!report.passed) console.log(report.scores.filter((s) => !s.passed));
 * ```
 * @see {@link EvalRunner}
 * @see {@link EvalScorer}
 */
export async function replayWithScorers(run: RunRecord, runner: EvalRunner, scorers: readonly EvalScorer[] = [], context: ScorerContext = {}): Promise<ReplayReport> {
  trackAiSdk("EvalReplay");
  const produced = await runner.run(run.messages?.[0]?.text ?? "", { sourceRunId: run.id });
  const replayed = { ...produced, sourceRunId: run.id };
  const ctx = { ...context, expectedRun: context.expectedRun ?? run };
  const scores = scorers.map((scorer) => scorer.score(replayed, ctx));
  const passed = scores.every((s) => s.passed);
  return {
    sourceRunId: run.id,
    run: replayed,
    passed,
    scores,
  };
}
