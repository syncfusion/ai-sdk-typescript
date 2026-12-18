import { canonicalizeJsonOrText } from "../trace/sf-trace-server.js";
import type { RunRecord } from "@syncfusion/ai-contract";
import type { RunScore, ScorerContext } from "./eval-types.js";

/**
 * A scorer that checks that a run called the same tools with the same results as the expected run.
 *
 * Every scorer has a `scorerId` and a `score(produced, context)` method that returns
 * `{scorerId, passed, score, reason}`.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { ToolCallEquivalenceScorer } from "@syncfusion/ai-diagnostics";
 *
 * const model = { complete: async () => ({ text: "Rome." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const result = new ToolCallEquivalenceScorer().score(record, { expectedRun: record });
 * console.log(result.passed, result.score); // true 1
 * ```
 *
 * @see {@link EVAL_PACKS}
 */
export class ToolCallEquivalenceScorer {
  /**
   * The id this scorer reports its score under.
   *
   * @see {@link ToolCallEquivalenceScorer}
   */
  scorerId: string;
  /**
   * Creates the scorer.
   *
   * @see {@link ToolCallEquivalenceScorer}
   */
  constructor() {
    this.scorerId = "ToolCallEquivalenceScorer";
  }

  /**
   * Scores a run.
   *
   * @param {object} produced The run to check.
   * @param {{expectedRun?: object}} [context] The expected run. Without one, the scorer passes.
   * @returns {{scorerId: string, passed: boolean, score: number, reason: string | null}} The tool
   * names and results, in order, must be the same.
   * @see {@link ToolCallEquivalenceScorer}
   * @see {@link ScorerContext}
   * @see {@link RunScore}
   */
  score(produced: RunRecord, context: ScorerContext = {}): RunScore {
    const expected = context.expectedRun;
    if (!expected) {
      return { scorerId: this.scorerId, passed: true, score: 1.0, reason: null };
    }
    const prodTools = (produced.messages ?? [])
      .filter((m) => m.role === "tool")
      .map((m) => `${m.toolName}:${canonicalizeJsonOrText(m.text)}`);
    const expTools = (expected.messages ?? [])
      .filter((m) => m.role === "tool")
      .map((m) => `${m.toolName}:${canonicalizeJsonOrText(m.text)}`);
    const passed = JSON.stringify(prodTools) === JSON.stringify(expTools);
    return {
      scorerId: this.scorerId,
      passed,
      score: passed ? 1.0 : 0.0,
      reason: passed ? null : `Expected tool calls ${JSON.stringify(expTools)} but got ${JSON.stringify(prodTools)}.`,
    };
  }
}
