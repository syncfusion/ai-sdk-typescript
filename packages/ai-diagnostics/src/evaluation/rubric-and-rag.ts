/**
 * A check of a rubric.
 *
 * @see {@link RunScore}
 */
export interface RubricCheck {
  id: string;
  instruction: string;
  expectedResult?: boolean;
  threshold?: number;
}

/**
 * An output that a rubric expects.
 *
 * @see {@link RunScore}
 */
export interface RubricOutput {
  id: string;
  instruction: string;
}

/**
 * A group of checks or outputs of a rubric. Both spellings are read.
 *
 * @see {@link RunScore}
 */
export interface RubricGroup {
  id: string;
  checks?: RubricCheck[];
  Checks?: RubricCheck[];
  outputs?: RubricOutput[];
  Outputs?: RubricOutput[];
  successCriteria?: string;
  SuccessCriteria?: string;
}

/**
 * A rubric. Both spellings are read.
 *
 * @see {@link RunScore}
 */
export interface RubricDefinition {
  groups?: RubricGroup[];
  Groups?: RubricGroup[];
}

/**
 * A check after the defaults were applied.
 *
 * @see {@link RunScore}
 */
export interface RubricPlanCheck {
  id: string;
  instruction: string;
  expectedResult: boolean;
  threshold: number;
}

/**
 * A group of the plan.
 *
 * @see {@link RunScore}
 */
export interface RubricPlanGroup {
  id: string;
  mode: "AND" | "OR";
  checkIds: string[];
  checks: RubricPlanCheck[];
}

/**
 * What a rubric comes down to.
 *
 * @see {@link RunScore}
 */
export interface RubricPlan {
  groups: RubricPlanGroup[];
}

/**
 * What a judge answered to a question.
 *
 * @see {@link RunScore}
 */
export type RubricJudgeResult = number | { noul?: number } | undefined;

/**
 * How one check came out.
 *
 * @see {@link RunScore}
 */
export interface RubricCheckResult {
  noul: number;
  pass: boolean;
  error?: string;
}

/**
 * The levels a judge gives to an answer.
 *
 * @see {@link RunScore}
 */
export interface RagJudgeResult {
  groundednessLevel?: number;
  relevanceLevel?: number;
  sufficiencyLevel?: number;
}

/**
 * Judges an answer.
 *
 * @see {@link RunScore}
 */
export type RagJudge = (question: string, answer: string, retrievedChunks: unknown[]) => RagJudgeResult | Promise<RagJudgeResult>;

/**
 * What the triad scorer found.
 *
 * @see {@link RunScore}
 */
export interface RagTriadResult {
  groundedness: number;
  contextRelevance: number;
  contextSufficiency: number;
  mainConfidenceScore: number;
  isUnresolvedLowConfidence: boolean;
}

/**
 * The question that is asked of a judge model when a rubric output is compared with the expected
 * response.
 *
 * @type {string}
 * @see {@link RunScore}
 */
export const RUBRIC_OUTPUTS_QUESTION =
  "Is the state contextually similar to the expected_response? Return true only when the state contains sufficient information relevant to the expected_response. Semantically equivalent wording and valid paraphrasing are acceptable.";

/**
 * Turns a grading rubric into questions for a judge model, and turns the judge's answers into a
 * pass or a fail.
 *
 * A rubric has groups. A group has checks (each with an instruction, a threshold and an expected
 * result), or outputs. A group passes when all of its checks pass, or
 * when any one passes, depending on `successCriteria`.
 *
 * @example
 * ```js
 * const { questions, plan } = RubricEvaluator.flatten({ groups: [{ id: "tone",
 *   checks: [{ id: "polite", instruction: "Is the reply polite?" }] }] });
 * const outcome = RubricEvaluator.rollup({ polite: 0.9 }, plan);
 * // { status: "Passed", ... }
 * ```
 * @see {@link RunScore}
 */
