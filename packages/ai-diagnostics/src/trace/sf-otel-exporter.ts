import { TELEMETRY_NAMES, TELEMETRY_NO_NESTING_WARNING, parentContextFor, buildChatResultAttributes, buildChatSpanAttributes, buildRunSpanAttributes, buildToolSpanAttributes, chatSpanName, indexPricing, redactPii, toolSpanName, trackAiSdk } from "@syncfusion/ai-contract";
import { OtelContentGate, INPUT_CONTENT_KEYS, OUTPUT_CONTENT_KEYS } from "./otel-content-gate.js";
import type { TelemetryAttributes, TelemetryContext, TelemetryPricing, TelemetrySpan, TelemetryTracer, RunRecord, RunSpan } from "@syncfusion/ai-contract";
import type { OtelExporterOptions, OtelSpanOptions, OtelExportedSpan } from "./otel-types.js";

/**
 * Turns the spans of a run into OpenTelemetry spans, with the cost of each model call, and sends
 * them to a tracer.
 *
 * Attributes follow the "gen_ai" conventions plus a few of the SDK (`sf.ai.run.id`,
 * `sf.ai.tenant.id`, `sf.ai.cost.estimated_usd` and others). The text of prompts
 * and answers is left out unless content capture is on, and a user id is never added.
 *
 * @example
 * ```js
 * import { SfOtelExporter, ModelPricingTable } from "@syncfusion/ai-diagnostics";
 *
 * const exporter = new SfOtelExporter({
 *   tracer,
 *   pricingTable: [new ModelPricingTable("<model-id>", 2.5, 10)],
 *   feature: "support-chat",
 * });
 * exporter.exportRun(run);
 * ```
 *
 * @see {@link OtelExporterOptions}
 */
export class SfOtelExporter {
  /**
   * Whether the input content (system instructions, prompt, tool arguments) is exported on spans.
   * A call can override it.
   *
   * @see {@link SfOtelExporter}
   */
  shouldRecordInputs: boolean;
  /**
   * Whether the output content (answer, tool results) is exported on spans. A call can override
   * it.
   *
   * @see {@link SfOtelExporter}
   */
  shouldRecordOutputs: boolean;
  /**
   * Whether captured content is masked first. On by default; only used with `shouldRecordInputs` or
   * `shouldRecordOutputs`.
   *
   * @see {@link SfOtelExporter}
   */
  shouldRedact: boolean;
  /**
   * The control id stamped on spans, or `undefined` when none is set.
   *
   * @see {@link SfOtelExporter}
   */
  controlId: string | undefined;
  /**
   * The model id used when a run does not name one, or `undefined`.
   *
   * @see {@link SfOtelExporter}
   */
  defaultModelId: string | undefined;
  /**
   * The provider name used when a run does not name one, or `undefined`.
   *
   * @see {@link SfOtelExporter}
   */
  defaultProvider: string | undefined;
  /**
   * The feature name stamped on spans, or `undefined` when none is set.
   *
   * @see {@link SfOtelExporter}
   */
  feature: string | undefined;
  /**
   * The OpenTelemetry tracer that receives the spans, or `null` when none is set.
   *
   * @see {@link SfOtelExporter}
   */
  tracer: TelemetryTracer | null;
  /**
   * Builds the parent context of the children of the run span, or `undefined` when spans are not
   * nested.
   *
   * @see {@link SfOtelExporter}
   */
  getContext: ((parent: TelemetrySpan) => TelemetryContext) | undefined;
  #pricingByModel: Map<string, TelemetryPricing>;
  #warned = false;

