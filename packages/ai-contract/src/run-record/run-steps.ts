import type { JsonValue } from "../canonical/json-value.js";
import type { FinishReason } from "../model/finish-reason.js";
import type { ModelResponseMetadata } from "../model/model-response-metadata.js";
import type { RunRecord } from "./run-record.js";
import type { RunSpan } from "./run-span.js";

/**
 * A tool call a step made. `input` is `{}` when the record does not hold the input (a record loaded
 * from storage).
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link ResponseMessage}
 */
export interface RunToolCall {
  /**
   * The id of the call.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
  /**
   * The input of the call.
   */
  readonly input: Readonly<Record<string, JsonValue>>;
}

/**
 * What a tool call returned.
 *
 * @see {@link tool}
 * @see {@link JsonValue}
 * @see {@link RunResult}
 */
export interface RunToolResult {
  /**
   * The id of the call this result answers.
   */
  readonly toolCallId: string;
  /**
   * The name of the tool.
   */
  readonly toolName: string;
  /**
   * What the tool returned, as text; the error text when it failed.
   */
  readonly output: string;
  /**
   * The raw JSON result when the handler returned a value that is not a string. Not stored: absent
   * on a result built from a record.
   */
  readonly value?: JsonValue;
  /**
   * `true` when the tool failed.
   */
  readonly failed: boolean;
}

/**
 * Tokens used, summed over model calls. The breakdown fields are present only when a call reported
 * them.
 *
 * @see {@link JsonValue}
 * @see {@link FinishStepEvent}
 * @see {@link FinishEvent}
 */
export interface RunUsage {
  /**
   * The input tokens, cached tokens included.
   */
  inputTokens: number;
  /**
   * The output tokens, reasoning tokens included.
   */
  outputTokens: number;
  /**
   * The input and output tokens together.
   */
  totalTokens: number;
  /**
   * The part of the input read from the provider's cache. Absent when no call reported it.
   */
  cachedInputTokens?: number;
  /**
   * The part of the input written to the provider's cache. Absent when no call reported it.
   */
  cacheWriteInputTokens?: number;
  /**
   * The part of the output spent on reasoning. Absent when no call reported it.
   */
  reasoningTokens?: number;
  /**
   * The provider's usage object as sent. Set on a step only when `shouldIncludeRawUsage` is on;
   * never on `RunResult.usage`, and never persisted.
   */
  raw?: Record<string, JsonValue>;
}

/**
 * One model call of the tool loop, with the tool calls it caused.
 *
 * @see {@link tool}
 * @see {@link RunToolCall}
 * @see {@link FinishStepEvent}
 */
export interface RunStep {
  /**
   * 0-based, continuing across a pause and resume.
   */
  index: number;
  /**
   * The assistant text of the step, or `""` when it wrote none.
   */
  text: string;
  /**
   * The tool calls the step made.
   */
  toolCalls: readonly RunToolCall[];
  /**
   * The results of those calls.
   */
  toolResults: readonly RunToolResult[];
  /**
   * Why the model call stopped. Absent when the provider did not report it.
   */
  finishReason?: FinishReason;
  /**
   * The tokens the step's model call used.
   */
  usage: RunUsage;
  /**
   * The provider of the model call. Absent when the span has none.
   */
  provider?: string;
  /**
   * The model id of the call. Absent when the span has none.
   */
  modelId?: string;
  /**
   * The warning codes of the step's model span and tool spans, sorted, without duplicates. Empty
   * when there are none.
   */
  warnings: readonly string[];
  /**
   * What the provider said about the step's response. Not stored: absent on a result built from a
   * record, and on steps before a pause.
   */
  response?: ModelResponseMetadata;
}

const PURPOSE = "sf.ai.purpose";

const WARNING = "sf.ai.warning";

/**
 * The codes of a `sf.ai.warning` attribute value.
 *
 * @param value The attribute value, a comma-joined list; anything else gives no codes.
 * @returns The codes, in the order written.
 * @see {@link RunToolCall}
 */
export function parseWarningCodes(value: string | undefined): string[] {
  return typeof value === "string" ? value.split(",").filter((code) => code.length > 0) : [];
}

function addUsage(total: RunUsage, counts: RunSpan["tokenCounts"]): void {
  if (!counts) return;
  total.inputTokens += counts.input ?? 0;
  total.outputTokens += counts.output ?? 0;
  total.totalTokens += (counts.input ?? 0) + (counts.output ?? 0);
  if (counts.cachedInput !== undefined) total.cachedInputTokens = (total.cachedInputTokens ?? 0) + counts.cachedInput;
  if (counts.cacheWriteInput !== undefined) total.cacheWriteInputTokens = (total.cacheWriteInputTokens ?? 0) + counts.cacheWriteInput;
  if (counts.reasoningOutput !== undefined) total.reasoningTokens = (total.reasoningTokens ?? 0) + counts.reasoningOutput;
}

type StepSpans = { span: RunSpan; usage: RunUsage; toolCount: number; warnings: Set<string> };

