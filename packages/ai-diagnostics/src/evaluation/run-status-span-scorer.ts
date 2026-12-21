import type { RunRecord } from "@syncfusion/ai-contract";
import type { RunScore, ScorerContext } from "./eval-types.js";

/**
 * A scorer that checks the status and the kinds of the spans of a run.
 *
 * Without an expected run, the run must be completed, have spans, and have no span in error. With
 * one, the status and the order of the span kinds
 * must be the same.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { RunStatusSpanScorer } from "@syncfusion/ai-diagnostics";
 *
 * const model = { complete: async () => ({ text: "Rome." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const result = new RunStatusSpanScorer().score(record);
 * console.log(result.passed, result.score); // true 1
 * ```
 *
 * @see {@link ScorerContext}
 * @see {@link RunScore}
 * @see {@link EVAL_PACKS}
 */
export class RunStatusSpanScorer {
  /**
   * The id this scorer reports its score under.
   *
   * @see {@link RunStatusSpanScorer}
   */
  scorerId: string;
  /**
   * Creates the scorer.
   *
   * @see {@link RunStatusSpanScorer}
   */
  constructor() {
    this.scorerId = "RunStatusSpanScorer";
  }

  /**
   * Scores a run.
   *
   * @param {object} produced The run to check.
   * @param {{expectedRun?: object}} [context] The expected run.
   * @returns {{scorerId: string, passed: boolean, score: number, reason: string | null}} The
   * result.
   * @see {@link RunStatusSpanScorer}
   * @see {@link ScorerContext}
   * @see {@link RunScore}
   */
  score(produced: RunRecord, context: ScorerContext = {}): RunScore {
    const expected = context.expectedRun;
    if (!expected) {
      const ok =
        produced.status === "completed" &&
        Array.isArray(produced.spans) &&
        produced.spans.length > 0 &&
        produced.spans.every((s) => s.state !== "error");
      return {
        scorerId: this.scorerId,
        passed: ok,
        score: ok ? 1.0 : 0.0,
        reason: ok ? null : "Run did not complete cleanly with valid spans.",
      };
    }
    const statusMatch = produced.status === expected.status;
    const prodKinds = (produced.spans ?? []).map((s) => s.kind);
    const expKinds = (expected.spans ?? []).map((s) => s.kind);
    const spansMatch = JSON.stringify(prodKinds) === JSON.stringify(expKinds);
    const passed = statusMatch && spansMatch;
    return {
      scorerId: this.scorerId,
      passed,
      score: passed ? 1.0 : 0.0,
      reason: passed
        ? null
        : `Status/span mismatch: status=${produced.status} (expected ${expected.status}), spans=${JSON.stringify(prodKinds)} (expected ${JSON.stringify(expKinds)}).`,
    };
  }
}
