/** The payloads and updates a run streams, and the state they report. */
import type { OutputSchema } from "../structured-output/output-spec.js";
import type { ApprovalEvent, ApprovalRequest, ContextReport, FinishReason, GuardrailFinding, GuardrailPipeline, JsonValue, ModelCallSettings, ModelTokenCounts, ModelTurnOutput, OutcomeRecord, ProviderMetadata, RunError, RunRecord, RunSpan, RunStatus, RunnerKind, UIDefinition } from "@syncfusion/ai-contract";
import type { ConversationMessage } from "../context/context-types.js";
import type { RouteProvider } from "../routing/route-types.js";
import type { RunnerModel } from "../routing/runner-route-types.js";
import type { RunnerMessage } from "./runner-message.js";
import type { RunnerTool } from "../tools/tool-types.js";
import type { InstructionsSource } from "./instructions-types.js";
import type { RunnerThreadStore } from "../history/runner-stores.js";
import type { StructuredOutputSchema } from "../structured-output/structured-schema.js";

/**
 * The payload of `run.started`.
 *
 * @see {@link RunStartedUpdate}
 */
export interface RunStartedPayload {
  /**
   * When the run started, as an RFC 3339 UTC timestamp.
   */
  startedAt: string;
  /**
   * The runner that runs it.
   */
  runner: RunState["runner"];
  /**
   * The thread of the run. Default: none.
   */
  threadId?: string;
}

/**
 * The payload of `run.completed`, `run.failed`, `run.cancelled` and `run.paused`.
 *
 * @see {@link RunRecordUpdateOf}
 */
export interface RunRecordPayload {
  /**
   * The run record.
   */
  record: RunRecord;
}

/**
 * The payload of `step.started`.
 *
 * @see {@link StepStartedUpdate}
 */
export interface StepStartedPayload {
  /**
   * The 0-based step number.
   */
  stepIndex: number;
}

/**
 * The payload of `step.finished`.
 *
 * @see {@link StepFinishedUpdate}
 */
export interface StepFinishedPayload {
  /**
   * The 0-based step number.
   */
  stepIndex: number;
  /**
   * Why the step's model call stopped. Default: none.
   */
  finishReason?: FinishReason;
  /**
   * The tokens of the step's model call. Default: none.
   */
  usage?: ModelTokenCounts;
  /**
   * The ids of the tool calls the step asked for.
   */
  toolCallIds: string[];
}

/**
 * The payload of `text.delta`.
 *
 * @see {@link TextDeltaUpdate}
 */
export interface TextDeltaPayload {
  /**
   * A piece of the answer. Default: none.
   */
  text?: string;
  /**
   * The whole reasoning of a turn whose reasoning was not streamed. Default: none.
   */
  reasoning?: string;
}

/**
 * The payload of `reasoning.start` and `reasoning.end`.
 *
 * @see {@link ReasoningStartUpdate}
 * @see {@link ReasoningEndUpdate}
 */
export interface ReasoningBlockPayload {
  /**
   * The id of the reasoning block.
   */
  id: string;
}

/**
 * The payload of `reasoning.delta`.
 *
 * @see {@link ReasoningDeltaUpdate}
 */
export interface ReasoningDeltaPayload {
  /**
   * The id of the reasoning block.
   */
  id: string;
  /**
   * A piece of the reasoning.
   */
  text: string;
}

/**
 * The payload of `tool.call`.
 *
 * @see {@link ToolCallUpdate}
 */
export interface ToolCallPayload {
  /**
   * The id of the call.
   */
  toolCallId: string;
  /**
   * The name of the tool.
   */
  toolName: string;
  /**
   * The input the model supplied.
   */
  input: JsonValue;
}

/**
 * The payload of `tool.result`.
 *
 * @see {@link ToolResultError}
 * @see {@link ToolResultUpdate}
 */
