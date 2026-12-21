/** The context engine a runner uses. */
import type { ContextEngine } from "./context-engine.js";

/**
 * Where the runner reads and sets what it needs to know about the context of a run.
 *
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export type RunnerContextEngine = Pick<ContextEngine, "resolveForRun">;
