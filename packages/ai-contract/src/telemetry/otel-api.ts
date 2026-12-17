/**
 * An attribute value on a span or metric point.
 *
 * @see {@link TelemetryAttributes}
 * @see {@link TelemetrySpan}
 */
export type TelemetryAttributeValue = string | number | boolean;

/**
 * The attributes of a span or metric point.
 *
 * @see {@link TelemetryAttributeValue}
 * @see {@link TelemetryTracer}
 * @see {@link TelemetryCounter}
 */
export type TelemetryAttributes = Record<string, TelemetryAttributeValue>;

/**
 * The parent link a tracer needs, for example an OpenTelemetry `Context`. The SDK only passes it
 * through.
 *
 * @see {@link TelemetryTracer}
 */
export type TelemetryContext = object;

/**
 * The part of the `@opentelemetry/api` module the SDK uses to nest spans. Pass the module itself:
 * `import * as otel from "@opentelemetry/api"`. The SDK then builds each child's parent link with
 * `api.trace.setSpan(api.context.active(), parent)`, and passes it explicitly on every span, so it
 * does not depend on a registered context manager.
 *
 * @see {@link TelemetryTracer}
 */
export interface TelemetryApi {
  /**
   * The trace functions.
   */
  trace: {
    /**
     * Returns a context that holds the span.
     *
     * @param context The base context.
     * @param span The span.
     */
    setSpan(context: TelemetryContext, span: TelemetrySpan): TelemetryContext;
  };
  /**
   * The context functions.
   */
  context: {
    /**
     * The active context.
     */
    active(): TelemetryContext;
  };
}

/**
 * Chooses how the children of a span get their parent link: `getContext` when given, else `api`.
 *
 * @example
 * ```ts
 * import { parentContextFor } from "@syncfusion/ai-contract";
 *
 * const getContext = (parent) => ({ parent });
 * console.log(typeof parentContextFor({ getContext })); // function
 * console.log(parentContextFor({})); // undefined
 * ```
 *
 * @param options The host's `api` and `getContext`.
 * @returns The function, or `undefined` when neither is given and spans do not nest.
 * @see {@link TelemetryApi}
 */
export function parentContextFor(options: { api?: TelemetryApi; getContext?(parent: TelemetrySpan): TelemetryContext }): ((parent: TelemetrySpan) => TelemetryContext) | undefined {
  const { api, getContext } = options;
  if (getContext) return (parent) => getContext.call(options, parent);
  if (api) return (parent) => api.trace.setSpan(api.context.active(), parent);
  return undefined;
}

/**
 * The warning written once when a tracer is given with neither `api` nor `getContext`.
 *
 * @see {@link TelemetryApi}
 */
export const TELEMETRY_NO_NESTING_WARNING =
  "Syncfusion AI telemetry: a tracer is set without `api` or `getContext`, so spans will not nest under the run span. Pass `api: otel` (import * as otel from \"@opentelemetry/api\").";

/**
 * The part of an OpenTelemetry `Span` the SDK uses.
 *
 * @see {@link TelemetryAttributeValue}
 * @see {@link TelemetryTracer}
 */
export interface TelemetrySpan {
  /**
   * Sets the attribute.
   *
   * @param key The key.
   * @param value The value.
   */
  setAttribute(key: string, value: TelemetryAttributeValue): void;
  /**
   * Sets the status.
   *
   * @param status The status.
   */
  setStatus(status: { code: number; message?: string }): void;
  /**
   * Ends. A saved-run export passes the time the span ended, in milliseconds since the epoch.
   *
   * @param endTime When the span ended.
   */
  end(endTime?: number): void;
}

/**
 * The part of an OpenTelemetry `Tracer` the SDK uses.
 *
 * @see {@link TelemetryAttributes}
 * @see {@link TelemetryContext}
 */
export interface TelemetryTracer {
  /**
   * Starts the span.
   *
   * @param name The name.
   * @param options The attributes, and when the span started in milliseconds since the epoch.
   * @param context The parent link.
   * @returns The span.
   */
  startSpan(name: string, options?: { attributes?: TelemetryAttributes; startTime?: number }, context?: TelemetryContext): TelemetrySpan;
}

/**
 * The part of an OpenTelemetry `Counter` the SDK uses.
 *
 * @see {@link TelemetryAttributes}
 * @see {@link TelemetryMeter}
 */
export interface TelemetryCounter {
  /**
   * Adds.
   *
   * @param value The value.
   * @param attributes The attributes.
   */
  add(value: number, attributes?: TelemetryAttributes): void;
}

/**
 * The part of an OpenTelemetry `Histogram` the SDK uses.
 *
 * @see {@link TelemetryAttributes}
 * @see {@link TelemetryMeter}
 */
export interface TelemetryHistogram {
  /**
   * Records.
   *
   * @param value The value.
   * @param attributes The attributes.
   */
  record(value: number, attributes?: TelemetryAttributes): void;
}

/**
 * The part of an OpenTelemetry `Meter` the SDK uses.
 *
 * @see {@link TelemetryCounter}
 * @see {@link TelemetryHistogram}
 */
export interface TelemetryMeter {
  /**
   * Creates the counter.
   *
   * @param name The name.
   * @param options The options.
   * @returns The counter.
   */
  createCounter(name: string, options?: { unit?: string; description?: string }): TelemetryCounter;
  /**
   * Creates the histogram.
   *
   * @param name The name.
   * @param options The options.
   * @returns The histogram.
   */
  createHistogram(name: string, options?: { unit?: string; description?: string }): TelemetryHistogram;
}