export interface ToolResultPayload {
  /**
   * The id of the call.
   */
  toolCallId: string;
  /**
   * The name of the tool.
   */
  toolName: string;
  /**
   * The text the model sees. Default: none.
   */
  text?: string;
  /**
   * `true` when the result is a failed tool message. Default: none.
   */
  failed?: boolean;
  /**
   * The raw JSON result, when the handler returned a non-string value. Default: none.
   */
  value?: JsonValue;
  /**
   * The error, when the call ended as a tool error. Default: none.
   */
  error?: ToolResultError;
  /**
   * `true` when the call was denied and its handler did not run. Default: none.
   */
  denied?: boolean;
}

/**
 * The error of a call that ended as a tool error.
 *
 * @see {@link ToolResultPayload}
 */
export interface ToolResultError {
  /**
   * The error code.
   */
  code: string;
  /**
   * The error message.
   */
  message: string;
}

/**
 * The payload of `tool.input.start`.
 *
 * @see {@link ToolInputStartUpdate}
 */
export interface ToolInputStartPayload {
  /**
   * The id of the call.
   */
  id: string;
  /**
   * The name of the tool.
   */
  toolName: string;
}

/**
 * The payload of `tool.input.delta`.
 *
 * @see {@link ToolInputDeltaUpdate}
 */
export interface ToolInputDeltaPayload {
  /**
   * The id of the call.
   */
  id: string;
  /**
   * A piece of the argument text.
   */
  delta: string;
}

/**
 * The payload of `tool.input.end`.
 *
 * @see {@link ToolInputEndUpdate}
 */
export interface ToolInputEndPayload {
  /**
   * The id of the call.
   */
  id: string;
}

/**
 * The payload of `approval.requested`: the pending approval, and the policy's reason text when it
 * gave one.
 *
 * @see {@link ApprovalRequestedUpdate}
 */
export interface ApprovalRequestedPayload extends ApprovalRequest {
  /**
   * The policy's reason text. Default: none.
   */
  reasonText?: string;
}

/**
 * The payload of `span.recorded`.
 *
 * @see {@link SpanRecordedUpdate}
 */
export interface SpanRecordedPayload {
  /**
   * The span.
   */
  span: RunSpan;
}

/**
 * What every event of a run carries besides its kind and payload.
 */
interface RunUpdateBase {
  /**
   * The run that emitted the event.
   */
  runId: string;
  /**
   * Position of the event in the run's stream, starting at the first event.
   */
  sequenceNumber: number;
  /**
   * Time the event was emitted, as an RFC 3339 UTC timestamp.
   */
  emittedAtUtc: string;
}

/**
 * The run started.
 *
 * @see {@link RunStartedPayload}
 * @see {@link RunUpdate}
 */
export interface RunStartedUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "run.started";
  /**
   * When the run started, which runner runs it, and its thread.
   */
  payload: RunStartedPayload;
}

/**
 * A run ended or paused; the payload holds the whole record.
 *
 * @see {@link RunRecordPayload}
 * @see {@link RunUpdate}
 */
export interface RunRecordUpdateOf<K extends "run.completed" | "run.failed" | "run.cancelled" | "run.paused"> extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: K;
  /**
   * The run record.
   */
  payload: RunRecordPayload;
}

/**
 * A step started (`shouldEmitStepEvents`).
 *
 * @see {@link StepStartedPayload}
 * @see {@link RunUpdate}
 */
export interface StepStartedUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "step.started";
  /**
   * The 0-based step number.
   */
  payload: StepStartedPayload;
}

/**
 * A step ended (`shouldEmitStepEvents`).
 *
 * @see {@link StepFinishedPayload}
 * @see {@link RunUpdate}
 */
export interface StepFinishedUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "step.finished";
  /**
   * The step number, why the model call stopped, its tokens and the ids of the tool calls it asked
   * for.
   */
  payload: StepFinishedPayload;
}

/**
 * A piece of answer text, or the whole reasoning text of a turn that did not stream it.
 *
 * @see {@link TextDeltaPayload}
 * @see {@link RunUpdate}
 */
export interface TextDeltaUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "text.delta";
  /**
   * The text piece or the reasoning.
   */
  payload: TextDeltaPayload;
}

