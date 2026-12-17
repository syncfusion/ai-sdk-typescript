// Live telemetry for SfRunner (gs3-observability-and-telemetry-privacy).
// The names, the structural tracer and meter types, and the price and cost function live
// in `@syncfusion/ai-contract`, so the saved-run export in `@syncfusion/ai-diagnostics`
// shares them.
import {
  TELEMETRY_NAMES, TELEMETRY_NO_NESTING_WARNING, parentContextFor, buildChatResultAttributes, buildChatSpanAttributes, buildRunSpanAttributes, buildToolSpanAttributes, chatSpanName, indexPricing,
  redactPii, toolSpanName,
} from "@syncfusion/ai-contract";
import type {
  GuardrailFinding, RunFailureKind, RunStatus, TelemetryApi, ModelMessage, ModelTokenCounts, RunSpan, TelemetryAttributes, TelemetryContext, TelemetryCounter, TelemetryHistogram, TelemetryMeter,
  TelemetryPricing, TelemetrySpan, TelemetryTracer,
} from "@syncfusion/ai-contract";

/**
 * The `telemetry` option of `SfRunner`. Nothing is emitted without a `tracer` or a `meter`.
 *
 * @see {@link TelemetryTracer}
 * @see {@link TelemetryMeter}
 */
export interface TelemetryOptions {
  /**
   * Receives the spans while a run executes. Default: none.
   */
  tracer?: TelemetryTracer;
  /**
   * Receives the metrics. Default: none.
   */
  meter?: TelemetryMeter;
  /**
   * The `@opentelemetry/api` module (`import * as otel from "@opentelemetry/api"`). The SDK uses it
   * to nest every span under the run span, with no `getContext` code. Default: none.
   *
   * @see {@link TelemetryApi}
   */
  api?: TelemetryApi;
  /**
   * Builds the parent link for the children of a span, such as
   * `(span) => trace.setSpan(context.active(), span)`, for hosts that do not pass `api`. It wins
   * over `api` when both are given. Declared as a method so a function that takes your tracer's
   * own span type, such as `(parent: Span) => ...` from `@opentelemetry/api`, is accepted. If a
   * tracer is given with neither, spans are not nested and a warning is written once. Default:
   * none.
   *
   * @param parent The parent.
   */
  getContext?(parent: TelemetrySpan): TelemetryContext;
  /**
   * Export the prompt and the tool arguments. Off by default, unlike the Vercel AI SDK, which
   * records inputs by default: this SDK keeps content out of traces unless you ask. A call can
   * override it with `shouldRecordInputs` in its run options.
   */
  shouldRecordInputs?: boolean;
  /**
   * Export the answer and the tool results. Off by default, unlike the Vercel AI SDK. A call can
   * override it with `shouldRecordOutputs` in its run options.
   */
  shouldRecordOutputs?: boolean;
  /**
   * Mask private data in recorded content first. On by default; only used with
   * `shouldRecordInputs` or `shouldRecordOutputs`.
   */
  shouldRedact?: boolean;
  /**
   * The feature of your application the runs belong to; becomes `sf.ai.feature`. Default: none.
   */
  feature?: string;
  /**
   * Prices that turn token counts into `sf.ai.cost.estimated_usd` and `sf.ai.cost.usd`. Default:
   * `[]`.
   */
  pricingTables?: TelemetryPricing[];
}

/**
 * The span status code for an error, as OpenTelemetry defines it.
 */
const STATUS_ERROR = 2;

interface ActiveRun {
  span: TelemetrySpan | undefined;
  startedMs: number;
  tenantId: string | undefined;
  approvals: Map<string, TelemetrySpan | undefined>;
}

/**
 * The parts of a finished run that the run metrics read.
 *
 * @see {@link TelemetryOptions}
 */
export interface TelemetryRunEnd {
  /**
   * The id.
   */
  id: string;
  /**
   * The status.
   */
  status: RunStatus;
  /**
   * The failure reason.
   */
  failureReason?: RunFailureKind;
  /**
   * The spans.
   */
  spans: RunSpan[];
  /**
   * The guardrail findings.
   */
  guardrailFindings?: GuardrailFinding[];
}

