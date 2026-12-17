/** Classifies a request by simple text signals. */
/**
 * Guesses how hard a prompt is, from its length and the words in it, without calling a model.
 *
 * The result is `simple`, `medium` or `complex`. Pair it with `RouteTierPolicy` to pick a cheaper
 * or
 * stronger model.
 *
 * @example
 * ```js
 * RouteHeuristicClassifier.classify("What time is it?"); // "simple"
 * ```
 * @see {@link SfRunner}
 */
export class RouteHeuristicClassifier {
  static #CODE_MARKERS = /(```|\bdef |\bclass |\bfunction |implement|refactor|debug|compile)/;
  static #MATH_MARKERS = /(prove|derive|equation|complexity|invariant|optimis|optimiz)/;
  static #MULTI_PART_MARKERS = /(and also|\bsteps\b|\bbullets\b|first .*\bthen\b|\bcompare\b|\btrade-offs?\b|summari[sz])/;
  static #ANALYSIS_MARKERS = /(design|architectur|analyse|analyze|analysis|multi-region|step-by-step|strateg)/;

  /**
   * Classifies a prompt as `simple`, `medium` or `complex`.
   *
   * @param {string} prompt The prompt.
   * @returns {"simple" | "medium" | "complex"} `complex` for a score of 4 or more, `medium` for 2
   * or more, otherwise `simple`.
   * @see {@link SfRunner}
   */
  static classify(prompt: string): "simple" | "medium" | "complex" {
    const score = RouteHeuristicClassifier.score(prompt);
    return score >= 4 ? "complex" : score >= 2 ? "medium" : "simple";
  }

  /**
   * Scores how demanding a prompt looks.
   *
   * Points are added for a long prompt, code, math, several parts or a request for analysis.
   *
   * @param {string} prompt The prompt.
   * @returns {number} The score, `0` for an empty prompt.
   * @see {@link SfRunner}
   */
  static score(prompt: string) {
    if (!prompt || !String(prompt).trim()) return 0;
    let score = 0;
    const p = String(prompt).toLowerCase();
    if (p.length > 200) score += 1;
    if (p.length > 800) score += 1;
    if (RouteHeuristicClassifier.#CODE_MARKERS.test(p)) score += 1;
    if (RouteHeuristicClassifier.#MATH_MARKERS.test(p)) score += 1;
    if (RouteHeuristicClassifier.#MULTI_PART_MARKERS.test(p)) score += 2;
    if (RouteHeuristicClassifier.#ANALYSIS_MARKERS.test(p)) score += 2;
    return score;
  }
}