/**
 * A reasoning block started.
 *
 * @see {@link ReasoningBlockPayload}
 * @see {@link RunUpdate}
 */
export interface ReasoningStartUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "reasoning.start";
  /**
   * The id of the block.
   */
  payload: ReasoningBlockPayload;
}

/**
 * A piece of a reasoning block.
 *
 * @see {@link ReasoningDeltaPayload}
 * @see {@link RunUpdate}
 */
export interface ReasoningDeltaUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "reasoning.delta";
  /**
   * The id of the block and the piece of reasoning.
   */
  payload: ReasoningDeltaPayload;
}

/**
 * A reasoning block ended.
 *
 * @see {@link ReasoningBlockPayload}
 * @see {@link RunUpdate}
 */
export interface ReasoningEndUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "reasoning.end";
  /**
   * The id of the block.
   */
  payload: ReasoningBlockPayload;
}

/**
 * The model asked for a tool call.
 *
 * @see {@link ToolCallPayload}
 * @see {@link RunUpdate}
 */
export interface ToolCallUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "tool.call";
  /**
   * The call.
   */
  payload: ToolCallPayload;
}

/**
 * A tool call ended.
 *
 * @see {@link ToolResultPayload}
 * @see {@link RunUpdate}
 */
export interface ToolResultUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "tool.result";
  /**
   * The model-facing text, and what marks a failure, a raw value, a tool error or a denial.
   */
  payload: ToolResultPayload;
}

/**
 * The model started streaming the arguments of a tool call (`shouldEmitStepEvents`).
 *
 * @see {@link ToolInputStartPayload}
 * @see {@link RunUpdate}
 */
export interface ToolInputStartUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "tool.input.start";
  /**
   * The id of the call and the name of the tool.
   */
  payload: ToolInputStartPayload;
}

/**
 * A piece of the arguments of a tool call (`shouldEmitStepEvents`).
 *
 * @see {@link ToolInputDeltaPayload}
 * @see {@link RunUpdate}
 */
export interface ToolInputDeltaUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "tool.input.delta";
  /**
   * The id of the call and the piece of argument text.
   */
  payload: ToolInputDeltaPayload;
}

/**
 * The arguments of a tool call are complete (`shouldEmitStepEvents`).
 *
 * @see {@link ToolInputEndPayload}
 * @see {@link RunUpdate}
 */
export interface ToolInputEndUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "tool.input.end";
  /**
   * The id of the call.
   */
  payload: ToolInputEndPayload;
}

/**
 * A tool call waits for a person.
 *
 * @see {@link ApprovalRequestedPayload}
 * @see {@link RunUpdate}
 */
export interface ApprovalRequestedUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "approval.requested";
  /**
   * The pending approval.
   */
  payload: ApprovalRequestedPayload;
}

/**
 * A person decided a pending approval.
 *
 * @see {@link RunUpdate}
 */
export interface ApprovalDecidedUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "approval.decided";
  /**
   * The decision.
   */
  payload: ApprovalEvent;
}

/**
 * A span of the run was recorded.
 *
 * @see {@link SpanRecordedPayload}
 * @see {@link RunUpdate}
 */
export interface SpanRecordedUpdate extends RunUpdateBase {
  /**
   * The event name.
   */
  eventKind: "span.recorded";
  /**
   * The span.
   */
  payload: SpanRecordedPayload;
}

/**
 * One event of a run, keyed by `eventKind`. Narrow on `eventKind` to read its `payload`.
 *
 * @see {@link RunStartedUpdate}
 * @see {@link RunRecordUpdateOf}
 * @see {@link SfRunner}
 */
export type RunUpdate =
  | RunStartedUpdate
  | RunRecordUpdateOf<"run.completed">
  | RunRecordUpdateOf<"run.failed">
  | RunRecordUpdateOf<"run.cancelled">
  | RunRecordUpdateOf<"run.paused">
  | StepStartedUpdate
  | StepFinishedUpdate
  | TextDeltaUpdate
  | ReasoningStartUpdate
  | ReasoningDeltaUpdate
  | ReasoningEndUpdate
  | ToolCallUpdate
  | ToolResultUpdate
  | ToolInputStartUpdate
  | ToolInputDeltaUpdate
  | ToolInputEndUpdate
  | ApprovalRequestedUpdate
  | ApprovalDecidedUpdate
  | SpanRecordedUpdate;

