/** Options of the runner. */
import type { OutputSchema } from "../structured-output/output-spec.js";
import type { StopCondition } from "./stop-conditions.js";
import type { AIProvider, GuardrailPipeline, ModelCallSettings, OutcomeRecord, RunnerIdentity, ToolAuthorizationPolicy } from "@syncfusion/ai-contract";
import type { RouteRequest } from "../routing/route-types.js";
import type { TelemetryOptions } from "../telemetry/telemetry.js";
import type { PrepareStep, UpdateHandler } from "./run-callbacks-types.js";
import type { RunnerModelResolver, RunnerRouteEngine } from "../routing/runner-route-types.js";
import type { RepairToolCall, RunnerTools, ToolErrorPolicy } from "../tools/tool-types.js";
import type { InstructionsSource } from "./instructions-types.js";
import type { RunnerAuditSink } from "./runner-audit.js";
import type { RunnerContextEngine } from "../context/runner-context-types.js";
import type { ToolApproval } from "../approvals/tool-approval-types.js";
import type { RunnerThreadStore } from "../history/runner-stores.js";

/**
 * Time limits of a run, in milliseconds.
 *
 * @see {@link SfRunner}
 * @see {@link RunContext}
 */
export interface RunTimeouts {
  /**
   * The longest the run may take, checked before each model call and backoff wait. A longer run
   * fails with `runner.timeout`.
   */
  totalMs?: number;
  /**
   * The longest gap between two pieces of a streaming model call, after the first piece. A longer
   * gap fails the run with `provider.stream_timeout`, without a retry.
   */
  chunkMs?: number;
  /**
   * The longest any tool call may take. A longer call ends as a tool error `tool.timeout`.
   */
  toolMs?: number;
  /**
   * The longest a call of one tool may take, keyed `"<toolName>Ms"`. It wins over `toolMs`.
   */
  tools?: Record<string, number>;
}

/**
 * How the runner retries a model call that fails with a rate-limit, server or timeout error.
 *
 * @see {@link SfRunner}
 */
export interface ModelRetryOptions {
  /**
   * Attempts per model call or router hop, the first one included. Default `3`.
   */
  maxAttempts?: number;
  /**
   * The backoff before the first retry, in milliseconds. It doubles for each later retry. Default
   * `500`.
   */
  initialDelayMs?: number;
  /**
   * The longest wait before a retry, also the cap on a provider's `Retry-After`, in milliseconds.
   * Default `20000`.
   */
  maxDelayMs?: number;
  /**
   * `"full"` waits a random time from 0 to the backoff; `"none"` waits the backoff. Default
   * `"full"`.
   */
  jitter?: "full" | "none";
}

/**
 * The routing settings of a runner.
 *
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export interface RouteOptions {
  /**
   * The kind of task, for the router, or null. Default: none.
   */
  taskKind?: RouteRequest["taskKind"];
  /**
   * The policy tier, for the router, or null. Default: none.
   */
  policyTier?: RouteRequest["policyTier"];
  /**
   * true to route only to local models. Default: `false`.
   */
  isOffline?: boolean;
  /**
   * Context items to always include, or null. Default: none.
   */
  pinnedItemIds?: Iterable<string>;
  /**
   * The most tokens of context, or null for the engine's default.
   */
  tokenBudget?: number;
  /**
   * With `providers`: the complete list of provider names to try, in order. The first is the
   * primary; it overrides `defaultProviderName`. A provider not listed is never called.
   */
  order?: readonly string[];
}

/**
 * The A2UI component allow-list.
 *
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export interface RunnerA2UiPalette {
  /**
   * Returns whether component allowed.
   *
   * @param componentType The component type.
   * @returns `true` when component allowed, otherwise `false`.
   */
  isComponentAllowed(componentType: string): boolean;
}

/**
 * The values accepted by the `SfRunner` constructor.
 *
 * @see {@link UpdateHandler}
 * @see {@link SfRunner}
 */
