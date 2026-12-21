/**
 * The names of the events a run can emit while it executes, in the order a run normally
 * moves through them.
 *
 * A UI or a log sink subscribes to these kinds to follow a run live: it starts with
 * `run.started`, streams `text.delta`, `tool.call` and `tool.result`, may stop at
 * `approval.requested` until a person decides, and ends with exactly one of `run.completed`,
 * `run.failed` or `run.cancelled`.
 *
 * @type {ReadonlyArray<string>}
 *
 * @example
 * ```js
 * import { RUN_UPDATE_EVENT_KINDS } from "@syncfusion/ai-contract";
 *
 * const isKnownEvent = (event) => RUN_UPDATE_EVENT_KINDS.includes(event.kind);
 * ```
 * @see {@link TenantIdentityScope}
 */
export const RUN_UPDATE_EVENT_KINDS = Object.freeze([
  "run.started",
  "reasoning.start",
  "reasoning.delta",
  "reasoning.end",
  "text.delta",
  "tool.call",
  "tool.result",
  "tool.input.start",
  "tool.input.delta",
  "tool.input.end",
  "approval.requested",
  "approval.decided",
  "span.recorded",
  "run.paused",
  "run.completed",
  "run.failed",
  "run.cancelled",
  "step.started",
  "step.finished",
]);
