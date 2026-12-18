import type { CriterionResult, VerdictRollup, RubricCriterionInput } from "./eval-types.js";

/**
 * Helpers to combine many yes-or-no checks into one verdict.
 *
 * @example
 * ```ts
 * import { EvalCriteriaJudge } from "@syncfusion/ai-diagnostics";
 *
 * const verdict = EvalCriteriaJudge.rollupVerdict([
 *   { passed: true }, { passed: true }, { passed: true }, { passed: true }, { passed: false },
 * ]);
 * console.log(verdict.verdict, verdict.passRate); // needs_review 0.8
 * ```
 *
 * @see {@link RubricCriterionInput}
 * @see {@link CriterionResult}
 */
export class EvalCriteriaJudge {
  /**
   * Turns grouped criteria into one flat list.
   *
   * @param {Record<string, Array<{criterionId: string, isCritical?: boolean} | [string, boolean]>>}
   * [categories] The criteria, by category.
   * @returns {Array<{category: string, criterionId: string, isCritical: boolean}>} The list.
   * @see {@link EvalCriteriaJudge}
   * @see {@link RubricCriterionInput}
   */
  static flattenCriteria(categories: Record<string, RubricCriterionInput[]> = {}): Array<{ category: string; criterionId: string | undefined; isCritical: boolean }> {
    const list: Array<{ category: string; criterionId: string | undefined; isCritical: boolean }> = [];
    for (const [category, items] of Object.entries(categories ?? {})) {
      for (const item of items ?? []) {
        list.push({
          category,
          criterionId: Array.isArray(item) ? item[0] : item.criterionId,
          isCritical: Boolean(Array.isArray(item) ? item[1] : item.isCritical),
        });
      }
    }
    return list;
  }

  /**
   * Combines the results of the checks into one verdict.
   *
   * The verdict is `fail` when a critical check failed or fewer than half passed, `pass` when none
   * failed and at least 80% passed, and `needs_review` in between.
   * No results is a pass.
   *
   * @param {Array<{passed: boolean, isCritical?: boolean}>} [results] The results.
   * @param {number} [overallConfidence=1] The confidence in the checks, copied to the result.
   * @returns {{verdict: "pass" | "fail" | "needs_review", passRate: number, passedCount: number,
   * failedCount: number, overallConfidence: number}} The verdict.
   * @see {@link EvalCriteriaJudge}
   * @see {@link CriterionResult}
   * @see {@link VerdictRollup}
   */
  static rollupVerdict(results: CriterionResult[] = [], overallConfidence = 1.0): VerdictRollup {
    if (!Array.isArray(results) || results.length === 0) {
      return { verdict: "pass", passRate: 1.0, passedCount: 0, failedCount: 0, overallConfidence };
    }
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.length - passedCount;
    const passRate = Number((passedCount / results.length).toFixed(4));
    const anyCriticalFailed = results.some((r) => !r.passed && r.isCritical);

    let verdict: VerdictRollup["verdict"];
    if (anyCriticalFailed || passRate < 0.5) verdict = "fail";
    else if (failedCount === 0 && passRate >= 0.8) verdict = "pass";
    else verdict = "needs_review";

    return { verdict, passRate, passedCount, failedCount, overallConfidence };
  }
}
