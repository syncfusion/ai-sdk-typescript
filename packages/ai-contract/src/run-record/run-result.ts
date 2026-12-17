import { AIError } from "../errors/ai-error.js";
import { getRunSteps, getRunUsage, parseWarningCodes } from "./run-steps.js";
import type { JsonValue } from "../canonical/json-value.js";
import type { AIErrorCode } from "../errors/error-codes.js";
import type { FinishReason } from "../model/finish-reason.js";
import type { ModelResponseMetadata, ProviderMetadata } from "../model/model-response-metadata.js";
import type { RunRecord } from "./run-record.js";
import type { RunStep, RunToolCall, RunToolResult, RunUsage } from "./run-steps.js";

/**
 * Why a run ended: the model answered without tool calls, a stop condition was true, or the run
 * waits for an approval.
 *
 * @see {@link FinishEvent}
 * @see {@link RunResult}
 */
export type StoppedBy = "model" | "stop-condition" | "approval";

/**
 * A message the run added, in the shape a following `generate` takes as input.
 *
 * @see {@link RunToolCall}
 * @see {@link JsonValue}
 * @see {@link RunResult}
 */
export type ResponseMessage =
  | { role: "assistant"; content: string; toolCalls?: readonly RunToolCall[] }
  | { role: "tool"; toolCallId: string; toolName: string; content: string; failed?: boolean; toolInput?: Readonly<Record<string, JsonValue>> };

/**
 * The answer of a run, read directly. Built from the run record plus what the update stream
 * carried. `T` is the type of `output`; `JsonValue` when the output schema is a plain JSON Schema.
 *
 * @see {@link RunRecord}
 * @see {@link tool}
 * @see {@link AIErrorOptions}
 */
export interface RunResult<T = JsonValue> {
  /**
   * The record the result was built from.
   */
  readonly record: RunRecord;
  /**
   * The status of the run record. A run that waits for an approval is `running`; see
   * {@link RunResult.isPaused}.
   */
  readonly status: RunRecord["status"];
  /**
   * `true` when the run is `running` and waits for an approval (the record has `pendingApprovals`).
   */
  readonly isPaused: boolean;
  /**
   * The last assistant message that is not partial, or `""`.
   */
  readonly text: string;
  /**
   * The reasoning of the last assistant message that has any. `undefined` when the model returned
   * none.
   */
  readonly reasoningText: string | undefined;
  /**
   * Every tool call of the run, in order.
   */
  readonly toolCalls: readonly RunToolCall[];
  /**
   * The result of every tool call, in order.
   */
  readonly toolResults: readonly RunToolResult[];
  /**
   * The total over every model span, follow-up and repair calls included.
   */
  readonly usage: RunUsage;
  /**
   * The finish reason of the last step, when the provider reported one.
   */
  readonly finishReason: FinishReason | undefined;
  /**
   * The model calls of the run, each with the tool calls it caused.
   */
  readonly steps: readonly RunStep[];
  /**
   * The parsed final text when an output schema is set and the text is valid JSON; otherwise
   * `undefined`.
   */
  readonly output: T | undefined;
  /**
   * The tool calls that wait for a person. `undefined` when none wait.
   */
  readonly pendingApprovals: RunRecord["pendingApprovals"];
  /**
   * Why the run failed. `undefined` unless the status is `failed`.
   */
  readonly failureReason: RunRecord["failureReason"];
  /**
   * Why the run failed, with `docsUrl` and a link back to this result. `undefined` unless the
   * status is `failed`.
   */
  readonly error: AIError | undefined;
  /**
   * Why the loop ended. `undefined` on failed and cancelled runs.
   */
  readonly stoppedBy: StoppedBy | undefined;
  /**
   * The warning codes of the run: the steps' codes in step order, then the run's own, without
   * duplicates.
   */
  readonly warnings: readonly string[];
  /**
   * The assistant and tool messages the run added, in order. Pass them after the earlier messages
   * to continue the conversation. Tool messages keep the call's `toolInput`; a result built from a
   * stored record has `{}`.
   */
  readonly responseMessages: readonly ResponseMessage[];
  /**
   * What the provider said about the last step's response. `undefined` on a result built from a
   * stored record. Never part of the record.
   */
  readonly response: ModelResponseMetadata | undefined;
  /**
   * What the last model turn returned beyond the typed result. Never part of the record.
   */
  readonly providerMetadata: ProviderMetadata | undefined;
  /**
   * Throws {@link RunResult.error} when the run failed; does nothing otherwise.
   */
  throwIfFailed(): void;
}

/**
 * What the update stream knows that the record does not.
 *
 * @see {@link JsonValue}
 * @see {@link tool}
 * @see {@link toRunResult}
 */
export interface RunResultExtras {
  /**
   * Tool call inputs by call id. Without an entry the input is `{}`.
   */
  toolInputs?: ReadonlyMap<string, Record<string, JsonValue>>;
  /**
   * Raw tool results by call id. Without an entry a result has no `value`.
   */
  toolValues?: ReadonlyMap<string, JsonValue>;
  /**
   * `true` when the run had an output schema, so `output` is parsed. Defaults to `false`.
   */
  hasOutputSchema?: boolean;
  /**
   * The key of the wrapper object `output` unwraps (`elements` for an array, `result` for a
   * choice). Defaults to none.
   */
  outputKey?: "elements" | "result";
  /**
   * Changes the parsed answer before `output` unwraps it (strict output removes the `null` it asked
   * for). Defaults to none.
   */
  outputTransform?: (parsed: JsonValue) => JsonValue;
  /**
   * What the last model turn returned beyond the typed result. Defaults to `undefined`.
   */
  providerMetadata?: ProviderMetadata;
  /**
   * The provider responses of the last steps, in order. Defaults to none.
   */
  responses?: readonly (ModelResponseMetadata | undefined)[];
  /**
   * The provider usage objects of the last steps, in order, when `shouldIncludeRawUsage` was on.
   * Defaults to none.
   */
  rawUsages?: readonly (Record<string, JsonValue> | undefined)[];
}

