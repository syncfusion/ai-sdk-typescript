import type {
  ContextReport,
  RunFailureKind,
  RunRecord,
  RunSpan,
  RunSpanKind,
  RunSpanState,
} from "@syncfusion/ai-contract";

/**
 * The parts of a run that the trace panel reads.
 *
 * @see {@link SfRunner}
 */
export type TracePanelRun = Pick<RunRecord, "id"> &
  Partial<Pick<RunRecord, "spans" | "status" | "attributes" | "failureReason" | "contextReport">>;

/**
 * One span in the trace panel.
 *
 * @see {@link SfRunner}
 */
export interface TracePanelSpan {
  /**
   * The type of step.
   */
  kind: RunSpanKind;
  /**
   * The outcome.
   */
  state: RunSpanState;
  /**
   * The tool name for a tool step, or null.
   */
  toolName: string | undefined;
  /**
   * The run a delegated step came from, or null.
   */
  sourceRunId: string | undefined;
  /**
   * Token usage for a model step, or null.
   */
  tokenCounts?: RunSpan["tokenCounts"];
  /**
   * Estimated cost in US dollars as text, or null.
   */
  estimatedCostUsd?: string;
}

/**
 * One routing decision shown in the trace panel.
 *
 * @see {@link SfRunner}
 */
export interface TracePanelRouting {
  /**
   * The provider, or null.
   */
  providerId: string | undefined;
  /**
   * The model, or null.
   */
  modelId: string | undefined;
  /**
   * Extra span attributes, or null.
   */
  attributes?: Record<string, string>;
}

/**
 * Why a run failed, as the trace panel shows it.
 *
 * @see {@link SfRunner}
 */
export interface TracePanelFailure {
  /**
   * The failing span kind.
   */
  failingSpanKind: RunSpanKind | null;
  /**
   * The name of the failing tool.
   */
  failingToolName: string | null;
  /**
   * The reason.
   */
  reason: RunFailureKind | null;
}

/**
 * The trace panel of a run.
 *
 * @see {@link SfRunner}
 */
export interface TracePanelViewModel {
  /**
   * The run identifier.
   */
  runId: string;
  /**
   * The steps of the run.
   */
  spans: TracePanelSpan[];
  /**
   * The content of each tab, or null.
   */
  tabs: {
    /**
     * The timeline and spans.
     */
    timelineAndSpans: TracePanelSpan[];
    /**
     * The context debug.
     */
    contextDebug: ContextReport | null;
    /**
     * The routing.
     */
    routing: TracePanelRouting[];
  };
  /**
   * The UI platform the view was built for, or null.
   */
  platformSkin?: string;
  /**
   * The first failure, or null if nothing failed.
   */
  failureVisibility?: TracePanelFailure;
}

/**
 * The options of `buildTracePanel`.
 *
 * @see {@link SfRunner}
 */
export interface TracePanelOptions {
  /**
   * Whether enabled. Default: none.
   */
  isEnabled?: boolean;
  /**
   * The viewer role. Default: none.
   */
  viewerRole?: string;
  /**
   * The platform skin. Default: none.
   */
  platformSkin?: string;
}

/**
 * The platforms that have a trace panel skin: React, Blazor, Angular, Vue, MAUI, WinUI, WPF and
 * WinForms.
 *
 * @type {ReadonlyArray<string>}
 *
 * @see {@link SfRunner}
 */
export const SUPPORTED_TRACE_PANEL_SKINS = Object.freeze([
  "React",
  "Blazor",
  "Angular",
  "Vue",
  "MAUI",
  "WinUI",
  "WPF",
  "WinForms",
]);

const SKIN_SET = new Set(SUPPORTED_TRACE_PANEL_SKINS.map((s) => s.toLowerCase()));

