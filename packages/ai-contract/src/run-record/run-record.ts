// ---------------------------------------------------------------------------
// RunRecord and its parts. These mirror contract/schema/run.schema.json (JSON Schema 2020-12).
// ---------------------------------------------------------------------------
import type { ContextReport } from "../governance/context-report.js";
import type { GuardrailFinding } from "../governance/guardrail-pipeline.js";
import type { UIDefinition } from "../model/ui-definition.js";
import type { ApprovalEvent, ApprovalRequest } from "./approval.js";
import type { RunError, RunFailureKind } from "./run-failure.js";
import type { RunMessage } from "./run-message.js";
import type { OutcomeRecord } from "./run-outcome.js";
import type { RunSpan } from "./run-span.js";

/**
 * Where a run is: running, completed, failed or cancelled.
 *
 * @see {@link RunRecord}
 */
export type RunStatus = "running" | "completed" | "failed" | "cancelled";

/**
 * Which runner or framework adapter produced a run.
 *
 * @see {@link RunRecord}
 */
export type RunnerKind =
  | "maf-adapter"
  | "syncfusion-runner"
  | "ag-ui-adapter"
  | "semantic-kernel-adapter"
  | "autogen-adapter"
  | "langgraph-adapter"
  | "llamaindex-adapter"
  | "mastra-adapter";

/**
 * One recorded agent run (schema `run.schema.json`, `schemaVersion` 1).
 *
 * @see {@link schemaVersion}
 * @see {@link RunnerKind}
 * @see {@link RunResult}
 */
export interface RunRecord {
  /**
   * The version of the record schema. Always 1.
   */
  schemaVersion: 1;
  /**
   * The id of the run.
   */
  id: string;
  /**
   * The runner that produced the run.
   */
  runner: {
    /**
     * The id of the runner.
     */
    id: string;
    /**
     * The kind of runner or adapter. Absent when not recorded.
     */
    kind?: RunnerKind;
  };
  /**
   * When the run started, as an ISO 8601 time.
   */
  startedAt: string;
  /**
   * Where the run is. A run that waits for approval is `running` with `pendingApprovals`.
   */
  status: RunStatus;
  /**
   * The messages of the run, in order.
   */
  messages: RunMessage[];
  /**
   * The timed steps of the run.
   */
  spans: RunSpan[];
  /**
   * Why the run failed. Set only when `status` is `failed`.
   */
  failureReason?: RunFailureKind;
  /**
   * Why the run failed: a stable code and a message. Set only when `status` is `failed`.
   */
  error?: RunError;
  /**
   * A fingerprint of the context the run saw.
   */
  contextFingerprint?: string;
  /**
   * Extra string attributes of the run.
   */
  attributes?: Record<string, string>;
  /**
   * What went into the model's context.
   */
  contextReport?: ContextReport;
  /**
   * The problems the guardrails found.
   */
  guardrailFindings?: GuardrailFinding[];
  /**
   * The id of the run this one was copied or resumed from.
   */
  sourceRunId?: string;
  /**
   * The id of the thread the run belongs to.
   */
  threadId?: string;
  /**
   * The id of the tenant the run belongs to.
   */
  tenantId?: string;
  /**
   * The id of the user the run acted for.
   */
  userId?: string;
  /**
   * The id of the session the run belongs to.
   */
  sessionId?: string;
  /**
   * The scope the run was limited to.
   */
  scope?: string;
  /**
   * The sequence number of the last update sent for the run.
   */
  lastSequenceNumber?: number;
  /**
   * The decisions people made on tool calls.
   */
  approvals?: ApprovalEvent[];
  /**
   * The tool calls that wait for a decision.
   */
  pendingApprovals?: ApprovalRequest[];
  /**
   * The UI surfaces the run produced.
   */
  uiDefinitions?: UIDefinition[];
  /**
   * Follow-up prompts the model proposed after the final answer; only on a completed run whose
   * runner was asked for them.
   */
  suggestions?: string[];
  /**
   * How the run ended for the user.
   */
  outcome?: OutcomeRecord;
}
