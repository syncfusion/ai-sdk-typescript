import { canonicalizeJson } from "@syncfusion/ai-contract";
import type { RunRecord, ToolDeclaration } from "@syncfusion/ai-contract";

/**
 * The options of {@link SfTraceServer}.
 *
 * @see {@link SfTraceServer}
 */
export interface TraceServerOptions {
  /**
   * The runs the server offers. Default: none.
   */
  runs?: RunRecord[];
  /**
   * Cleans a run before it is shown. Default: none, so the server uses its built-in cleaner.
   */
  redactor?: ((run: RunRecord) => RunRecord) | null;
  /**
   * Cleans runs before they are shown. Default: `true`.
   */
  shouldEnforceRedaction?: boolean;
}

/**
 * The arguments of a tool of the trace server.
 *
 * @see {@link SfTraceServer}
 */
export interface TraceServerToolArgs {
  /**
   * Only list runs with this status, such as `failed`. Case is ignored.
   */
  status?: string;
  /**
   * The run a tool should look at.
   */
  runId?: string;
  /**
   * Reserved. No trace tool reads it yet.
   */
  kind?: string;
}

// ============================================================================
// Read-Only Local Trace MCP Server
// ============================================================================

/**
 * A read-only server that lets an AI assistant look at the runs of an application, for example to
 * find out why a run failed.
 *
 * It offers four tools: list runs, get the detail of a run, get the context report of a run, and
 * summarize cost and failures. It cannot change anything.
 * Run records are cleaned first, so secrets, emails and social security numbers do not reach the
 * assistant.
 *
 * @example
 * ```js
 * const server = new SfTraceServer({ runs });
 * const text = server.invokeTool("traces_list_runs", { status: "failed" });
 * ```
 * @see {@link TraceServerOptions}
 * @see {@link TraceServerToolArgs}
 */
export class SfTraceServer {
  /**
   * The names of the four tools.
   *
   * @type {ReadonlyArray<string>}
   * @see {@link SfTraceServer}
   */
  static TOOL_NAMES = Object.freeze([
    "traces_list_runs",
    "traces_get_run_detail",
    "traces_get_context_report",
    "traces_summarize_cost_and_failures",
  ]);

  #runs = new Map<string, RunRecord>();
  #redactor: ((run: RunRecord) => RunRecord) | null;
  #shouldEnforceRedaction: boolean;

  /**
   * @param {object} [options]
   * @param {object[]} [options.runs] The runs to offer.
   * @param {((run: object) => object) | null} [options.redactor] Cleans a run. The built-in
   * cleaning is used when it is left out.
   * @param {boolean} [options.shouldEnforceRedaction=true] Clean runs before they are shown.
   * @see {@link SfTraceServer}
   * @see {@link TraceServerOptions}
   */
  constructor({ runs = [], redactor = null, shouldEnforceRedaction = true }: TraceServerOptions = {}) {
    this.#redactor = redactor;
    this.#shouldEnforceRedaction = Boolean(shouldEnforceRedaction);
    for (const run of runs) {
      this.registerRun(run);
    }
  }

  /**
   * Adds a run.
   *
   * @param {object} run The run. It needs an `id`.
   * @see {@link SfTraceServer}
   */
  registerRun(run: RunRecord): void {
    if (run?.id) this.#runs.set(run.id, run);
  }

  /**
   * Describes the tools of the server.
   *
   * @returns {Array<{name: string, description: string, inputSchema: object}>} The tool
   * declarations.
   * @see {@link SfTraceServer}
   */
  getToolDeclarations(): ToolDeclaration[] {
    return [
      {
        name: "traces_list_runs",
        description: "List stored runs in the local trace store (read-only).",
        inputSchema: { type: "object", properties: { status: { type: "string" } } },
      },
      {
        name: "traces_get_run_detail",
        description: "Get redacted detail for a single run ID.",
        inputSchema: { type: "object", required: ["runId"], properties: { runId: { type: "string" } } },
      },
      {
        name: "traces_get_context_report",
        description: "Get the ContextResolutionReport for a run ID.",
        inputSchema: { type: "object", required: ["runId"], properties: { runId: { type: "string" } } },
      },
      {
        name: "traces_summarize_cost_and_failures",
        description: "Summarize total estimated USD cost and failure reasons across runs.",
        inputSchema: { type: "object" },
      },
    ];
  }