/**
 * What a model attempt knows when it starts.
 *
 * @see {@link TelemetryOptions}
 */
export interface TelemetryChatAttemptEvent {
  /**
   * The provider.
   */
  provider: string | undefined;
  /**
   * The model.
   */
  model: string | undefined;
  /**
   * The attempt.
   */
  attempt: number;
  /**
   * The messages.
   */
  messages: ModelMessage[] | undefined;
  /**
   * Overrides the runner's `shouldRecordInputs` for this call. Default: the runner's.
   */
  shouldRecordInputs?: boolean;
  /**
   * Overrides the runner's `shouldRecordOutputs` for this call. Default: the runner's.
   */
  shouldRecordOutputs?: boolean;
}

/**
 * A model attempt that is in flight.
 *
 * @see {@link TelemetryOptions}
 */
export interface TelemetryChatAttemptContext {
  /**
   * Records the answer, tokens and cost, then ends the span and records the attempt metrics.
   *
   * @param result The result.
   */
  finish(result: { text?: string; tokenCounts?: ModelTokenCounts; errorType?: string }): void;
}

/**
 * A tool call that is in flight.
 *
 * @see {@link TelemetryOptions}
 */
export interface TelemetryToolCallContext {
  /**
   * Records the result, then ends the span.
   *
   * @param result The result.
   */
  finish(result: { text?: string; failed?: boolean }): void;
}

/**
 * What `telemetryErrorType` reads of a thrown value.
 *
 * @see {@link TelemetryOptions}
 */
export interface TelemetryErrorLike {
  /**
   * The code.
   */
  code?: string | number;
  /**
   * The name.
   */
  name?: string;
  /**
   * The status code.
   */
  statusCode?: number;
  /**
   * The status.
   */
  status?: number;
}

/**
 * The label for the `error.type` of a failed attempt: its string `code`, else its HTTP status, else
 * its name.
 *
 * @param error The error.
 * @see {@link TelemetryOptions}
 */
export function telemetryErrorType(error: TelemetryErrorLike): string {
  if (typeof error.code === "string" && error.code) return error.code;
  const status = error.statusCode ?? error.status;
  if (typeof status === "number") return String(status);
  if (error.name && error.name !== "Error") return error.name;
  return "_OTHER";
}

/**
 * Turns the events of a run into live spans and metrics. SfRunner creates one when the `telemetry`
 * option has a tracer or a meter.
 * Calls into the host's tracer and meter never break a run: a tracer that throws is ignored.
 *
 * @see {@link TelemetryTracer}
 * @see {@link TelemetrySpan}
 */
export class RunTelemetry {
  readonly #tracer: TelemetryTracer | undefined;
  readonly #contextFor: ((parent: TelemetrySpan) => TelemetryContext) | undefined;
  readonly #shouldRecordInputs: boolean;
  readonly #shouldRecordOutputs: boolean;
  readonly #shouldRedact: boolean;
  readonly #feature: string | undefined;
  readonly #prices: Map<string, TelemetryPricing>;
  readonly #now: () => number;
  readonly #runs = new Map<string, ActiveRun>();
  readonly #runCounter: TelemetryCounter | undefined;
  readonly #runDuration: TelemetryHistogram | undefined;
  readonly #tokenUsage: TelemetryHistogram | undefined;
  readonly #operationDuration: TelemetryHistogram | undefined;
  readonly #costCounter: TelemetryCounter | undefined;
  readonly #errorCounter: TelemetryCounter | undefined;
  readonly #findingCounter: TelemetryCounter | undefined;
  readonly #proxyRefusals: TelemetryCounter | undefined;
  #warned = false;