  /**
   * @param {object} [options]
   * @param {object | null} [options.tracer] An OpenTelemetry tracer. Without one, the spans are
   * only returned by `exportRun`.
   * @param {Array<ModelPricingTable | object>} [options.pricingTable] The prices of the models.
   * @param {string} [options.feature] The feature of your application that the runs belong to.
   * @param {string} [options.controlId] The control that the runs belong to.
   * @param {string} [options.defaultProvider] The provider to record when a span has none.
   * @param {string} [options.defaultModelId] The model to record when a span has none.
   * @param {boolean} [options.shouldRecordInputs=false] Export the input content attributes (system
   * instructions, prompt, tool arguments) that are on a span.
   * @param {boolean} [options.shouldRecordOutputs=false] Export the output content attributes
   * (answer, tool results) that are on a span. Both pass the private-data redactor
   * first and the span gets `sf.ai.trace_redacted`; a one-time warning is logged. The exporter does
   * not copy message text into spans; use the runner's `telemetry` option for live content.
   * @param {boolean} [options.shouldRedact=true] Mask private data in captured content. Turn it off
   * only for a trace store you control.
   * @see {@link SfOtelExporter}
   * @see {@link OtelExporterOptions}
   */
  constructor(options: OtelExporterOptions = {}) {
    trackAiSdk("OtelExporter");
    this.#pricingByModel = indexPricing(options.pricingTable);
    this.tracer = options.tracer ?? null;
    this.getContext = parentContextFor(options);
    if (this.tracer && !this.getContext) console.warn(TELEMETRY_NO_NESTING_WARNING);
    this.feature = options.feature ?? undefined;
    this.controlId = options.controlId ?? undefined;
    this.defaultProvider = options.defaultProvider ?? undefined;
    this.defaultModelId = options.defaultModelId ?? undefined;
    this.shouldRecordInputs = Boolean(options.shouldRecordInputs ?? false);
    this.shouldRecordOutputs = Boolean(options.shouldRecordOutputs ?? false);
    this.shouldRedact = options.shouldRedact ?? true;
  }

  // Builds the attributes of one span, sorted by name: provider, model, tokens, ids and cost for a
  // model or a tool span.
  #buildSpanAttributes(run: RunRecord, span: RunSpan, overrides: OtelSpanOptions = {}): TelemetryAttributes {
    const inputs = OtelContentGate.shouldCapture(this.shouldRecordInputs, overrides.shouldRecordInputs);
    const outputs = OtelContentGate.shouldCapture(this.shouldRecordOutputs, overrides.shouldRecordOutputs);
    const raw: TelemetryAttributes = {};
    this.#copySpanAttributes(span, raw, inputs, outputs);

    const runId = String(run.id);
    if (span.kind === "model") {
      this.#addModelSpanAttributes(raw, run, span, overrides);
    } else if (span.kind === "tool") {
      Object.assign(raw, buildToolSpanAttributes({ runId }, { name: span.toolName }));
    } else {
      raw[TELEMETRY_NAMES.RunId] = runId;
    }
    if (span.state === "error") raw["error.type"] = this.#errorType(span);