/**
 * Builds the data for a trace panel, a view that shows a developer how a run went.
 *
 * The panel has three tabs: the timeline and spans, a debug view of the context the model saw, and
 * the routing
 * decisions. When the run failed it also says which span failed and why. The panel is off
 * unless you turn it on, and a viewer with the `RedactedEndUser` role only sees a run that was
 * recorded with trace
 * redaction on.
 *
 * @param {object} run The run record.
 * @param {object} [options]
 * @param {boolean} [options.enabled=false] Build the panel. When it is `false`, `null` is returned.
 * @param {string} [options.viewerRole="PrivilegedDeveloper"] Who looks at the panel.
 * `RedactedEndUser` sees only redacted runs.
 * @param {string} [options.platformSkin] The platform the panel is drawn on. See
 * `SUPPORTED_TRACE_PANEL_SKINS`.
 * @returns {object | null} The panel data, or `null` when the panel is off, there is no run, or the
 * viewer may not see it.
 * @throws {Error} When `platformSkin` is not supported.
 *
 * @example
 * ```js
 * import { buildTracePanel } from "@syncfusion/ai-ui-core";
 *
 * const panel = buildTracePanel(run, { enabled: true, platformSkin: "React" });
 * console.log(panel.tabs.timelineAndSpans.length);
 * ```
 *
 *
 * @see {@link SfRunner}
 */
export function buildTracePanel(run: TracePanelRun | null | undefined, { isEnabled: enabled = false, viewerRole = "PrivilegedDeveloper", platformSkin = undefined }: TracePanelOptions = {}): TracePanelViewModel | null {
  if (platformSkin !== undefined && !SKIN_SET.has(String(platformSkin).toLowerCase())) {
    throw new Error(`Unsupported Trace Panel platform skin '${platformSkin}'.`);
  }
  if (!enabled || !run) return null;
  if (
    String(viewerRole).toLowerCase() === "redactedenduser" &&
    run.attributes?.["sf.ai.trace_redacted"] !== "true"
  ) {
    return null;
  }
  const spans = (run.spans ?? []).map((span): TracePanelSpan => {
    const estimatedCostUsd = span.attributes?.["sf.ai.cost.estimated_usd"];
    return {
      kind: span.kind,
      state: span.state,
      toolName: span.toolName,
      sourceRunId: span.sourceRunId,
      ...(span.tokenCounts ? { tokenCounts: span.tokenCounts } : {}),
      ...(estimatedCostUsd !== undefined ? { estimatedCostUsd } : {}),
    };
  });
  const routing = (run.spans ?? [])
    .filter((span) => span.kind === "router" || (span.kind === "model" && span.provider !== undefined))
    .map((span): TracePanelRouting => ({
      providerId: span.provider,
      modelId: span.modelId,
      ...(span.attributes ? { attributes: span.attributes } : {}),
    }));

  const failingSpan = (run.spans ?? []).find((s) => s.state === "error");
  const failureVisibility: TracePanelFailure | null =
    run.status === "failed" || failingSpan
      ? {
          failingSpanKind: failingSpan?.kind ?? null,
          failingToolName: failingSpan?.toolName ?? null,
          reason: run.failureReason ?? null,
        }
      : null;

  return {
    runId: run.id,
    spans,
    tabs: {
      timelineAndSpans: spans,
      contextDebug: run.contextReport ?? null,
      routing,
    },
    ...(platformSkin !== undefined ? { platformSkin } : {}),
    ...(failureVisibility ? { failureVisibility } : {}),
  };
}

/**
 * Builds the data for a trace panel for a given platform. It is `buildTracePanel` with the platform
 * set.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { buildTracePanelForPlatform } from "@syncfusion/ai-core/ui";
 *
 * const model = { complete: async () => ({ text: "Rome." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const panel = buildTracePanelForPlatform(record, "React", { isEnabled: true });
 * console.log(panel.runId === record.id, panel.spans.length); // true 1
 * ```
 *
 * @param {object} run The run record.
 * @param {string} platformSkin The platform. See `SUPPORTED_TRACE_PANEL_SKINS`.
 * @param {object} [options] The other options of `buildTracePanel`.
 * @returns {object | null} The panel data, or `null` when the panel is off.
 * @throws {Error} When `platformSkin` is not supported.
 *
 * @see {@link SfRunner}
 */
export function buildTracePanelForPlatform(run: TracePanelRun | null | undefined, platformSkin: string, options: Omit<TracePanelOptions, "platformSkin"> = {}): TracePanelViewModel | null {
  return buildTracePanel(run, { ...options, platformSkin });
}
