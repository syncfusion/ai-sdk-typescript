/** Stores for threads and runs. */
import type { RunMessage, RunRecord } from "@syncfusion/ai-contract";

/**
 * The scope a thread belongs to.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface ThreadScope {
  /**
   * The id of the tenant.
   */
  tenantId: string;
  /**
   * The id of the user.
   */
  userId: string;
}

/**
 * A stored thread, as far as the runner reads it.
 *
 * @see {@link RunStoredRecord}
 */
export interface ThreadStoredRecord {
  /**
   * The messages.
   */
  messages?: RunMessage[];
  /**
   * The runs.
   */
  runs?: RunStoredRecord[];
}

/**
 * A stored run, as far as the runner reads it.
 *
 * @see {@link RouteHopDecision}
 */
export type RunStoredRecord = Partial<RunRecord> & { messages?: RunMessage[]; startedAt?: string; holdsFullTranscript?: boolean };

/**
 * Keeps threads and runs. Every method is optional; the runner uses the ones the store has.
 *
 * @see {@link RunStoredRecord}
 */
export interface RunnerThreadStore {
  /**
   * Gets the thread.
   *
   * @param threadId The id of the thread.
   * @param scope The scope.
   * @returns The thread.
   */
  getThread?(threadId: string, scope?: ThreadScope): ThreadStoredRecord | null | undefined | Promise<ThreadStoredRecord | null | undefined>;
  /**
   * Returns the query runs.
   *
   * @param query The query.
   * @returns The query runs.
   */
  queryRuns?(query: { threadId: string; scope?: string }): RunStoredRecord[] | Promise<RunStoredRecord[]>;
  /**
   * Saves the run.
   *
   * @param run The run.
   * @returns The run.
   */
  saveRun?(run: RunRecord): unknown;
  /**
   * Saves.
   *
   * @param run The run.
   * @returns The result.
   */
  save?(run: RunRecord): unknown;
  /**
   * Creates the thread.
   *
   * @param thread The thread.
   * @returns The thread.
   */
  createThread?(thread: {
    threadId: string;
    tenantId: string;
    userId: string;
    title: string;
    initialMessages: RunMessage[];
  }): unknown;
  /**
   * Returns the append thread turn.
   *
   * @param threadId The id of the thread.
   * @param messages The messages.
   * @param runId The id of the run.
   * @param scope The scope.
   * @returns The append thread turn.
   */
  appendThreadTurn?(threadId: string, messages: RunMessage[], runId: string, scope: ThreadScope): unknown;
}
