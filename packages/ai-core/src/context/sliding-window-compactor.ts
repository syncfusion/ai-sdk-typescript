/** Compacts a conversation with a sliding window. */
import type { ConversationMessage } from "./context-types.js";
import { estimateTokens } from "./context-text.js";

/** @internal */
export function defaultSlidingWindowCompactor(history: ConversationMessage[], remainingBudgetTokens: number) {
  if (!Array.isArray(history) || history.length === 0) return [];
  const totalTokens = history.reduce((acc, m) => acc + estimateTokens(m.text), 0);
  if (totalTokens <= remainingBudgetTokens) return history;
  const kept = [];
  let used = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    const msgTokens = estimateTokens(msg.text);
    if (used + msgTokens <= remainingBudgetTokens) {
      kept.unshift(msg);
      used += msgTokens;
    } else {
      break;
    }
  }
  while (kept.length > 0 && kept[0]?.role !== "user") {
    kept.shift();
  }
  return kept;
}
