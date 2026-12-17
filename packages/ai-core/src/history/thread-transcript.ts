/** Finds the last user message of a transcript and the latest transcript of a thread. */
import type { RunMessage } from "@syncfusion/ai-contract";
import type { RunStoredRecord } from "./runner-stores.js";
import type { RunnerMessage } from "../runner/runner-message.js";
import { normalizeInputMessage } from "../runner/run-messages.js";

/** @internal */
export function findLastUserIndex(messages: Array<RunMessage | undefined> = []): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === "user") return i;
  }
  return messages.length > 0 ? messages.length - 1 : 0;
}

/** @internal */
export function extractLatestHistoryFromRuns(runs: RunStoredRecord[] = []): RunnerMessage[] {
  const completed = runs.filter(
    (r): r is RunStoredRecord & { messages: RunMessage[] } => Boolean(r && Array.isArray(r.messages) && r.messages.length > 0),
  );
  if (completed.length === 0) return [];
  const chronological = [...completed].sort((a, b) =>
    String(a.startedAt ?? "").localeCompare(String(b.startedAt ?? "")),
  );
  const latest = chronological[chronological.length - 1];
  if (chronological.length === 1) {
    return latest.messages.map(normalizeInputMessage);
  }
  // If the latest run is explicitly marked as holding the full transcript, use it directly.
  // Otherwise, concatenate all runs in chronological order to assemble the full history.
  if (latest.holdsFullTranscript === true) {
    return latest.messages.map(normalizeInputMessage);
  }
  return chronological.flatMap((r) => (r.messages ?? []).map(normalizeInputMessage));
}
