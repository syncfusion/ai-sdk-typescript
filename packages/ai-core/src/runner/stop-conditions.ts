import type { RunStep, RunUsage } from "@syncfusion/ai-contract";

/**
 * What a stop condition sees after a step: every step so far, the usage so far and the run's
 * runtime context.
 *
 * @see {@link StopCondition}
 */
export interface StopConditionContext<TContext extends object = object> {
  /**
   * The steps of the run so far, the one that just finished included.
   */
  readonly steps: readonly RunStep[];
  /**
   * The tokens used so far, summed over model calls.
   */
  readonly usage: RunUsage;
  /**
   * The run's `runtimeContext`. `undefined` when the run sets none.
   */
  readonly runtimeContext: TContext | undefined;
}

/**
 * A condition that ends the run when it returns `true`. It runs after a step whose tool calls all
 * have results.
 *
 * @see {@link StopConditionContext}
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export type StopCondition<TContext extends object = object> = (context: StopConditionContext<TContext>) => boolean | Promise<boolean>;

/**
 * Stops the run once it has made `count` steps.
 *
 * @example
 * ```ts
 * import { SfRunner, isStepCount } from "@syncfusion/ai-core";
 * import { tool } from "@syncfusion/ai-contract";
 *
 * const echo = tool({
 *   name: "echo",
 *   description: "Returns ok.",
 *   inputSchema: { type: "object", properties: {} },
 *   execute: async () => "ok",
 * });
 * let calls = 0;
 * const model = {
 *   // Asks for the tool on the first five calls, then answers.
 *   complete: async () =>
 *     calls++ < 5
 *       ? { toolCalls: [{ id: `c${calls}`, name: "echo", input: {} }] }
 *       : { text: "done" },
 * };
 *
 * const runner = new SfRunner({ model, tools: [echo], stopWhen: isStepCount(2) });
 * await runner.generate("Go.");
 * console.log(calls); // 2
 * ```
 *
 * @param count The number of steps. An integer of at least 1.
 * @returns The condition.
 * @throws {RangeError} When `count` is not an integer of at least 1.
 * @see {@link StopCondition}
 */
export function isStepCount(count: number): StopCondition {
  if (!Number.isInteger(count) || count < 1) throw new RangeError("isStepCount(n) needs an integer of at least 1.");
  return ({ steps }) => steps.length === count;
}

/**
 * Stops the run when the last step called one of the named tools.
 *
 * @example
 * ```ts
 * import { SfRunner, hasToolCall } from "@syncfusion/ai-core";
 * import { tool } from "@syncfusion/ai-contract";
 *
 * const echo = tool({
 *   name: "echo",
 *   description: "Returns ok.",
 *   inputSchema: { type: "object", properties: {} },
 *   execute: async () => "ok",
 * });
 * let calls = 0;
 * const model = {
 *   // Asks for the tool on the first five calls, then answers.
 *   complete: async () =>
 *     calls++ < 5
 *       ? { toolCalls: [{ id: `c${calls}`, name: "echo", input: {} }] }
 *       : { text: "done" },
 * };
 *
 * const runner = new SfRunner({ model, tools: [echo], stopWhen: hasToolCall("echo") });
 * await runner.generate("Go.");
 * console.log(calls); // 1
 * ```
 *
 * @param names The tool names.
 * @returns The condition.
 * @see {@link StopCondition}
 */
export function hasToolCall(...names: string[]): StopCondition {
  return ({ steps }) => steps.at(-1)?.toolCalls.some((call) => names.includes(call.toolName)) ?? false;
}

/**
 * Never stops the run. It removes the default step limit, so the run ends only when the model stops
 * calling tools.
 *
 * @example
 * ```ts
 * import { SfRunner, isLoopFinished } from "@syncfusion/ai-core";
 * import { tool } from "@syncfusion/ai-contract";
 *
 * const echo = tool({
 *   name: "echo",
 *   description: "Returns ok.",
 *   inputSchema: { type: "object", properties: {} },
 *   execute: async () => "ok",
 * });
 * let calls = 0;
 * const model = {
 *   // Asks for the tool on the first five calls, then answers.
 *   complete: async () =>
 *     calls++ < 5
 *       ? { toolCalls: [{ id: `c${calls}`, name: "echo", input: {} }] }
 *       : { text: "done" },
 * };
 *
 * const runner = new SfRunner({ model, tools: [echo], stopWhen: isLoopFinished() });
 * await runner.generate("Go.");
 * console.log(calls); // 6
 * ```
 *
 * @returns The condition.
 * @see {@link StopCondition}
 */
export function isLoopFinished(): StopCondition {
  return () => false;
}

/**
 * Stops the run once the total tokens used reach `count`.
 *
 * @example
 * ```ts
 * import { SfRunner, isTokenBudget } from "@syncfusion/ai-core";
 * import { tool } from "@syncfusion/ai-contract";
 *
 * const echo = tool({
 *   name: "echo",
 *   description: "Returns ok.",
 *   inputSchema: { type: "object", properties: {} },
 *   execute: async () => "ok",
 * });
 * let calls = 0;
 * const model = {
 *   // Asks for the tool on the first five calls, then answers.
 *   complete: async () =>
 *     calls++ < 5
 *       ? { toolCalls: [{ id: `c${calls}`, name: "echo", input: {} }] }
 *       : { text: "done" },
 * };
 *
 * const runner = new SfRunner({ model, tools: [echo], stopWhen: isTokenBudget(1000) });
 * await runner.generate("Go.");
 * console.log(calls); // 6
 * ```
 *
 * @param count The token budget. A number above 0.
 * @returns The condition.
 * @throws {RangeError} When `count` is not a number above 0.
 * @see {@link StopCondition}
 */
export function isTokenBudget(count: number): StopCondition {
  if (!(count > 0) || !Number.isFinite(count)) throw new RangeError("isTokenBudget(n) needs a number above 0.");
  return ({ usage }) => usage.totalTokens >= count;
}
