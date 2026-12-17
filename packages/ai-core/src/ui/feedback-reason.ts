import { CANONICAL_FEEDBACK_REASON_CHIPS } from "@syncfusion/ai-contract";

/**
 * Maps partner UI feedback reason IDs (such as `@syncfusion/ej2-interactive-chat`
 * `FEEDBACK_REASONS`
 * `['notFactual', 'didntFollow', 'wrongTool', 'tooLong', 'formatting']`) and snake_case reason
 * codes
 * to their canonical `CANONICAL_FEEDBACK_REASON_CHIPS` entry.
 *
 * @see {@link SfRunner}
 */
export const FEEDBACK_REASON_CODE_ALIASES = Object.freeze({
  notfactual: "Inaccurate",
  not_factual: "Inaccurate",
  hallucination: "Inaccurate",
  inaccurate: "Inaccurate",
  outdated: "Outdated source",
  outdatedsource: "Outdated source",
  outdated_source: "Outdated source",
  outdated_citation: "Outdated source",
  "outdated source": "Outdated source",
  didntfollow: "Missing source",
  didnt_follow: "Missing source",
  missingsource: "Missing source",
  missing_source: "Missing source",
  "missing source": "Missing source",
  wrongtool: "Wrong tool called",
  wrong_tool: "Wrong tool called",
  wrong_tool_call: "Wrong tool called",
  wrongtoolcalled: "Wrong tool called",
  "wrong tool called": "Wrong tool called",
  toolong: "Formatting",
  too_long: "Formatting",
  formatting: "Formatting",
});

/**
 * Normalizes a feedback reason chip or partner reason ID (such as `notFactual`, `didntFollow`,
 * `wrongTool`, `tooLong`, or `formatting` from `@syncfusion/ej2-interactive-chat`) to one of
 * `CANONICAL_FEEDBACK_REASON_CHIPS`.
 *
 * @param reasonCode The reason chip or partner reason ID.
 * @returns The canonical reason chip, or `undefined` when empty.
 *
 * @see {@link SfRunner}
 */
export function normalizeFeedbackReasonCode(reasonCode: string | null | undefined): string | undefined {
  if (reasonCode === undefined || reasonCode === null) return undefined;
  const trimmed = String(reasonCode).trim();
  if (!trimmed) return undefined;
  if (CANONICAL_FEEDBACK_REASON_CHIPS.includes(trimmed)) return trimmed;
  const alias = (FEEDBACK_REASON_CODE_ALIASES as Readonly<Record<string, string>>)[trimmed.toLowerCase()];
  return alias ?? trimmed;
}
