import { toRunResult } from "@syncfusion/ai-contract";
import { AIError, filterResponseHeaders } from "@syncfusion/ai-contract";
import type { AIErrorCode } from "@syncfusion/ai-contract";
import type { FinishReason, JsonValue, ModelResponseMetadata, ProviderMetadata, RunEvent, RunRecord, RunResult, RunStep, RunToolCall, RunToolResult, RunUsage } from "@syncfusion/ai-contract";
import type { OutputShape } from "../structured-output/output-spec.js";
import { StructuredAttempt, type StructuredDeepPartial } from "../structured-output/structured-stream.js";
import type { RunUpdate } from "./run-updates.js";

const RECORD_EVENTS: ReadonlySet<string> = new Set(["run.completed", "run.failed", "run.cancelled", "run.paused"]);

function isObject(value: JsonValue | undefined): value is Record<string, JsonValue> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Any value a caller's function can throw.
 *
 * @see {@link RunStreamResult}
 */
export type ThrownValue = Error | string | number | boolean | object | null | undefined;

/**
 * What a settled run carries besides its result: the value an `instructions` function threw, and
 * the run's abort signal.
 *
 * @see {@link RunStreamResult}
 */
export interface SettleSource {
  /**
   * Returns the value an `instructions` function or hook threw, when one did.
   */
  thrown?: () => { value: ThrownValue } | undefined;
  /**
   * The abort signal of the run; its reason becomes the `cause` of the abort error.
   */
  signal?: AbortSignal;
  /**
   * `true` keeps `step.started` and `step.finished` out of the update view; they were switched on
   * only for `fullStream`.
   */
  shouldHideStepUpdates?: boolean;
}

/**
 * Returns the result, or throws for a cancelled run, a provider or limit failure, and an
 * `instructions` or step hook failure.
 * Other failed runs resolve with `result.error`.
 *
 * @param result The result of the run.
 * @param source The thrown value and the abort signal of the run.
 * @returns The same result.
 * @see {@link RunStreamResult}
 */
export function settleResult(result: RunResult, source: SettleSource = {}): RunResult {
  if (result.status === "cancelled") {
    const reason: ThrownValue = source.signal?.reason;
    const cancelled = new AIError("The run was cancelled.", { code: "runner.aborted", result, ...(reason === undefined ? {} : { cause: reason }) });
    cancelled.name = "AbortError";
    throw cancelled;
  }
  const error = result.error;
  if (!error) return result;
  if (error.code === "runner.instructions_failed" || error.code === "runner.step_hook_failed") {
    const held = source.thrown?.();
    throw held ? held.value : error;
  }
  if (error.code.startsWith("provider.") || result.failureReason === "timeout" || result.failureReason === "quota_exceeded") throw error;
  return result;
}

/**
 * What the model turns of one run returned that the record does not keep: the last provider
 * metadata, and each step's response.
 *
 * @see {@link RunStreamResult}
 */
export class TurnCapture {
  /**
   * The last turn's provider metadata.
   *
   * @see {@link RunStreamResult}
   */
  metadata: ProviderMetadata | undefined;
  /**
   * The provider response of each step, in order. Repair and follow-up turns are not steps and are
   * left out.
   *
   * @see {@link RunStreamResult}
   */
  readonly responses: (ModelResponseMetadata | undefined)[] = [];
  /**
   * The provider's usage object of each step, as sent. Filled only when `shouldIncludeRawUsage` is
   * on.
   *
   * @see {@link RunStreamResult}
   */
  readonly rawUsages: (Record<string, JsonValue> | undefined)[] = [];

  /**
   * @param shouldIncludeRawUsage `true` keeps each step's provider usage object. Defaults to
   * `false`.
   * @see {@link RunStreamResult}
   */
  constructor(
    /**
     * `true` keeps each step's provider usage object.
     */
    readonly shouldIncludeRawUsage = false,
  ) {}

