import type { TelemetryApi, TelemetryAttributes, TelemetryContext, TelemetryPricing, TelemetrySpan, TelemetryTracer, RunSpanKind, RunSpanState } from "@syncfusion/ai-contract";

/**
 * The options of {@link SfOtelExporter}.
 *
 * @see {@link SfOtelExporter}
 */
export interface OtelExporterOptions {
  /**
   * Prices used to work out the cost attribute of model spans. Without it no cost is recorded.
   */
  pricingTable?: TelemetryPricing[];
  /**
   * The OpenTelemetry tracer the spans are created with. Default: none, so nothing is exported.
   */
  tracer?: TelemetryTracer | null;
  /**
   * Builds the parent context for the children of the run span, such as
   * `(span) => trace.setSpan(context.active(), span)`. Without it, spans are not nested.
   */
  getContext?(parent: TelemetrySpan): TelemetryContext;
  /**
   * The `@opentelemetry/api` module (`import * as otel from "@opentelemetry/api"`), used to nest
   * the spans under the run span. `getContext` wins over it when both are given.
   */
  api?: TelemetryApi;
  /**
   * The feature of your application that the runs belong to, stamped on spans.
   */
  feature?: string;
  /**
   * The control that the runs belong to, stamped on spans.
   */
  controlId?: string;
  /**
   * The provider to record when a span has none.
   */
  defaultProvider?: string;
  /**
   * The model to record when a span has none.
   */
  defaultModelId?: string;
  /**
   * Export the input content on a span (system instructions, prompt, tool arguments). Off by
   * default, unlike the Vercel AI SDK.
   */
  shouldRecordInputs?: boolean;
  /**
   * Export the output content on a span (answer, tool results). Off by default, unlike the Vercel
   * AI SDK.
   */
  shouldRecordOutputs?: boolean;
  /**
   * Mask private data in captured content first. On by default; only used with
   * `shouldRecordInputs` or `shouldRecordOutputs`.
   */
  shouldRedact?: boolean;
}

/**
 * What a call overrides of the exporter's settings.
 *
 * @see {@link SfOtelExporter}
 */
export interface OtelSpanOptions {
  /**
   * Exports the input content of this call. `null` or absent uses the exporter setting.
   */
  shouldRecordInputs?: boolean | null;
  /**
   * Exports the output content of this call. `null` or absent uses the exporter setting.
   */
  shouldRecordOutputs?: boolean | null;
  /**
   * The tenant to record for this call. Default: the tenant of the run.
   */
  tenantId?: string;
  /**
   * The feature to record for this call. Default: the exporter's feature.
   */
  feature?: string;
  /**
   * The control to record for this call. Default: the exporter's control.
   */
  controlId?: string;
}

/**
 * A span that the exporter sent.
 *
 * @see {@link SfOtelExporter}
 */
export interface OtelExportedSpan {
  /**
   * The span name.
   */
  name: string;
  /**
   * The kind of run span it was made from.
   */
  kind: RunSpanKind;
  /**
   * The state of the run span when it was exported.
   */
  state: RunSpanState;
  /**
   * The attributes set on the span.
   */
  attributes: TelemetryAttributes;
  /**
   * When the span started, in milliseconds since the epoch.
   */
  startTime: number;
  /**
   * When the span ended, in milliseconds since the epoch.
   */
  endTime: number;
}