function collectSteps(spans: RunRecord["spans"]): StepSpans[] {
  const steps: StepSpans[] = [];
  for (const span of spans) {
    if (span.kind === "model" && span.attributes?.[PURPOSE] === undefined) {
      const usage: RunUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
      addUsage(usage, span.tokenCounts);
      steps.push({ span, usage, toolCount: 0, warnings: new Set(parseWarningCodes(span.attributes?.[WARNING])) });
    } else if (span.kind === "tool" && steps.length > 0) {
      const last = steps[steps.length - 1]!;
      last.toolCount += 1;
      for (const code of parseWarningCodes(span.attributes?.[WARNING])) last.warnings.add(code);
    }
  }
  return steps;
}

function toolResultOf(message: RunRecord["messages"][number], id: string, toolValues?: ReadonlyMap<string, JsonValue>): RunToolResult {
  return { toolCallId: id, toolName: message.toolName ?? "", output: message.text ?? "", ...(toolValues?.has(id) ? { value: toolValues.get(id)! } : {}), failed: message.failed === true };
}

/**
 * The tokens of every model span of the record, follow-up and repair calls included, because they
 * are billed.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { getRunUsage } from "@syncfusion/ai-contract";
 *
 * const tokenCounts = { input: 12, output: 3 };
 * const model = { complete: async () => ({ text: "Rome.", tokenCounts }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * console.log(getRunUsage(record));
 * // { inputTokens: 12, outputTokens: 3, totalTokens: 15 }
 * ```
 *
 * @param record The run record, or anything that has its `spans`.
 * @returns The summed usage.
 * @see {@link RunRecord}
 * @see {@link RunUsage}
 */
export function getRunUsage(record: Pick<RunRecord, "spans">): RunUsage {
  const total: RunUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  for (const span of record.spans) if (span.kind === "model") addUsage(total, span.tokenCounts);
  return total;
}

/**
 * The steps of a run, derived from its spans and messages. A step is a model span without
 * `sf.ai.purpose`. Its tool
 * calls are the tool spans up to the next step.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { getRunSteps } from "@syncfusion/ai-contract";
 *
 * const tokenCounts = { input: 12, output: 3 };
 * const model = { complete: async () => ({ text: "Rome.", tokenCounts }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const steps = getRunSteps(record);
 * console.log(steps.length, steps[0].text); // 1 Rome.
 * ```
 *
 * @param record The run record, or anything that has its `spans` and `messages`.
 * @param toolInputs Tool call inputs by call id. The record does not store them; without them each
 * input is `{}`.
 * @param toolValues Raw tool results by call id. The record does not store them; without them a
 * result has no `value`.
 * @param responses The provider responses of the last steps, in order: the last entry belongs to
 * the last step, and earlier steps have none.
 * @param rawUsages The provider usage objects of the last steps, in order, when
 * `shouldIncludeRawUsage` was on.
 * @returns The steps in order; empty when the record has no model span.
 * @see {@link RunRecord}
 * @see {@link JsonValue}
 */
export function getRunSteps(
  record: Pick<RunRecord, "spans" | "messages">,
  toolInputs?: ReadonlyMap<string, Record<string, JsonValue>>,
  toolValues?: ReadonlyMap<string, JsonValue>,
  responses?: readonly (ModelResponseMetadata | undefined)[],
  rawUsages?: readonly (Record<string, JsonValue> | undefined)[],
): RunStep[] {
  const steps = collectSteps(record.spans);
  if (steps.length === 0) return [];
  const ends: number[] = [];
  let running = 0;
  for (const step of steps) ends.push((running += step.toolCount));
  const stepOf = (toolMessagesSeen: number): number => {
    const found = ends.findIndex((end) => end > toolMessagesSeen);
    return found === -1 ? steps.length - 1 : found;
  };
  const texts: string[] = steps.map(() => "");
  const calls: RunToolCall[][] = steps.map(() => []);
  const results: RunToolResult[][] = steps.map(() => []);
  let seen = 0;
  for (const message of record.messages) {
    if (message.role === "tool") {
      const index = stepOf(seen);
      const id = message.toolCallId ?? "";
      calls[index]!.push({ toolCallId: id, toolName: message.toolName ?? "", input: toolInputs?.get(id) ?? {} });
      results[index]!.push(toolResultOf(message, id, toolValues));
      seen += 1;
    } else if (message.role === "assistant" && message.partial !== true && message.text) {
      const index = stepOf(seen);
      texts[index] = message.text;
    }
  }
  const firstResponse = steps.length - (responses?.length ?? 0);
  const firstRaw = steps.length - (rawUsages?.length ?? 0);
  for (const [index, step] of steps.entries()) {
    const raw = rawUsages?.[index - firstRaw];
    if (raw) step.usage = { ...step.usage, raw };
  }
  return steps.map((step, index) => ({
    index,
    text: texts[index]!,
    toolCalls: calls[index]!,
    toolResults: results[index]!,
    ...(step.span.finishReason ? { finishReason: step.span.finishReason } : {}),
    usage: step.usage,
    ...(step.span.provider ? { provider: step.span.provider } : {}),
    ...(step.span.modelId ? { modelId: step.span.modelId } : {}),
    warnings: [...step.warnings].sort(),
    ...(responses?.[index - firstResponse] ? { response: responses[index - firstResponse]! } : {}),
  }));
}
