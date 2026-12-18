/**
 * Where a piece of context came from.
 *
 * @see {@link ContextAuditEntry}
 */
export type ContextSourceKind = "Control" | "Conversation" | "Document" | "UserTenant" | "Tool";

/**
 * Why a piece of context was included, trimmed or masked.
 *
 * @see {@link ContextAuditEntry}
 */
export type ContextAuditReasonKind =
  | "PinnedMention"
  | "FocusedControl"
  | "RankedFit"
  | "CompactedHistory"
  | "LowRelevance"
  | "BudgetExceeded"
  | "MaskedPii"
  | "ExcludedByPolicy"
  | "ConfidentialLocalOnly"
  | "ProviderTimeout";

/**
 * The audit entry for one context item: its source, size and the reason it was included, trimmed or
 * masked.
 *
 * @see {@link ContextSourceKind}
 * @see {@link ContextAuditReasonKind}
 * @see {@link ContextReport}
 */
export interface ContextAuditEntry {
  /**
   * The id of the context item.
   */
  itemId: string;
  /**
   * Where the item came from.
   */
  sourceKind: ContextSourceKind;
  /**
   * The display name of the item.
   */
  name: string;
  /**
   * The number of tokens the item takes.
   */
  tokenCount: number;
  /**
   * Why the item was included, trimmed or masked.
   */
  reason: ContextAuditReasonKind;
  /**
   * The relevance score used to rank the item. Absent when it was not ranked.
   */
  score?: number;
  /**
   * The names of the fields that were masked. Absent when none were.
   */
  maskedFields?: string[];
}

/**
 * What went into the model's context for a run: the token budget and use, and the included, trimmed
 * and masked items.
 *
 * @see {@link ContextAuditEntry}
 * @see {@link RunRecord}
 */
export interface ContextReport {
  /**
   * The most tokens the context could use.
   */
  tokenBudget: number;
  /**
   * The tokens the context used.
   */
  totalTokensUsed: number;
  /**
   * `true` when the context holds data that only a local model may see.
   */
  requiresLocalModel: boolean;
  /**
   * A fingerprint of the context, to tell whether two runs saw the same one.
   */
  contextFingerprint: string;
  /**
   * The items that went in.
   */
  included: ContextAuditEntry[];
  /**
   * The items that were cut to fit.
   */
  trimmed: ContextAuditEntry[];
  /**
   * The items that were masked.
   */
  masked: ContextAuditEntry[];
}