export class RubricEvaluator {
  /**
   * Turns a rubric into the questions to ask and a plan to combine the answers.
   *
   * @param {{groups: Array<{id: string, checks?: object[], outputs?: object[], successCriteria?:
   * "all" | "any"}>}} rubric The rubric.
   * @param {number} [defaultThreshold=0.8] The score a check needs to pass, when it sets none. It
   * is from 0 to 1.
   * @returns {{questions: Record<string, object>, plan: {groups: object[]}}} The questions for the
   * judge, and the plan.
   * @throws {RangeError} When the threshold is not from 0 to 1.
   * @throws {Error} When the rubric has no group.
   * @see {@link RunScore}
   */
  static flatten(rubric: RubricDefinition | null | undefined, defaultThreshold = 0.8): { questions: Record<string, { type: string; instructions: unknown }>; plan: RubricPlan } {
    if (typeof defaultThreshold !== "number" || defaultThreshold < 0 || defaultThreshold > 1) {
      throw new RangeError("RubricEvaluator.flatten requires defaultThreshold in [0, 1].");
    }
    const groups = rubric?.groups ?? rubric?.Groups ?? [];
    if (!Array.isArray(groups) || groups.length === 0) {
      throw new Error("Invalid evaluation_criteria: at least one group is required.");
    }
    const questions: Record<string, { type: string; instructions: unknown }> = {};
    const planGroups: RubricPlanGroup[] = [];

    for (const group of groups) {
      planGroups.push(flattenGroup(group, defaultThreshold, questions));
    }

    return {
      questions,
      plan: { groups: planGroups },
    };
  }

  /**
   * Combines the judge's answers into a result, using the plan.
   *
   * @param {Record<string, number | {noul: number}>} [answers] The answers by question id, each a
   * score from 0 to 1.
   * @param {{groups: object[]}} [plan] The plan from `RubricEvaluator.flatten`.
   * @returns {{status: "Passed" | "Failed", perCheck: Record<string, {noul: number, pass: boolean,
   * error?: string}>, perGroup: Record<string, boolean>}} The result. A missing or invalid answer
   * fails its check.
   * @throws {TypeError} When `answers` is not an object.
   * @see {@link RunScore}
   */
  static rollup(answers: Record<string, RubricJudgeResult> = {}, plan: RubricPlan = { groups: [] }): { status: "Passed" | "Failed"; perCheck: Record<string, RubricCheckResult>; perGroup: Record<string, boolean> } {
    if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
      throw new TypeError("RubricEvaluator.rollup: answers must be an object keyed by question id.");
    }
    const perCheck: Record<string, RubricCheckResult> = {};
    const perGroup: Record<string, boolean> = {};

    for (const group of plan.groups ?? []) {
      perGroup[group.id] = rollupGroup(group, answers, perCheck);
    }

    const allPass = (plan.groups ?? []).every((g) => perGroup[g.id] === true);
    return {
      status: allPass ? "Passed" : "Failed",
      perCheck,
      perGroup,
    };
  }
}

/**
 * Another name for `RubricEvaluator.flatten`.
 *
 * @type {typeof RubricEvaluator.flatten}
 * @see {@link RunScore}
 */
export const flattenRubric = RubricEvaluator.flatten;
/**
 * Another name for `RubricEvaluator.rollup`.
 *
 * @type {typeof RubricEvaluator.rollup}
 * @see {@link RunScore}
 */
export const rollupRubric = RubricEvaluator.rollup;

/**
 * Scores an answer from a retrieval system on three points: is it grounded in the sources, are the
 * sources relevant to the question, and are they enough.
 *
 * A judge model rates each point from level 0 to 3. The levels are turned into scores from 0 to 1.
 * An answer that has no sources scores 0 and is marked
 * as unresolved.
 *
 * @example
 * ```js
 * const result = await RagTriadScorer.evaluate("What is the refund window?", answer, chunks,
 *   judge);
 * if (result.isUnresolvedLowConfidence) escalateToPerson();
 * ```
 * @see {@link RunScore}
 */
export class RagTriadScorer {
  /**
   * The number of levels that a judge uses: `4` (0, 1, 2 and 3).
   *
   * @type {number}
   * @see {@link RunScore}
   */
  static CRITERIA_LEVEL_COUNT = 4;
  /**
   * The relevance score below which an answer counts as unresolved: `0.5`.
   *
   * @type {number}
   * @see {@link RunScore}
   */
  static UNRESOLVED_CONFIDENCE_THRESHOLD = 0.5;

  /**
   * Turns a level into a score from 0 to 1.
   *
   * @param {number} levelIndex The level, starting at 0.
   * @param {number} [totalLevels=4] The number of levels.
   * @returns {number} The score, rounded to 4 decimals.
   * @see {@link RunScore}
   */
  static normalizeLevel(levelIndex: number | null | undefined, totalLevels = RagTriadScorer.CRITERIA_LEVEL_COUNT): number {
    if (totalLevels <= 1) return 0;
    const clamped = Math.max(0, Math.min(totalLevels - 1, Number(levelIndex ?? 0)));
    return Number((clamped / (totalLevels - 1)).toFixed(4));
  }