  /**
   * Notes one finished model turn.
   *
   * @param metadata The turn's provider metadata.
   * @param response The turn's provider response.
   * @param isRepair `true` for a repair turn, which is not a step.
   * @see {@link RunStreamResult}
   */
  record(metadata: ProviderMetadata | undefined, response: ModelResponseMetadata | undefined, isRepair: boolean): void {
    this.metadata = metadata;
    if (isRepair) return;
    if (this.shouldIncludeRawUsage) {
      const usage = Object.values(metadata ?? {})[0]?.["usage"];
      this.rawUsages.push(isObject(usage) ? usage : undefined);
    }
    this.responses.push(response?.headers ? { ...response, headers: filterResponseHeaders(Object.entries(response.headers)) } : response);
  }
}

/**
 * Collects what a `RunResult` needs while a run's updates go by: tool inputs and the last record.
 *
 * @see {@link RunUpdate}
 */
export class RunResultCollector {
  readonly #inputs = new Map<string, Record<string, JsonValue>>();
  readonly #values = new Map<string, JsonValue>();
  #record: RunRecord | undefined;

  /**
   * Creates a new RunResultCollector.
   *
   * @param shape What the output spec needs the result to read.
   * @param capture What the model turns returned beyond the record.
   * @see {@link RunStreamResult}
   */
  constructor(
    private readonly shape: OutputShape,
    private readonly capture: TurnCapture,
  ) {}

  /**
   * Returns the observe.
   *
   * @param update The update.
   * @see {@link RunUpdate}
   */
  observe(update: RunUpdate): void {
    if (update.eventKind === "tool.call") {
      const payload = update.payload as { toolCallId?: string; input?: JsonValue };
      if (typeof payload.toolCallId === "string" && isObject(payload.input)) this.#inputs.set(payload.toolCallId, payload.input);
    } else if (update.eventKind === "tool.result") {
      const payload = update.payload as { toolCallId?: string; value?: JsonValue };
      if (typeof payload.toolCallId === "string" && payload.value !== undefined) this.#values.set(payload.toolCallId, payload.value);
    } else if (RECORD_EVENTS.has(update.eventKind)) {
      this.#record = (update.payload as { record: RunRecord }).record;
    }
  }

