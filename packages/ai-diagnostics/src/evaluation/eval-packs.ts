import { ToolCallEquivalenceScorer } from "./tool-call-equivalence-scorer.js";
import { RunStatusSpanScorer } from "./run-status-span-scorer.js";
import { CitationAnchorScorer } from "./citation-anchor-scorer.js";
import { GroundednessScorer } from "./groundedness-scorer.js";
import { PiiLeakAbsenceScorer } from "./pii-leak-absence-scorer.js";
import { A2UiPaletteComplianceScorer } from "./a2ui-palette-compliance-scorer.js";
import type { EvalScorer } from "./eval-types.js";

/**
 * The ready-made groups of scorers: `security` (private data and approved components),
 * `groundedness` (grounded answers and valid citations),
 * `control-mutation` (the same tools and the same status and spans), and `all` (every scorer).
 *
 * @type {Readonly<{security: ReadonlyArray<object>, groundedness: ReadonlyArray<object>,
 * "control-mutation": ReadonlyArray<object>, all: object[]}>}
 * @see {@link EvalScorer}
 * @see {@link PiiLeakAbsenceScorer}
 */
export const EVAL_PACKS: Readonly<{ security: readonly EvalScorer[]; groundedness: readonly EvalScorer[]; "control-mutation": readonly EvalScorer[]; readonly all: readonly EvalScorer[] }> = Object.freeze({
  security: Object.freeze([new PiiLeakAbsenceScorer(), new A2UiPaletteComplianceScorer()]),
  groundedness: Object.freeze([new GroundednessScorer(), new CitationAnchorScorer()]),
  "control-mutation": Object.freeze([new ToolCallEquivalenceScorer(), new RunStatusSpanScorer()]),
  get all() {
    return [...this.security, ...this.groundedness, ...this["control-mutation"]];
  },
});