  /**
   * Scores an answer.
   *
   * @param {string} question The question.
   * @param {string} answer The answer.
   * @param {object[]} [retrievedChunks] The sources that were retrieved.
   * @param {((question: string, answer: string, chunks: object[]) => Promise<{groundednessLevel:
   * number, relevanceLevel: number, sufficiencyLevel: number}>) | null} [judge] The judge model.
   * Required when there are sources; without one, a `TypeError` is thrown.
   * @returns {Promise<{groundedness: number, contextRelevance: number, contextSufficiency: number,
   * mainConfidenceScore: number, isUnresolvedLowConfidence: boolean}>} The scores. The main
   * confidence is the relevance.
   * @see {@link RunScore}
   */
  static async evaluate(question: string, answer: string, retrievedChunks: unknown[] = [], judge: RagJudge | null = null): Promise<RagTriadResult> {
    if (!Array.isArray(retrievedChunks) || retrievedChunks.length === 0) {
      return {
        groundedness: 0,
        contextRelevance: 0,
        contextSufficiency: 0,
        mainConfidenceScore: 0,
        isUnresolvedLowConfidence: true,
      };
    }

    if (typeof judge !== "function") {
      throw new TypeError("RagTriadScorer.evaluate requires a judge function when retrievedChunks is not empty.");
    }

    const raw = await judge(question, answer, retrievedChunks);

    const g = RagTriadScorer.normalizeLevel(raw.groundednessLevel ?? 3);
    const r = RagTriadScorer.normalizeLevel(raw.relevanceLevel ?? 3);
    const s = RagTriadScorer.normalizeLevel(raw.sufficiencyLevel ?? 3);
    return {
      groundedness: g,
      contextRelevance: r,
      contextSufficiency: s,
      mainConfidenceScore: r,
      isUnresolvedLowConfidence: r < RagTriadScorer.UNRESOLVED_CONFIDENCE_THRESHOLD,
    };
  }
}

// Adds the questions of one rubric group to `questions` and returns the group's plan.
function flattenGroup(group: RubricGroup, defaultThreshold: number, questions: ReturnType<typeof RubricEvaluator.flatten>["questions"]): RubricPlanGroup {
  const checkIds: string[] = [];
  const processedChecks: RubricPlanCheck[] = [];
  const checks = group.checks ?? group.Checks ?? [];
  const outputs = group.outputs ?? group.Outputs ?? [];

  if (checks.length > 0) {
    for (const check of checks) {
      questions[check.id] = { type: "noul", instructions: check.instruction };
      checkIds.push(check.id);
      processedChecks.push({
        id: check.id,
        instruction: check.instruction,
        expectedResult: check.expectedResult ?? true,
        threshold: check.threshold ?? defaultThreshold,
      });
    }
  } else if (outputs.length > 0) {
    for (const output of outputs) {
      questions[output.id] = {
        type: "noul",
        instructions: {
          expected_response: output.instruction,
          question: RUBRIC_OUTPUTS_QUESTION,
        },
      };
      checkIds.push(output.id);
      processedChecks.push({
        id: output.id,
        instruction: output.instruction,
        expectedResult: true,
        threshold: defaultThreshold,
      });
    }
  }

  const mode: "AND" | "OR" = String(group.successCriteria ?? group.SuccessCriteria ?? "all").toLowerCase() === "any" ? "OR" : "AND";
  return {
    id: group.id,
    mode,
    checkIds,
    checks: processedChecks,
  };
}

// Records the result of each check of one plan group in `perCheck` and returns whether the group
// passed.
function rollupGroup(group: RubricPlanGroup, answers: Record<string, RubricJudgeResult>, perCheck: Record<string, RubricCheckResult>): boolean {
  const groupResults: boolean[] = [];
  for (let i = 0; i < (group.checkIds ?? []).length; i += 1) {
    const id = group.checkIds[i];
    const check = group.checks[i];
    const rawAns = answers[id];
    const noul = typeof rawAns === "number" ? rawAns : rawAns?.noul;
    if (typeof noul !== "number" || !Number.isFinite(noul) || noul < 0 || noul > 1) {
      perCheck[id] = {
        noul: 0,
        pass: false,
        error: `Missing or malformed Noul answer for "${id}" in group "${group.id}".`,
      };
      groupResults.push(false);
      continue;
    }
    const pass = (noul >= check.threshold) === Boolean(check.expectedResult);
    perCheck[id] = { noul, pass };
    groupResults.push(pass);
  }
  return group.mode === "AND" ? groupResults.every(Boolean) : groupResults.some(Boolean);
}
