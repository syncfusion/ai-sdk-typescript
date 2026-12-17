import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage<string>();

/**
 * The id of the run whose tool call is executing. The runner sets it around each tool handler, so a
 * tool (such as a sandbox command) can tag what it
 * starts with the run that owns it.
 *
 * @see {@link SfRunner}
 */
export const RunScope = {
  /**
   * The id of the current run, or `undefined` outside a tool call.
   */
  get currentRunId(): string | undefined {
    return storage.getStore();
  },
  /**
   * Runs `fn` with `runId` as the current run. Used by the runner.
   */
  run<T>(runId: string, fn: () => T): T {
    return storage.run(runId, fn);
  },
};