/**
 * Builds a {@link RunResult} from a run record. The getters are computed once, on first read.
 *
 * @param record The record of a terminal or paused run.
 * @param extras Tool inputs, whether an output schema was set, and the last turn's provider
 * metadata. Defaults to none.
 * @returns The result.
 *
 * @example
 * ```ts
 * import { schemaVersion, toRunResult, type RunRecord } from "@syncfusion/ai-contract";
 *
 * const record: RunRecord = {
 *   schemaVersion,
 *   id: "run-42",
 *   runner: { id: "sample-runner", kind: "syncfusion-runner" },
 *   startedAt: "2026-11-16T00:00:00.000Z",
 *   status: "completed",
 *   messages: [{ role: "assistant", text: "Order found." }],
 *   spans: [],
 * };
 * const result = toRunResult(record);
 * console.log(`Status: ${result.status}, paused: ${result.isPaused}`);
 * console.log(`Text: ${result.text}`);
 * ```
 * @see {@link RunRecord}
 * @see {@link RunResultExtras}
 */
export function toRunResult(record: RunRecord, extras: RunResultExtras = {}): RunResult {
  const cache: { steps?: RunStep[]; usage?: RunUsage; calls?: RunToolCall[]; results?: RunToolResult[]; output?: { value: JsonValue | undefined }; warnings?: string[]; messages?: ResponseMessage[] } = {};
  const steps = () => (cache.steps ??= getRunSteps(record, extras.toolInputs, extras.toolValues, extras.responses, extras.rawUsages));
  const assistants = record.messages.filter((m) => m.role === "assistant" && m.partial !== true);
  let error: { value: AIError | undefined } | undefined;
  const text = [...assistants].reverse().find((m) => m.text)?.text ?? "";
  const isPaused = record.status === "running" && (record.pendingApprovals?.length ?? 0) > 0;
  const result: RunResult = {
    record,
    status: record.status,
    isPaused,
    text,
    reasoningText: [...assistants].reverse().find((m) => m.reasoning)?.reasoning,
    get toolCalls() {
      return (cache.calls ??= record.messages.filter((m) => m.role === "tool").map((m) => ({ toolCallId: m.toolCallId ?? "", toolName: m.toolName ?? "", input: extras.toolInputs?.get(m.toolCallId ?? "") ?? {} })));
    },
    get toolResults() {
      return (cache.results ??= record.messages.filter((m) => m.role === "tool").map((m) => ({ toolCallId: m.toolCallId ?? "", toolName: m.toolName ?? "", output: m.text ?? "", ...(extras.toolValues?.has(m.toolCallId ?? "") ? { value: extras.toolValues.get(m.toolCallId ?? "")! } : {}), failed: m.failed === true })));
    },
    get usage() {
      return (cache.usage ??= getRunUsage(record));
    },
    get finishReason() {
      return [...steps()].reverse().find((s) => s.finishReason)?.finishReason;
    },
    get steps() {
      return steps();
    },
    get output() {
      if (!cache.output) {
        let value: JsonValue | undefined;
        if (extras.hasOutputSchema && text) {
          try {
            const raw = JSON.parse(text) as JsonValue;
            const parsed = extras.outputTransform ? extras.outputTransform(raw) : raw;
            const key = extras.outputKey;
            value = key && typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed[key] : parsed;
          } catch {
            value = undefined;
          }
        }
        cache.output = { value };
      }
      return cache.output.value;
    },
    pendingApprovals: record.pendingApprovals,
    failureReason: record.failureReason,
    get error() {
      if (!error) {
        const e = record.status === "failed" ? record.error : undefined;
        error = {
          value: e && new AIError(e.message, { code: e.code as AIErrorCode, ...(e.statusCode !== undefined ? { statusCode: e.statusCode } : {}), isRetryable: e.retryable === true, result }),
        };
      }
      return error.value;
    },
    get warnings() {
      return (cache.warnings ??= [...new Set([...steps().flatMap((s) => s.warnings), ...parseWarningCodes(record.attributes?.["sf.ai.warning"])])]);
    },
    stoppedBy: stoppedByOf(record, isPaused),
    get responseMessages() {
      return (cache.messages ??= steps().flatMap((step): ResponseMessage[] => [
        { role: "assistant", content: step.text, ...(step.toolCalls.length > 0 ? { toolCalls: step.toolCalls } : {}) },
        ...step.toolResults.map((r, i): ResponseMessage => ({ role: "tool", toolCallId: r.toolCallId, toolName: r.toolName, content: r.output, ...(r.failed ? { failed: true } : {}), toolInput: step.toolCalls[i]!.input })),
      ]));
    },
    get response() {
      return steps().at(-1)?.response;
    },
    providerMetadata: extras.providerMetadata,
    throwIfFailed: throwIfFailedResult,
  };
  return result;
}

// The attribute is written only for "stop-condition"; the other two values follow from the status.
function stoppedByOf(record: RunRecord, isPaused: boolean): StoppedBy | undefined {
  if (isPaused) return "approval";
  if (record.status !== "completed") return undefined;
  return record.attributes?.["sf.ai.stopped_by"] === "stop-condition" ? "stop-condition" : "model";
}

// One shared function, so two results of the same run stay deep-equal.
function throwIfFailedResult(this: RunResult): void {
  const e = this.error;
  if (e) throw e;
}