  /**
   * @param options The `telemetry` option. @param now A clock in milliseconds.
   * @see {@link TelemetryOptions}
   */
  constructor(options: TelemetryOptions, now: () => number) {
    this.#tracer = options.tracer;
    this.#contextFor = parentContextFor(options);
    if (options.tracer && !this.#contextFor) console.warn(TELEMETRY_NO_NESTING_WARNING);
    this.#shouldRecordInputs = options.shouldRecordInputs ?? false;
    this.#shouldRecordOutputs = options.shouldRecordOutputs ?? false;
    this.#shouldRedact = options.shouldRedact ?? true;
    this.#feature = options.feature;
    this.#now = now;
    this.#prices = indexPricing(options.pricingTables);
    const meter = options.meter;
    if (meter) {
      this.#runCounter = meter.createCounter(TELEMETRY_NAMES.MetricRuns, { unit: "{run}", description: "Finished runs." });
      this.#runDuration = meter.createHistogram(TELEMETRY_NAMES.MetricRunDuration, { unit: "s", description: "Run duration." });
      this.#tokenUsage = meter.createHistogram(TELEMETRY_NAMES.MetricTokenUsage, { unit: "{token}", description: "Number of input and output tokens used." });
      this.#operationDuration = meter.createHistogram(TELEMETRY_NAMES.MetricOperationDuration, { unit: "s", description: "Duration of a model attempt." });
      this.#costCounter = meter.createCounter(TELEMETRY_NAMES.MetricCost, { unit: "USD", description: "Estimated cost." });
      this.#errorCounter = meter.createCounter(TELEMETRY_NAMES.MetricErrors, { unit: "{error}", description: "Failed runs by error code." });
      this.#findingCounter = meter.createCounter(TELEMETRY_NAMES.MetricGuardrailFindings, { unit: "{finding}", description: "Guardrail findings of finished runs." });
      this.#proxyRefusals = meter.createCounter(TELEMETRY_NAMES.MetricProxyRefusals, { unit: "{refusal}", description: "Requests the proxy refused." });
    }
    if (this.#shouldRecordInputs || this.#shouldRecordOutputs) this.#warnOnce();
  }

  /**
   * Counts a request the proxy refused, by reason.
   *
   * @param reason The reason.
   * @see {@link TelemetryOptions}
   */
  recordProxyRefusal(reason: string): void {
    this.#guard(() => this.#proxyRefusals?.add(1, { [TELEMETRY_NAMES.ProxyReason]: reason }));
  }

  /**
   * Opens the span of a run.
   *
   * @param runId The id of the run.
   * @param tenantId The id of the tenant.
   * @see {@link TelemetryOptions}
   */
  recordRunStarted(runId: string, tenantId: string | undefined): void {
    this.#guard(() => {
      const attributes = buildRunSpanAttributes({ runId, tenantId, feature: this.#feature });
      this.#runs.set(runId, { span: this.#tracer?.startSpan(TELEMETRY_NAMES.RunSpan, { attributes }), startedMs: this.#now(), tenantId, approvals: new Map() });
    });
  }

  /**
   * Ends the span of a run and records the run metrics.
   *
   * @param record The record.
   * @see {@link TelemetryOptions}
   */
  recordRunEnded(record: TelemetryRunEnd): void {
    const active = this.#runs.get(record.id);
    if (!active) return;
    this.#runs.delete(record.id);
    this.#guard(() => {
      const status = record.status;
      active.span?.setAttribute(TELEMETRY_NAMES.RunStatus, status);
      if (record.failureReason) active.span?.setAttribute(TELEMETRY_NAMES.FailureReason, record.failureReason);
      if (status === "failed") active.span?.setStatus({ code: STATUS_ERROR, message: record.failureReason ?? "failed" });
      active.span?.end();
      this.#runCounter?.add(1, { [TELEMETRY_NAMES.RunStatus]: status });
      this.#runDuration?.record(Math.max(0, this.#now() - active.startedMs) / 1000, { [TELEMETRY_NAMES.RunStatus]: status });
      if (status === "failed") {
        const coded = (record.spans ?? []).find((span) => span.attributes?.[TELEMETRY_NAMES.ErrorCode]);
        this.#errorCounter?.add(1, { [TELEMETRY_NAMES.ErrorCode]: coded?.attributes?.[TELEMETRY_NAMES.ErrorCode] ?? record.failureReason ?? "unknown" });
      }
      for (const finding of record.guardrailFindings ?? []) {
        this.#findingCounter?.add(1, { [TELEMETRY_NAMES.GuardrailCategoryKind]: finding.category, [TELEMETRY_NAMES.GuardrailActionKind]: finding.actionTaken });
      }
    });
  }