    const sortedKeys = Object.keys(raw).sort();
    const sorted: TelemetryAttributes = {};
    for (const k of sortedKeys) sorted[k] = raw[k];
    return sorted;
  }

  // Copies the span's own attributes: no user ids, content only when on, masked if shouldRedact.
  #copySpanAttributes(span: RunSpan, raw: TelemetryAttributes, inputs: boolean, outputs: boolean): void {
    for (const [k, v] of Object.entries(span.attributes ?? {})) {
      const lower = k.toLowerCase();
      // Never emit a user_id tag on OTel spans.
      if (lower === "user_id" || lower === "user.id" || lower === "sf.ai.user.id" || lower === "syncfusion.ai.user_id") {
        continue;
      }
      const isInput = INPUT_CONTENT_KEYS.has(k);
      const isContent = isInput || OUTPUT_CONTENT_KEYS.has(k);
      if (isContent && !(isInput ? inputs : outputs)) {
        continue;
      }
      if (isContent) {
        this.#warnContentOnce();
        raw[k] = this.shouldRedact ? redactPii(String(v)) : String(v);
        if (this.shouldRedact) raw["sf.ai.trace_redacted"] = "true";
        continue;
      }
      raw[k] = this.shouldRedact ? redactPii(String(v)) : String(v);
    }
  }

  // Adds the chat, provider, model, token, run-context and cost attributes of a model span.
  #addModelSpanAttributes(raw: TelemetryAttributes, run: RunRecord, span: RunSpan, overrides: OtelSpanOptions): void {
    const provider = span.provider ?? this.defaultProvider;
    const modelId = span.modelId ?? this.defaultModelId;
    const effectiveTenant = overrides.tenantId ?? run.tenantId;
    const effectiveFeature = overrides.feature ?? this.feature;
    const effectiveControl = overrides.controlId ?? this.controlId;

    const runId = String(run.id);
    const scope = { runId, tenantId: effectiveTenant ? String(effectiveTenant) : undefined, feature: effectiveFeature ? String(effectiveFeature) : undefined };
    Object.assign(raw, buildChatSpanAttributes(scope, { provider: provider ? String(provider) : undefined, model: modelId ? String(modelId) : undefined }));
    Object.assign(raw, buildChatResultAttributes({ model: modelId, tokenCounts: span.tokenCounts, pricing: this.#pricingByModel }));

    if (run.threadId) raw["sf.ai.thread.id"] = String(run.threadId);
    if (run.scope) raw["sf.ai.scope"] = String(run.scope);
    if (effectiveControl) raw["sf.ai.control.id"] = String(effectiveControl);
  }

  // The label of a failed span: its error code, else `tool_error` for a tool, else `_OTHER`.
  #errorType(span: RunSpan): string {
    return span.attributes?.["sf.ai.error.code"] ?? span.attributes?.["error.type"] ?? (span.kind === "tool" ? "tool_error" : "_OTHER");
  }

  #spanName(span: RunSpan, modelId: string | undefined): string {
    if (span.kind === "model") return chatSpanName(modelId);
    if (span.kind === "tool") return toolSpanName(span.toolName);
    return `sf.ai.${span.kind}`;
  }

  #warnContentOnce() {
    if (this.#warned) return;
    this.#warned = true;
    console.warn(
      this.shouldRedact
        ? "Syncfusion AI SfOtelExporter: content capture is on. Prompts, answers and tool data are exported with private data masked. Do not enable it in production without a retention policy."
        : "Syncfusion AI SfOtelExporter: content capture is on and shouldRedact is off. Prompts, answers and tool data are exported unmasked. Do not enable it in production.",
    );
  }

  /**
   * Sends every span of a run to the tracer, and returns them as one batch.
   *
   * @param {object} run The run.
   * @param {object} [overrides] Settings for this call: `shouldRecordInputs`,
   *   `shouldRecordOutputs`, `tenantId`, `feature` and `controlId`.
   * @returns {Array<{name: string, kind: string, state: string, attributes: Record<string,
   * string>}>} The spans that were exported.
   * @see {@link SfOtelExporter}
   * @see {@link OtelSpanOptions}
   * @see {@link OtelExportedSpan}
   */
  exportRun(run: RunRecord, overrides: OtelSpanOptions = {}): OtelExportedSpan[] {
    const batch: OtelExportedSpan[] = [];
    const parsed = Date.parse(run.startedAt);
    const runStart = Number.isFinite(parsed) ? parsed : Date.now();
    // startMs is a time; startOffset is an ordinal. A span without startMs follows the previous.
    let cursor = 0;
    for (const span of run.spans ?? []) {
      const attributes = this.#buildSpanAttributes(run, span, overrides);
      const offset = span.startMs ?? cursor;
      const startTime = runStart + offset;
      const endTime = startTime + (span.durationMs ?? 0);
      cursor = offset + (span.durationMs ?? 0);
      const name = this.#spanName(span, span.modelId ?? this.defaultModelId);
      batch.push({ name, kind: span.kind, state: span.state, attributes, startTime, endTime });
    }

    const tracer = this.tracer;
    if (tracer && typeof tracer.startSpan === "function") {
      this.#emitSpans(tracer, run, batch, runStart, overrides);
    }
    return batch;
  }

  // Starts the run span and one child span per exported span on the tracer.
  #emitSpans(tracer: TelemetryTracer, run: RunRecord, batch: OtelExportedSpan[], runStart: number, overrides: OtelSpanOptions): void {
    const runEnd = batch.reduce((latest, item) => Math.max(latest, item.endTime), runStart);
    const tenant = overrides.tenantId ?? run.tenantId;
    const feature = overrides.feature ?? this.feature;
    const runAttributes = buildRunSpanAttributes({ runId: String(run.id), tenantId: tenant ? String(tenant) : undefined, feature: feature ? String(feature) : undefined });
    runAttributes[TELEMETRY_NAMES.RunStatus] = run.status;
    if (run.failureReason) runAttributes["sf.ai.failure_reason"] = run.failureReason;
    const runSpan = tracer.startSpan("sf.ai.run", { attributes: runAttributes, startTime: runStart });
    const context = runSpan && this.getContext ? this.getContext(runSpan) : undefined;
    for (const item of batch) {
      const child = tracer.startSpan(item.name, { attributes: item.attributes, startTime: item.startTime }, context);
      if (item.state === "error") child?.setStatus({ code: 2, message: String(item.attributes["error.type"]) });
      child?.end(item.endTime);
    }
    if (run.status === "failed") runSpan?.setStatus({ code: 2, message: run.failureReason ?? "failed" });
    runSpan?.end(runEnd);
  }
}
