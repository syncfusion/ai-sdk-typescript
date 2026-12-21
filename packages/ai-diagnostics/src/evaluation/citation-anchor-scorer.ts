import type { CitationPageAnchor, CitationSource, RunRecord } from "@syncfusion/ai-contract";
import type { RunScore, ScorerContext } from "./eval-types.js";

/**
 * A scorer that checks the sources (citations) of answers: every citation needs an id, a number and
 * a title, and a page anchor must have a document, a page number
 * and a bounding box with four values from 0 to 1.
 *
 * With `context.validDocumentIds`, a citation of any other document fails, so an answer cannot cite
 * a document that the person may not see.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { CitationAnchorScorer } from "@syncfusion/ai-diagnostics";
 *
 * const model = { complete: async () => ({ text: "Rome is the capital [doc-1]." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const result = new CitationAnchorScorer().score(record, { validDocumentIds: ["doc-1"] });
 * console.log(result.passed, result.score); // true 1
 * ```
 *
 * @see {@link ScorerContext}
 * @see {@link RunScore}
 * @see {@link EVAL_PACKS}
 */
export class CitationAnchorScorer {
  /**
   * The id this scorer reports its score under.
   *
   * @see {@link CitationAnchorScorer}
   */
  scorerId: string;
  /**
   * Creates the scorer.
   *
   * @see {@link CitationAnchorScorer}
   */
  constructor(requireAnchor = true) {
    this.scorerId = "CitationAnchorScorer";
    this.#requireAnchor = requireAnchor;
  }

  #requireAnchor: boolean;

  /**
   * Scores a run.
   *
   * @param {object} produced The run to check.
   * @param {{validDocumentIds?: string[]}} [context] The documents that may be cited.
   * @returns {{scorerId: string, passed: boolean, score: number, reason: string | null}} The
   * result.
   * @see {@link CitationAnchorScorer}
   * @see {@link ScorerContext}
   * @see {@link RunScore}
   */
  score(produced: RunRecord, context: ScorerContext = {}): RunScore {
    const validDocs = context.validDocumentIds ? new Set<string>(context.validDocumentIds) : null;
    for (const msg of produced.messages ?? []) {
      if (msg.role !== "assistant" || !Array.isArray(msg.citations)) continue;
      for (const cit of msg.citations) {
        if (!cit.citationId || !(cit.index >= 1) || !cit.title) {
          return { scorerId: this.scorerId, passed: false, score: 0.0, reason: `Citation '${cit.citationId}' missing required metadata.` };
        }
        if (!cit.anchor && this.#requireAnchor) {
          return { scorerId: this.scorerId, passed: false, score: 0.0, reason: `Citation '${cit.citationId}' has no anchor.` };
        }
        const failure = cit.anchor ? checkAnchor(this.scorerId, cit, cit.anchor, validDocs) : null;
        if (failure) return failure;
      }
    }
    return { scorerId: this.scorerId, passed: true, score: 1.0, reason: null };
  }
}

// The failing score for a citation's anchor, or null when the anchor is valid.
function checkAnchor(scorerId: string, cit: CitationSource, anchor: CitationPageAnchor, validDocs: ReadonlySet<string> | null): RunScore | null {
  if (!anchor.documentId || !(anchor.pageNumber >= 1)) {
    return { scorerId, passed: false, score: 0.0, reason: `Citation '${cit.citationId}' has invalid documentId or pageNumber.` };
  }
  if (validDocs && validDocs.size > 0 && !validDocs.has(anchor.documentId)) {
    return { scorerId, passed: false, score: 0.0, reason: `Citation references unauthorized document '${anchor.documentId}'.` };
  }
  if (
    Array.isArray(anchor.boundingBox) &&
    (anchor.boundingBox.length !== 4 || anchor.boundingBox.some((v) => v < 0 || v > 1))
  ) {
    return { scorerId, passed: false, score: 0.0, reason: `Citation '${cit.citationId}' has out-of-range boundingBox.` };
  }
  return null;
}