/**
 * The event names of a run, as a union.
 *
 * @see {@link RunUpdate}
 */
export type RunUpdateKind = RunUpdate["eventKind"];

/**
 * An event that ends a run turn and carries the run record.
 *
 * @see {@link RunUpdate}
 * @see {@link RunRecordPayload}
 */
export type RunRecordUpdate = Extract<RunUpdate, { payload: RunRecordPayload }>;

/**
 * What a model turn gave back, as the runner reads it.
 *
 * @see {@link RunPendingUpdate}
 */
export type RunnerTurn = ModelTurnOutput;

/**
 * A tool call a model asked for.
 *
 * @see {@link RunnerTurn}
 */
export type RunnerToolCall = NonNullable<RunnerTurn["toolCalls"]>[number];

/**
 * A provider failure noted while the router was failing over.
 *
 * @see {@link ToolErrorPolicy}
 */
export interface RouteHopEvent {
  /**
   * The id of the provider.
   */
  providerId: string;
  /**
   * The error class.
   */
  errorClass: string;
  /**
   * The retry after seconds.
   */
  retryAfterSeconds: number | null;
  /**
   * The status code.
   */
  statusCode?: number | null;
}

/**
 * A queued event, emitted when the runner next flushes.
 *
 * @see {@link RunnerTurn}
 */
export interface RunPendingUpdate {
  /**
   * The event kind.
   */
  eventKind: string;
  /**
   * The payload.
   */
  payload: Record<string, unknown>;
}

/**
 * The run as the runner keeps it while it is in flight. `#public` turns it into a `RunRecord`.
 *
 * @see {@link RunnerMessage}
 * @see {@link RunnerTool}
 */
