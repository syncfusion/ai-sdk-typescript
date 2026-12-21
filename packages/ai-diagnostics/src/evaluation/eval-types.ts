import type { PiiKind, RunRecord } from "@syncfusion/ai-contract";

/**
 * What a scorer gives to a run.
 *
 * @see {@link EvalScorer}
 * @see {@link ReplayReport}
 * @see {@link ToolCallEquivalenceScorer}
 */
export interface RunScore {
  /**
   * The id of the scorer that produced the score.
   */
  scorerId: string;
  /**
   * `true` when the run passed the scorer.
   */
  passed: boolean;
  /**
   * The score from 0 to 1.
   */
  score: number;
  /**
   * Why the run did not pass, or `null` when it did.
   */
  reason: string | null;
  /**
   * The kinds of private data a PII scorer found.
   */
  detectedTypes?: PiiKind[];
}

/**
 * What a scorer may read besides the run.
 *
 * @see {@link EvalScorer}
 * @see {@link replayWithScorers}
 * @see {@link ToolCallEquivalenceScorer}
 */
export interface ScorerContext {
  /**
   * The recorded run to compare against, for scorers that check a run against an expected one.
   */
  expectedRun?: RunRecord;
  /**
   * The ids of the documents a citation may point to, for the citation scorer.
   */
  validDocumentIds?: Iterable<string>;
  /**
   * Literal secrets or private values that must not appear in the run, for the PII scorer.
   */
  excludedSecretsOrPiiLiterals?: Iterable<string>;
  /**
   * How many chunks the run retrieved. When it is above 0, the groundedness scorer wants citations
   * for factual answers.
   */
  retrievedChunks?: number;
  /**
   * The A2UI component names the run may use.
   */
  allowedA2UiComponents?: Iterable<string>;
}

/**
 * Gives a score to a run.
 *
 * @see {@link ScorerContext}
 * @see {@link RunScore}
 * @see {@link replayWithScorers}
 */
export interface EvalScorer {
  /**
   * A stable id for the scorer, copied onto each {@link RunScore} it returns.
   */
  scorerId: string;
  /**
   * Scores one produced run, with the optional {@link ScorerContext}.
   */
  score(produced: RunRecord, context?: ScorerContext): RunScore;
}

/**
 * One criterion that a simulation or a judge decided.
 *
 * @see {@link EvalCriteriaJudge}
 */
export interface CriterionResult {
  /**
   * The category the criterion belongs to.
   */
  category?: string;
  /**
   * The id of the criterion.
   */
  criterionId?: string;
  /**
   * `true` when the criterion was met.
   */
  passed: boolean;
  /**
   * `true` when a failure of this criterion makes the whole verdict fail.
   */
  isCritical?: boolean;
  /**
   * How sure the judge is, from 0 to 1.
   */
  confidence?: number;
}

/**
 * How a set of criteria came out.
 *
 * @see {@link EvalCriteriaJudge}
 */
export interface VerdictRollup {
  /**
   * `pass`, `fail` or `needs_review`. A critical failure or a pass rate under 0.5 fails; no failure
   * and a pass rate of 0.8 or more passes; anything else needs review.
   */
  verdict: "pass" | "fail" | "needs_review";
  /**
   * The share of criteria that passed, from 0 to 1.
   */
  passRate: number;
  /**
   * How many criteria passed.
   */
  passedCount: number;
  /**
   * How many criteria failed.
   */
  failedCount: number;
  /**
   * The confidence in the checks, copied from the input. Default: `1`.
   */
  overallConfidence: number;
}

/**
 * A criterion of a category. It is an object, or a `[criterionId, isCritical]` pair.
 *
 * @see {@link EvalCriteriaJudge}
 */
export type RubricCriterionInput = { criterionId?: string; isCritical?: boolean } | [string, boolean];