export interface RunnerOptions extends ModelCallSettings, UpdateHandler {
  /**
   * The one provider to call. Cannot be combined with `providers`. Default: none.
   */
  provider?: AIProvider;
  /**
   * Named providers to call. Cannot be combined with `provider` or `isLocalOrOnPrem`. With one
   * provider it is used; with several, set `defaultProviderName` or `routing.order`, or give a
   * `router` that chooses among them by name.
   * Default: none.
   */
  providers?: readonly AIProvider[];
  /**
   * With `providers`: the name of the only provider to call when `routing.order` is not set.
   * Default: none.
   */
  defaultProviderName?: string;
  /**
   * Whether local or on prem. Default: none.
   */
  isLocalOrOnPrem?: boolean;
  /**
   * The tools. Default: none.
   */
  tools?: RunnerTools;
  /**
   * The system prompt sent on every model call, or a function that computes it once per run. A run
   * can replace it. Default: none.
   */
  instructions?: InstructionsSource;
  /**
   * The callback for get now. Default: none.
   */
  now?: () => Date;
  /**
   * The id of the create. Default: none.
   */
  createId?: () => string;
  /**
   * The identity. Default: none.
   */
  identity?: RunnerIdentity;
  /**
   * The authorization. Default: none.
   */
  authorization?: ToolAuthorizationPolicy;
  /**
   * The guardrails. Default: none.
   */
  guardrails?: GuardrailPipeline | null;
  /**
   * The audit sink. Default: none.
   */
  auditSink?: RunnerAuditSink;
  /**
   * The context engine. Default: none.
   */
  contextEngine?: RunnerContextEngine | null;
  /**
   * The router. Default: none.
   */
  router?: RunnerRouteEngine | null;
  /**
   * The routing. Default: none.
   */
  routing?: RouteOptions;
  /**
   * What the final answer must be (`Output.object(...)` and the other {@link Output} specs).
   * Default: `Output.text()`.
   */
  outputSchema?: OutputSchema;
  /**
   * `true` asks for strict structured output (`strict: true`, every property required, optional
   * ones nullable) where the provider supports it. Default: `false`.
   */
  isStrictOutput?: boolean;
  /**
   * `true` fills `RunUsage.raw` on each step with the provider's usage object. Not persisted.
   * Default: `false`.
   */
  shouldIncludeRawUsage?: boolean;
  /**
   * The a2ui palette. Default: none.
   */
  a2uiPalette?: RunnerA2UiPalette | null;
  /**
   * The get clock, in milliseconds. Default: none.
   */
  timestampMs?: () => number;
  /**
   * Write `startMs` and a measured `durationMs` on spans. Default: none.
   */
  isSpanTimingEnabled?: boolean;
  /**
   * Stream the model's reasoning as `reasoning.delta` instead of `text.delta { reasoning }`
   *. Default off.
   */
  shouldEmitReasoningEvents?: boolean;
  /**
   * Emit `step.started` and `step.finished` events around each step of the run. Default
   * off.
   */
  shouldEmitStepEvents?: boolean;
  /**
   * Ask the model for follow-up prompts after the final answer. `true` uses the
   * defaults.
   */
  followUpSuggestions?: boolean | { count?: number; timeoutMs?: number };
  /**
   * The model span attributes. Default: none.
   */
  modelSpanAttributes?: Record<string, string>;
  /**
   * The outcome. Default: none.
   */
  outcome?: OutcomeRecord;
  /**
   * Conditions checked after each step whose tool calls all have results. Any true one ends the run
   * `completed`. Default: `isStepCount(20)`.
   */
  stopWhen?: StopCondition | readonly StopCondition[];
  /**
   * Runs before each model call and may change it: the model, tools, messages, instructions,
   * settings and contexts. A run's `prepareStep` replaces it. Default: none.
   */
  prepareStep?: PrepareStep;
  /**
   * Decides, before each tool call runs, whether it runs, waits for a person or is denied. A run's
   * `toolApproval` replaces it. Default: none.
   */
  toolApproval?: ToolApproval;
  /**
   * Fixes a call to an unknown or inactive tool, or with an invalid input, once per call. A run's
   * `repairToolCall` replaces it. Default: none.
   */
  repairToolCall?: RepairToolCall;
  /**
   * How many handlers of one step may run at once: an integer of at least 1, or `Infinity`. Results
   * are still recorded in call order. Default: `1`.
   */
  toolCallConcurrency?: number;
  /**
   * What happens when a tool handler throws. Default: `"feed-back"`; `runToolAction` defaults to
   * `"fail"`.
   */
  toolErrorPolicy?: ToolErrorPolicy;
  /**
   * The most characters the user input of a run may have. A longer input fails the run with
   * `policy_blocked` and code `runner.input_too_long` before any model call. No default.
   */
  maxInputCharacters?: number;
  /**
   * Retry of failed model calls. Default: 3 attempts, 500 ms initial delay, 20 000 ms longest
   * delay, full jitter.
   */
  retry?: ModelRetryOptions;
  /**
   * The longest one model call may take, in milliseconds. Default `120000`.
   */
  modelCallTimeoutMs?: number;
  /**
   * Time limits. A number is `totalMs`. A run's value replaces the runner's field by field.
   * Default: no limits.
   */
  timeout?: number | RunTimeouts;
  /**
   * The most tokens a run may use. The run stops before a model call that would go over it.
   * Default: no limit.
   */
  maxRunTokens?: number;
  /**
   * Live spans and metrics while a run executes. Nothing is emitted without a `tracer` or a
   * `meter`. Content is left out unless `shouldRecordInputs` or `shouldRecordOutputs` is on.
   * Default: none.
   */
  telemetry?: TelemetryOptions;
}

/**
 * The `SfRunner` options with the hooks that tests and the later persistence package use. It is not
 * exported from the package.
 *
 * @see {@link RunnerOptions}
 */
export interface InternalRunnerOptions extends RunnerOptions {
  /**
   * Finds the model of a provider the custom `router` chose. For tests that script a router;
   * applications use `provider` or `providers`. Default: none.
   */
  modelResolver?: RunnerModelResolver | null;
  /**
   * The random source for backoff jitter, a number from 0 up to but not including 1. Default
   * `Math.random`.
   */
  getRandom?: () => number;
  /**
   * Waits for a backoff and ends early when the signal aborts. Default: a timer.
   */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /**
   * The thread store. Default: none.
   */
  threadStore?: RunnerThreadStore | null;
}
