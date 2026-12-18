import { TELEMETRY_NAMES } from "@syncfusion/ai-contract";

/**
 * Decides whether the text of prompts and answers may be recorded in traces.
 *
 * Content can hold private data, so it is off by default. A setting for one call wins over the
 * global setting.
 *
 * @see {@link SfOtelExporter}
 * @example
 * ```js
 * OtelContentGate.shouldCapture(false, true); // true
 * ```
 */
export const OtelContentGate = Object.freeze({
  shouldCapture(globalCapture = false, perCallOverride: boolean | null | undefined = undefined): boolean {
    return perCallOverride !== undefined && perCallOverride !== null
      ? Boolean(perCallOverride)
      : Boolean(globalCapture);
  },
});

/**
 * The span attribute names that hold input content, which the content gate controls.
 *
 * @see {@link SfOtelExporter}
 */
export const INPUT_CONTENT_KEYS = new Set<string>([
  TELEMETRY_NAMES.SystemInstructions,
  TELEMETRY_NAMES.InputMessages,
  TELEMETRY_NAMES.ToolCallArguments,
]);

/**
 * The span attribute names that hold output content, which the content gate controls.
 *
 * @see {@link SfOtelExporter}
 */
export const OUTPUT_CONTENT_KEYS = new Set<string>([
  TELEMETRY_NAMES.OutputMessages,
  TELEMETRY_NAMES.ToolCallResult,
]);
