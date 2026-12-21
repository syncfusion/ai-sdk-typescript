import type { RunRecord } from "@syncfusion/ai-contract";
import type { RunScore, ScorerContext } from "./eval-types.js";

/**
 * A scorer that checks that an answer is grounded: every marker like `[1]` in the text must have a
 * matching citation.
 *
 * A run with no answer text fails. When the run retrieved context (`context.retrievedChunks`, or a
 * tool message with citations), an answer that states facts
 * without any marker fails with the reason `no_citations`; a conversational answer still passes.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { GroundednessScorer } from "@syncfusion/ai-diagnostics";
 *
 * const model = { complete: async () => ({ text: "Rome is the capital of Italy." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const result = new GroundednessScorer().score(record, { retrievedChunks: 1 });
 * console.log(result.passed, result.score, result.reason); // false 0 no_citations
 * ```
 *
 * @see {@link ScorerContext}
 * @see {@link RunScore}
 * @see {@link EVAL_PACKS}
 */
export class GroundednessScorer {
  /**
   * The id this scorer reports its score under.
   *
   * @see {@link GroundednessScorer}
   */
  scorerId: string;
  /**
   * Creates the scorer.
   *
   * @see {@link GroundednessScorer}
   */
  constructor() {
    this.scorerId = "GroundednessScorer";
  }

  /**
   * Scores a run.
   *
   * @param {object} produced The run to check.
   * @returns {{scorerId: string, passed: boolean, score: number, reason: string | null}} The
   * result.
   * @see {@link GroundednessScorer}
   * @see {@link ScorerContext}
   * @see {@link RunScore}
   */
  score(produced: RunRecord, context: ScorerContext = {}): RunScore {
    const assistantMsgs = (produced.messages ?? []).filter((m) => m.role === "assistant" && m.text);
    if (assistantMsgs.length === 0) {
      return { scorerId: this.scorerId, passed: false, score: 0.0, reason: "No assistant response text to evaluate for groundedness." };
    }
    const retrieved = (context.retrievedChunks ?? 0) > 0 || (produced.messages ?? []).some((m) => m.role === "tool" && (m.citations?.length ?? 0) > 0);
    for (const msg of assistantMsgs) {
      const matches = [...String(msg.text).matchAll(/\[(\d+)\]/g)];
      if (matches.length === 0 && retrieved && GroundednessScorer.#statesFacts(String(msg.text))) {
        return { scorerId: this.scorerId, passed: false, score: 0.0, reason: "no_citations" };
      }
      if (matches.length > 0) {
        const indices = new Set((msg.citations ?? []).map((c) => c.index));
        for (const m of matches) {
          const idx = Number(m[1]);
          if (!indices.has(idx)) {
            return { scorerId: this.scorerId, passed: false, score: 0.0, reason: `Unresolved citation marker [${idx}] in assistant response.` };
          }
        }
      }
    }
    return { scorerId: this.scorerId, passed: true, score: 1.0, reason: null };
  }

  /**
   * A sentence states a fact when, after its first word, it holds a number or a capitalised name.
   * Conversation does not.
   */
  static #statesFacts(text: string): boolean {
    return text.split(/(?<=[.!?])\s+/).some((sentence) => {
      const rest = sentence.trim().replace(/^\S+\s*/, "");
      return /\d/.test(rest) || /\b[A-Z][a-z]+/.test(rest);
    });
  }
}