  /**
   * Opens the span of one model attempt.
   *
   * @param runId The id of the run.
   * @param start The start.
   * @see {@link TelemetryOptions}
   */
  startChat(runId: string, start: TelemetryChatAttemptEvent): TelemetryChatAttemptContext {
    const inputs = start.shouldRecordInputs ?? this.#shouldRecordInputs;
    const outputs = start.shouldRecordOutputs ?? this.#shouldRecordOutputs;
    if (inputs || outputs) this.#warnOnce();
    const active = this.#runs.get(runId);
    const startedMs = this.#now();
    let span: TelemetrySpan | undefined;
    this.#guard(() => {
      const scope = { runId, tenantId: active?.tenantId, feature: this.#feature };
      const attributes = buildChatSpanAttributes(scope, { provider: start.provider, model: start.model, attempt: start.attempt });
      span = this.#child(active, chatSpanName(start.model), attributes);
      if (inputs && start.messages) {
        span?.setAttribute(TELEMETRY_NAMES.InputMessages, this.#content(JSON.stringify(start.messages.map(({ role, text }) => ({ role, text })))));
        this.#markRedacted(span);
      }
    });
    return {
      finish: (result) => {
        this.#guard(() => {
          const tokens = result.tokenCounts;
          const resultAttributes = buildChatResultAttributes({ model: start.model, tokenCounts: tokens, pricing: this.#prices });
          for (const [name, value] of Object.entries(resultAttributes)) span?.setAttribute(name, value);
          const cost = resultAttributes[TELEMETRY_NAMES.CostEstimatedUsd];
          if (outputs && result.text) span?.setAttribute(TELEMETRY_NAMES.OutputMessages, this.#content(JSON.stringify([{ role: "assistant", text: result.text }])));
          if (result.errorType) {
            span?.setAttribute(TELEMETRY_NAMES.ErrorType, result.errorType);
            span?.setStatus({ code: STATUS_ERROR, message: result.errorType });
          }
          span?.end();
          const metric: TelemetryAttributes = { [TELEMETRY_NAMES.OperationName]: "chat" };
          if (start.provider) metric[TELEMETRY_NAMES.ProviderName] = start.provider;
          if (start.model) metric[TELEMETRY_NAMES.RequestModel] = start.model;
          this.#operationDuration?.record(Math.max(0, this.#now() - startedMs) / 1000, result.errorType ? { ...metric, [TELEMETRY_NAMES.ErrorType]: result.errorType } : metric);
          if (tokens) {
            this.#tokenUsage?.record(tokens.input, { ...metric, [TELEMETRY_NAMES.TokenType]: "input" });
            this.#tokenUsage?.record(tokens.output, { ...metric, [TELEMETRY_NAMES.TokenType]: "output" });
          }
          if (typeof cost === "number" && start.model) {
            const costAttributes: TelemetryAttributes = { [TELEMETRY_NAMES.RequestModel]: start.model };
            if (active?.tenantId) costAttributes[TELEMETRY_NAMES.TenantId] = active.tenantId;
            if (this.#feature) costAttributes[TELEMETRY_NAMES.Feature] = this.#feature;
            this.#costCounter?.add(cost, costAttributes);
          }
        });
      },
    };
  }

  /**
   * Opens the span of one tool call.
   *
   * @param runId The id of the run.
   * @param tool The callback for tool.
   * @see {@link TelemetryOptions}
   */
  startTool(runId: string, tool: { name: string; callId: string; argumentsJson: () => string; shouldRecordInputs?: boolean; shouldRecordOutputs?: boolean }): TelemetryToolCallContext {
    const inputs = tool.shouldRecordInputs ?? this.#shouldRecordInputs;
    const outputs = tool.shouldRecordOutputs ?? this.#shouldRecordOutputs;
    if (inputs || outputs) this.#warnOnce();
    const active = this.#runs.get(runId);
    let span: TelemetrySpan | undefined;
    this.#guard(() => {
      span = this.#child(active, toolSpanName(tool.name), buildToolSpanAttributes({ runId }, { name: tool.name, callId: tool.callId }));
      if (inputs) {
        span?.setAttribute(TELEMETRY_NAMES.ToolCallArguments, this.#content(tool.argumentsJson()));
        this.#markRedacted(span);
      }
    });
    let ended = false;
    return {
      finish: (result) => {
        if (ended) return;
        ended = true;
        this.#guard(() => {
          if (outputs && result.text) span?.setAttribute(TELEMETRY_NAMES.ToolCallResult, this.#content(result.text));
          if (result.failed) {
            span?.setAttribute(TELEMETRY_NAMES.ErrorType, "tool_error");
            span?.setStatus({ code: STATUS_ERROR, message: "tool_error" });
          }
          span?.end();
        });
      },
    };
  }