export interface RunState {
  /**
   * The schema version.
   */
  schemaVersion: 1;
  /**
   * The id.
   */
  id: string;
  /**
   * The runner.
   */
  runner: {
    /**
     * The id of the runner.
     */
    id: string;
    /**
     * The kind of the runner. Default: none.
     */
    kind?: RunnerKind;
  };
  /**
   * The started at.
   */
  startedAt: string;
  /**
   * The status.
   */
  status: RunStatus;
  /**
   * The id of the thread.
   */
  threadId?: string;
  /**
   * The scope.
   */
  scope?: string;
  /**
   * The last sequence number.
   */
  lastSequenceNumber?: number;
  /**
   * The outcome.
   */
  outcome?: OutcomeRecord;
  /**
   * The messages.
   */
  messages: RunnerMessage[];
  /**
   * The prompt index.
   */
  promptIndex: number;
  /**
   * The model history prefix messages.
   */
  modelHistoryPrefixMessages: ConversationMessage[] | null;
  /**
   * The call settings of this run: the runner's defaults with the run's own values over them. Kept
   * so a resume reuses them.
   */
  callSettings?: ModelCallSettings;
  /**
   * The tools of this run: the runner's tools and the per-run tools.
   */
  tools: Map<string, RunnerTool>;
  /**
   * The declaration hash of each per-run tool, by name. Kept with a paused run; never recorded.
   */
  runToolHashes?: Record<string, string>;
  /**
   * Whether this run emits step events.
   */
  shouldEmitStepEvents?: boolean;
  /**
   * The step that has started and not finished, with the ids of the tool calls it requested.
   */
  openStep?: {
    /**
     * The index of the step.
     */
    index: number;
    /**
     * The ids of the tool calls of the step.
     */
    toolCallIds: string[];
  };
  /**
   * `true` once the first model call of this run segment has been sent, so a forced `toolChoice` is
   * not repeated.
   */
  isToolChoiceSpent?: boolean;
  /**
   * Warning codes of the run, as the sorted comma-joined `sf.ai.warning` value.
   */
  warningCodes?: string;
  /**
   * The last model turn's `providerMetadata`. Never written to the run record.
   */
  providerMetadata?: ProviderMetadata;
  /**
   * The run's own `instructions`; `undefined` means use the runner's.
   */
  instructions?: InstructionsSource;
  /**
   * The instructions text resolved once before the first model call; `undefined` until then, and
   * when there is none.
   */
  resolvedInstructions?: string;
  /**
   * Run attributes written by the runner, such as the instructions hash.
   */
  attributes?: Record<string, string>;
  /**
   * The context engine's `systemContextBlock` for this run.
   */
  contextBlock?: string;
  /**
   * The active store.
   */
  activeStore: RunnerThreadStore | null;
  /**
   * The approvals.
   */
  approvals: ApprovalEvent[];
  /**
   * The spans.
   */
  spans: RunSpan[];
  /**
   * The pending approvals.
   */
  pendingApprovals: ApprovalRequest[];
  /**
   * The pending updates.
   */
  pendingUpdates: RunPendingUpdate[];
  /**
   * The output spec of this run: the run's own, else the runner's.
   */
  outputSchema?: OutputSchema;
  /**
   * `runStructuredStreaming`: the schema of this run, which replaces the runner `output`, and that
   * text streams live while it is set.
   */
  structuredStream?: {
    /**
     * The schema of the answer.
     */
    outputSchema: StructuredOutputSchema;
  };
  /**
   * The current model call streamed reasoning, so a failure of that call is not retried.
   */
  isReasoningStreamed?: boolean;
  /**
   * Reasoning blocks opened so far in this run; names the next block id.
   */
  reasoningBlocks: number;
  /**
   * The sequence.
   */
  sequence: number;
  /**
   * The offset.
   */
  offset: number;
  /**
   * The ids of the visible.
   */
  visibleIds: Set<string>;
  /**
   * Whether tainted.
   */
  isTainted: boolean;
  /**
   * Documents whose extraction needs human verification, by document id, with their lowest field
   * confidence.
   */
  lowConfidenceDocuments: Map<string, { confidence: number }>;
  /**
   * Whether blocked.
   */
  isBlocked: boolean;
  /**
   * The guardrails.
   */
  guardrails: GuardrailPipeline | null | undefined;
  /**
   * The failure reason.
   */
  failureReason?: RunRecord["failureReason"];
  /**
   * Why the run failed, when the cause is known where it fails. `#public` fills the rest from
   * `failureReason`.
   */
  runError?: RunError;
  /**
   * The token counts.
   */
  tokenCounts?: ModelTokenCounts;
  /**
   * Whether force route to local model.
   */
  shouldForceRouteToLocalModel?: boolean;
  /**
   * Whether requires local model.
   */
  requiresLocalModel?: boolean;
  /**
   * Whether local only.
   */
  localOnly?: boolean;
  /**
   * The route.
   */
  route?: RouteProvider;
  /**
   * The active model.
   */
  activeModel?: RunnerModel;
  /**
   * The id of the active reservation.
   */
  activeReservationId?: string | null;
  /**
   * The pending router fallback hops.
   */
  pendingRouterFallbackHops?: number;
  /**
   * The pending router span attributes.
   */
  pendingRouterSpanAttributes?: Record<string, string> | null;
  /**
   * The context report.
   */
  contextReport?: ContextReport;
  /**
   * The context fingerprint.
   */
  contextFingerprint?: string;
  /**
   * The guardrail findings.
   */
  guardrailFindings?: GuardrailFinding[];
  /**
   * `<stage>:<reason>` for each safety stage that did not evaluate, in the order first seen,
   * without repeats. Becomes the run attribute `sf.ai.guardrail.not_evaluated`.
   */
  notEvaluatedStages?: string[];
  /**
   * The ui definitions.
   */
  uiDefinitions?: UIDefinition[];
  /**
   * The suggestions.
   */
  suggestions?: string[];
  /**
   * The timing.
   */
  timing?: { origin: number; mark: number } | null;
  /**
   * The streamed text.
   */
  streamedText: string;
}