  /**
   * Returns the result.
   *
   * @returns The result.
   * @see {@link RunStreamResult}
   */
  result(): RunResult {
    if (!this.#record) throw new Error("The run ended without a run record.");
    const providerMetadata = this.capture.metadata;
    return toRunResult(this.#record, { toolInputs: this.#inputs, toolValues: this.#values, ...this.shape, responses: this.capture.responses, ...(this.capture.shouldIncludeRawUsage ? { rawUsages: this.capture.rawUsages } : {}), ...(providerMetadata ? { providerMetadata } : {}) });
  }
}

/**
 * Turns the updates of one run into the typed events of `fullStream`.
 *
 * @see {@link RunUpdate}
 */
export class RunEventBuilder {
  readonly #inputs = new Map<string, Record<string, JsonValue>>();
  #step: { index: number; text: string; calls: RunToolCall[]; results: RunToolResult[] } | undefined;

  /**
   * @param collector The collector that has seen every update before the one passed to
   * `RunEventBuilder.next`.
   * @see {@link RunStreamResult}
   */
  constructor(private readonly collector: RunResultCollector) {}

  /**
   * Returns the events one update gives.
   *
   * @param update The update, already observed by the collector.
   * @returns Zero or more events, in order.
   * @see {@link RunUpdate}
   */
  next(update: RunUpdate): RunEvent[] {
    const payload = update.payload as Record<string, JsonValue | undefined>;
    switch (update.eventKind) {
      case "run.started":
        return [{ type: "start" }];
      case "step.started": {
        const index = payload["stepIndex"] as number;
        this.#step = { index, text: "", calls: [], results: [] };
        return [{ type: "start-step", stepNumber: index }];
      }
      case "text.delta": {
        const events: RunEvent[] = [];
        if (typeof payload["reasoning"] === "string") events.push({ type: "reasoning-delta", text: payload["reasoning"] });
        if (typeof payload["text"] === "string" && payload["text"].length > 0) {
          if (this.#step) this.#step.text += payload["text"];
          events.push({ type: "text-delta", text: payload["text"] });
        }
        return events;
      }
      case "reasoning.delta":
        return typeof payload["text"] === "string" ? [{ type: "reasoning-delta", text: payload["text"] }] : [];
      case "tool.input.start":
        return [{ type: "tool-input-start", id: String(payload["id"]), toolName: String(payload["toolName"]) }];
      case "tool.input.delta":
        return [{ type: "tool-input-delta", id: String(payload["id"]), delta: String(payload["delta"]) }];
      case "tool.input.end":
        return [{ type: "tool-input-end", id: String(payload["id"]) }];
      case "tool.call": {
        const call: RunToolCall = { toolCallId: String(payload["toolCallId"]), toolName: String(payload["toolName"]), input: isObject(payload["input"]) ? payload["input"] : {} };
        this.#step?.calls.push(call);
        this.#inputs.set(call.toolCallId, call.input);
        return [{ type: "tool-call", toolCallId: call.toolCallId, toolName: call.toolName, input: call.input }];
      }
      case "approval.requested": {
        const toolCallId = String(payload["toolCallId"]);
        return [
          {
            type: "tool-approval-request",
            toolCallId,
            toolName: String(payload["toolName"]),
            input: this.#inputs.get(toolCallId) ?? {},
            ...(typeof payload["reasonText"] === "string" ? { reason: payload["reasonText"] } : {}),
          },
        ];
      }
      case "tool.result": {
        const toolCallId = String(payload["toolCallId"]);
        const toolName = String(payload["toolName"]);
        const output = typeof payload["text"] === "string" ? payload["text"] : "";
        this.#step?.results.push({
          toolCallId,
          toolName,
          output,
          ...(payload["value"] !== undefined ? { value: payload["value"] } : {}),
          failed: payload["failed"] === true,
        });
        const input = this.#inputs.get(toolCallId) ?? {};
        const failure = payload["error"];
        if (isObject(failure)) {
          return [{ type: "tool-error", toolCallId, toolName, input, error: new AIError(String(failure["message"]), { code: failure["code"] as AIErrorCode }) }];
        }
        if (payload["denied"] === true) return [{ type: "tool-output-denied", toolCallId, toolName }];
        return [{ type: "tool-result", toolCallId, toolName, input, output, ...(payload["failed"] === true ? { failed: true } : {}) }];
      }
      case "step.finished": {
        const open = this.#step;
        this.#step = undefined;
        const counts = (payload["usage"] ?? {}) as { input?: number; output?: number; cachedInput?: number; cacheWriteInput?: number; reasoningOutput?: number };
        const usage: RunUsage = {
          inputTokens: counts.input ?? 0,
          outputTokens: counts.output ?? 0,
          totalTokens: (counts.input ?? 0) + (counts.output ?? 0),
          ...(counts.cachedInput !== undefined ? { cachedInputTokens: counts.cachedInput } : {}),
          ...(counts.cacheWriteInput !== undefined ? { cacheWriteInputTokens: counts.cacheWriteInput } : {}),
          ...(counts.reasoningOutput !== undefined ? { reasoningTokens: counts.reasoningOutput } : {}),
        };
        const finishReason = payload["finishReason"] as FinishReason | undefined;
        const step: RunStep = {
          index: payload["stepIndex"] as number,
          text: open?.text ?? "",
          toolCalls: open?.calls ?? [],
          toolResults: open?.results ?? [],
          ...(finishReason ? { finishReason } : {}),
          usage,
          warnings: [],
        };
        return [{ type: "finish-step", step, finishReason, usage }];
      }
      case "run.completed":
      case "run.paused": {
        const result = this.collector.result();
        return [{ type: "finish", finishReason: result.finishReason, totalUsage: result.usage, stoppedBy: result.stoppedBy, result }];
      }
      case "run.cancelled":
        return [{ type: "abort" }];
      case "run.failed":
        return this.#failure(this.collector.result().error);
      default:
        return [];
    }
  }

  #failure(error: AIError | undefined): RunEvent[] {
    return error ? [{ type: "error", error }] : [];
  }
}