  /**
   * Opens the span of a tool call that waits for a person.
   *
   * @param runId The id of the run.
   * @param tool The tool.
   * @see {@link TelemetryOptions}
   */
  recordApprovalRequested(runId: string, tool: { name: string; callId: string }): void {
    const active = this.#runs.get(runId);
    if (!active) return;
    this.#guard(() => {
      active.approvals.set(tool.callId, this.#child(active, `${TELEMETRY_NAMES.ApprovalSpan} ${tool.name}`, {
        [TELEMETRY_NAMES.ToolName]: tool.name,
        [TELEMETRY_NAMES.ToolCallId]: tool.callId,
        [TELEMETRY_NAMES.RunId]: runId,
      }));
    });
  }

  /**
   * Ends the approval span with the decision.
   *
   * @param runId The id of the run.
   * @param callId The id of the call.
   * @param result The result.
   * @see {@link TelemetryOptions}
   */
  recordApprovalDecided(runId: string, callId: string, result: "approved" | "denied"): void {
    const active = this.#runs.get(runId);
    const span = active?.approvals.get(callId);
    active?.approvals.delete(callId);
    this.#guard(() => {
      span?.setAttribute(TELEMETRY_NAMES.ApprovalResult, result);
      span?.end();
    });
  }

  /**
   * Opens the span of one guardrail stage.
   *
   * @param runId The id of the run.
   * @param stage The stage.
   * @see {@link TelemetryOptions}
   */
  startGuardrail(runId: string, stage: "input" | "untrusted" | "output"): { end(result: { findings: number; notEvaluated: boolean; blocked: boolean }): void } {
    const active = this.#runs.get(runId);
    let span: TelemetrySpan | undefined;
    this.#guard(() => {
      span = this.#child(active, TELEMETRY_NAMES.GuardrailSpan, { [TELEMETRY_NAMES.RunId]: runId, [TELEMETRY_NAMES.GuardrailStageKind]: stage });
    });
    return {
      end: (result) => {
        this.#guard(() => {
          span?.setAttribute(TELEMETRY_NAMES.GuardrailState, result.notEvaluated ? "not_evaluated" : "evaluated");
          span?.setAttribute(TELEMETRY_NAMES.GuardrailFindings, result.findings);
          span?.setAttribute(TELEMETRY_NAMES.GuardrailBlocked, result.blocked);
          span?.end();
        });
      },
    };
  }

  #child(active: ActiveRun | undefined, name: string, attributes: TelemetryAttributes): TelemetrySpan | undefined {
    const parent = active?.span;
    const context = parent && this.#contextFor ? this.#contextFor(parent) : undefined;
    return this.#tracer?.startSpan(name, { attributes }, context);
  }

  #markRedacted(span: TelemetrySpan | undefined): void {
    if (this.#shouldRedact) span?.setAttribute(TELEMETRY_NAMES.TraceRedacted, "true");
  }

  #content(text: string): string {
    return this.#shouldRedact ? redactPii(text) : text;
  }

  #warnOnce(): void {
    if (this.#warned) return;
    this.#warned = true;
    console.warn(
      this.#shouldRedact
        ? "Syncfusion AI telemetry: shouldRecordInputs or shouldRecordOutputs is on. Prompts, answers and tool data are exported to your tracer with private data masked. Do not enable it in production without a retention policy."
        : "Syncfusion AI telemetry: shouldRecordInputs or shouldRecordOutputs is on and shouldRedact is off. Prompts, answers and tool data are exported to your tracer unmasked. Do not enable it in production.",
    );
  }

  #guard(action: () => void): void {
    try {
      action();
    } catch {
      // A failing tracer or meter must not fail the run.
    }
  }
}