  /**
   * Runs one of the tools.
   *
   * @param {string} toolName One of {@link SfTraceServer.TOOL_NAMES}.
   * @param {object | string} [args] The input, as an object or as JSON text.
   * @returns {string} The result as JSON text.
   * @throws {Error} When the tool is not one of the four.
   * @see {@link SfTraceServer}
   * @see {@link TraceServerToolArgs}
   */
  invokeTool(toolName: string, args: string | TraceServerToolArgs = {}): string {
    const parsedArgs: TraceServerToolArgs = typeof args === "string" ? JSON.parse(args || "{}") : (args ?? {});
    switch (toolName) {
      case "traces_list_runs":
        return JSON.stringify(this.#listRuns(parsedArgs));
      case "traces_get_run_detail":
        return JSON.stringify(this.#getRunDetail(parsedArgs.runId as string));
      case "traces_get_context_report":
        return JSON.stringify(this.#getContextReport(parsedArgs.runId as string));
      case "traces_summarize_cost_and_failures":
        return JSON.stringify(this.#summarizeCostAndFailures());
      default:
        throw new Error(`Unsupported trace MCP tool '${toolName}'. SfTraceServer is strictly read-only.`);
    }
  }

  #listRuns(args: TraceServerToolArgs) {
    const statusFilter = args.status ? String(args.status).toLowerCase() : null;
    const out: Array<Record<string, unknown>> = [];
    for (const raw of this.#runs.values()) {
      const run = this.#sanitizeRun(raw);
      if (statusFilter && String(run.status).toLowerCase() !== statusFilter) continue;
      out.push({
        id: run.id,
        status: run.status,
        startedAt: run.startedAt,
        ...(run.threadId ? { threadId: run.threadId } : {}),
        ...(run.scope ? { scope: run.scope } : {}),
        ...(run.failureReason ? { failureReason: run.failureReason } : {}),
        ...(run.outcome ? { outcome: run.outcome } : {}),
      });
    }
    return out;
  }

  #getRunDetail(runId: string): RunRecord | null {
    const raw = this.#runs.get(runId);
    return raw ? this.#sanitizeRun(raw) : null;
  }

  #getContextReport(runId: string): RunRecord["contextReport"] | null {
    const raw = this.#runs.get(runId);
    return raw ? (this.#sanitizeRun(raw).contextReport ?? null) : null;
  }

  #summarizeCostAndFailures() {
    let totalCost = 0;
    const failuresByReason: Record<string, number> = {};
    for (const raw of this.#runs.values()) {
      const run = this.#sanitizeRun(raw);
      if (run.status === "failed") {
        const reason = run.failureReason ?? "unknown";
        failuresByReason[reason] = (failuresByReason[reason] ?? 0) + 1;
      }
      for (const span of run.spans ?? []) {
        const costStr = span.attributes?.["sf.ai.cost.estimated_usd"];
        if (costStr !== undefined) {
          const parsed = Number(costStr);
          if (!Number.isNaN(parsed)) totalCost += parsed;
        }
      }
    }
    return {
      totalRuns: this.#runs.size,
      totalEstimatedCostUsd: String(Number(totalCost.toFixed(8))),
      failuresByReason,
    };
  }

  #sanitizeRun(run: RunRecord): RunRecord {
    if (!this.#shouldEnforceRedaction) return run;
    if (run.attributes?.["sf.ai.trace_redacted"] === "true") return run;
    if (typeof this.#redactor === "function") return this.#redactor(run);

    const scrub = (text: string): string => {
      if (!text) return text;
      return text
        .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|Bearer\s+[A-Za-z0-9._-]+)\b/g, "[REDACTED:SECRET]")
        .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED:EMAIL]")
        .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED:PII]");
    };

    return {
      ...run,
      messages: (run.messages ?? []).map((m) => ({
        ...m,
        ...(m.text !== undefined ? { text: scrub(m.text) } : {}),
      })),
      attributes: {
        ...(run.attributes ?? {}),
        "sf.ai.trace_redacted": "true",
      },
    };
  }
}

/**
 * Writes a JSON string in its canonical form, and any other text as it is.
 *
 * @see {@link SfTraceServer}
 */
export function canonicalizeJsonOrText(raw: unknown): string {
  if (!raw) return "";
  try {
    return canonicalizeJson(JSON.parse(String(raw)));
  } catch {
    return String(raw);
  }
}