/**
 * What `SfRunner.stream` returns: the updates, the text alone, and the final result of one shared
 * run. `T` is the type of the final `output`; `JsonValue | undefined` when the output spec is not
 * typed.
 *
 * Use it when several consumers need the same run (text for a screen, the result for logging).
 * For one reader of the raw updates, `SfRunner.runStreaming` is simpler. `result` resolves when
 * the run ends or pauses for approval, with the final usage and finish reason. A cancelled run
 * rejects it with an `AbortError` (`runner.aborted`), and a provider or limit failure rejects it
 * with an `AIError`. If the run throws while streaming, every view and `result` fail with that
 * error. The run does not stop when you stop reading: abort the signal passed in the run context.
 *
 * @see {@link RunUpdate}
 * @see {@link SfRunner}
 */
export interface RunStreamResult<T = JsonValue | undefined> extends AsyncIterable<RunUpdate> {
  /**
   * The answer so far each time the parser reads more of it, for `Output.object` and
   * `Output.array`. Untrusted: a snapshot can change and can be missing fields. Ends without a
   * value for text, `choice` and `json`. Readable once; reading it starts the run.
   */
  readonly partialOutputStream: AsyncIterable<StructuredDeepPartial<T>>;
  /**
   * Each finished item of an array property of the answer, in completion order. Untrusted until
   * `output` resolves. Readable once; reading it starts the run.
   */
  readonly elementStream: AsyncIterable<JsonValue>;
  /**
   * The validated final value. Rejects with `structured.output_invalid` when the answer is invalid
   * after the repair turn, and with the run's failure otherwise; never resolves to a partial.
   * Resolves to `undefined` for a text run. Reading it starts the run.
   */
  readonly output: Promise<T>;
  /**
   * The typed events of the run, in order: `start`, steps, deltas, and one of `finish`, `abort` or
   * `error`. Readable once.
   */
  readonly fullStream: AsyncIterable<RunEvent>;
  /**
   * The text of the answer, piece by piece. Its concatenation equals `RunResult.text`. Readable
   * once.
   */
  readonly textStream: AsyncIterable<string>;
  /**
   * Completes with the result when the run ends or pauses. Reading it starts the run.
   */
  readonly result: Promise<RunResult>;
}

/**
 * An unbounded queue read by one consumer.
 */
class Queue<T> {
  readonly #items: T[] = [];
  #waiting: ((value: IteratorResult<T>) => void)[] = [];
  #failure: Error | undefined;
  #done = false;
  #taken = false;

  constructor(
    private readonly name: string,
    private readonly start: () => void,
  ) {}

  push(item: T): void {
    const waiter = this.#waiting.shift();
    if (waiter) waiter({ value: item, done: false });
    else this.#items.push(item);
  }

  end(failure?: Error): void {
    this.#done = true;
    this.#failure = failure;
    for (const waiter of this.#waiting.splice(0)) waiter({ value: undefined, done: true });
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    if (this.#taken) throw new TypeError(`The ${this.name} of a stream can be read only once.`);
    this.#taken = true;
    this.start();
    return {
      next: () => {
        if (this.#items.length > 0) return Promise.resolve({ value: this.#items.shift() as T, done: false });
        if (this.#done) return this.#failure ? Promise.reject(this.#failure) : Promise.resolve({ value: undefined, done: true });
        return new Promise<IteratorResult<T>>((resolve) => this.#waiting.push(resolve));
      },
    };
  }
}

/**
 * Wraps one run as a lazily started shared source. The run starts on first read of the updates,
 * `textStream` or `result`.
 * Shortcut: each view keeps an unbounded buffer, so a view that is never read holds every item
 * until the run ends.
 *
 * @param source The callback for source.
 * @param collector The collector.
 * @param settle The thrown value and abort signal that decide whether `result` rejects. Defaults to
 * none.
 * @param structured The array properties whose items are emitted as elements; set when the output
 * spec is an object or an array, so model text goes through the partial parser.
 * @see {@link RunUpdate}
 * @see {@link RunStreamResult}
 */
export function createRunStream<T = JsonValue | undefined>(
  source: () => AsyncIterable<RunUpdate>,
  collector: RunResultCollector,
  settle: SettleSource = {},
  structured?: { arrays: string[] },
): RunStreamResult<T> {
  let started = false;
  let attempt = structured ? new StructuredAttempt(1, structured.arrays) : undefined;
  let modelClosed = false;
  let resolveOutput!: (value: T) => void;
  let rejectOutput!: (reason: Error) => void;
  const output = new Promise<T>((resolve, reject) => {
    resolveOutput = resolve;
    rejectOutput = reject;
  });
  // A caller that never awaits `output` must not see an unhandled rejection.
  output.catch(() => undefined);
  let resolveResult!: (value: RunResult) => void;
  let rejectResult!: (reason: Error) => void;
  const result = new Promise<RunResult>((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });
  // A caller that reads only the views must not see an unhandled rejection from `result`.
  result.catch(() => undefined);
  const start = () => {
    if (started) return;
    started = true;
    void (async () => {
      try {
        for await (const update of source()) {
          collector.observe(update);
          for (const event of events.next(update)) full.push(event);
          if (!(settle.shouldHideStepUpdates && (update.eventKind.startsWith("step.") || update.eventKind.startsWith("tool.input.")))) updates.push(update);
          if (update.eventKind === "text.delta") {
            const text = (update.payload as { text?: string }).text;
            if (typeof text === "string" && text.length > 0) texts.push(text);
          }
          if (attempt && structured) {
            if (update.eventKind === "span.recorded" && (update.payload["span"] as { kind?: string } | undefined)?.kind === "model") modelClosed = true;
            else if (update.eventKind === "text.delta" && typeof update.payload["text"] === "string") {
              if (modelClosed) {
                attempt = new StructuredAttempt(attempt.attempt + 1, structured.arrays);
                modelClosed = false;
              }
              for (const step of attempt.push(update.payload["text"])) {
                if (step.kind === "element") {
                  full.push({ type: "element", attempt: step.attempt, afterChunk: step.afterChunk, path: step.path, index: step.index, value: step.value });
                  elements.push(step.value);
                } else if (step.kind === "partial") {
                  full.push({ type: "partial-output", attempt: step.attempt, afterChunk: step.afterChunk, value: step.value as JsonValue, completePaths: step.completePaths });
                  partials.push(step.value as StructuredDeepPartial<T>);
                }
              }
            }
          }
        }
        updates.end();
        texts.end();
        full.end();
        partials.end();
        elements.end();
        try {
          const settled = settleResult(collector.result(), settle);
          resolveResult(settled);
          if (settled.error) rejectOutput(settled.error);
          else resolveOutput(settled.output as T);
        } catch (rejection) {
          rejectResult(rejection as Error);
          rejectOutput(rejection as Error);
        }
      } catch (thrown) {
        const failure = thrown instanceof Error ? thrown : new Error(String(thrown));
        updates.end(failure);
        texts.end(failure);
        full.end(failure);
        partials.end(failure);
        elements.end(failure);
        rejectResult(failure);
        rejectOutput(failure);
      }
    })();
  };
  const updates = new Queue<RunUpdate>("updates", start);
  const texts = new Queue<string>("textStream", start);
  const full = new Queue<RunEvent>("fullStream", start);
  const partials = new Queue<StructuredDeepPartial<T>>("partialOutputStream", start);
  const elements = new Queue<JsonValue>("elementStream", start);
  const events = new RunEventBuilder(collector);
  return {
    get partialOutputStream() {
      return partials;
    },
    get elementStream() {
      return elements;
    },
    get output() {
      start();
      return output;
    },
    [Symbol.asyncIterator]: () => updates[Symbol.asyncIterator](),
    get fullStream() {
      return full;
    },
    get textStream() {
      return texts;
    },
    get result() {
      start();
      return result;
    },
  };
}
