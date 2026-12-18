import type { ToolCall } from "@syncfusion/ai-contract";
import type { StreamedTurn, PartialCall, StreamSink, StreamFailures } from "./stream-types.js";

/**
 * Adds up the pieces of one streamed answer.
 *
 * @internal
 */
export class Assembler {
  readonly turn: StreamedTurn = { text: "", reasoning: "", toolCalls: [] };
  readonly #partial = new Map<number, PartialCall>();
  #inputTokens: number | undefined;
  #outputTokens: number | undefined;
  #cached: number | undefined;
  #cacheWrite: number | undefined;
  #reasoning: number | undefined;
  #wholeCalls = 0;

  constructor(
    private readonly sink: StreamSink,
    private readonly fail: StreamFailures,
  ) {}

  text(delta: string | null | undefined) {
    if (typeof delta !== "string" || delta.length === 0) return;
    this.turn.text += delta;
    this.sink.onText(delta);
  }

  reasoning(delta: string | null | undefined) {
    if (typeof delta !== "string" || delta.length === 0) return;
    this.turn.reasoning += delta;
    this.sink.onReasoning?.(delta);
  }

  /**
   * Starts or extends the call at `index`; the arguments arrive as fragments of one JSON text.
   */
  fragment(index: number, update: { id?: string; name?: string; args?: string }) {
    const call = this.#partial.get(index) ?? { args: "" };
    if (update.id) call.id = update.id;
    if (update.name) call.name = update.name;
    if (update.args) call.args += update.args;
    this.#partial.set(index, call);
    if (!call.isStarted && call.id && call.name) {
      call.isStarted = true;
      this.sink.onToolInputStart?.(call.id, call.name);
      if (call.args) this.sink.onToolInputDelta?.(call.id, call.args);
    } else if (call.isStarted && update.args) {
      this.sink.onToolInputDelta?.(call.id as string, update.args);
    }
  }

  /**
   * A call whose arguments came whole. Its id is `<prefix><n>` when the provider sends none.
   */
  whole(prefix: string, id: string | undefined, name: string | undefined, input: ToolCall["input"]) {
    this.#wholeCalls += 1;
    const call: PartialCall = { args: "", input, id: id ?? `${prefix}${this.#wholeCalls}` };
    if (name) call.name = name;
    this.#partial.set(1_000_000 + this.#wholeCalls, call);
  }

  /**
   * `input` and `output` are the provider's totals; the breakdown is kept when the provider reports
   * it.
   */
  usage(input: number | undefined, output: number | undefined, detail: { cached?: number; cacheWrite?: number; reasoning?: number } = {}) {
    if (input !== undefined) this.#inputTokens = input;
    if (output !== undefined) this.#outputTokens = output;
    if (detail.cached !== undefined) this.#cached = detail.cached;
    if (detail.cacheWrite !== undefined) this.#cacheWrite = detail.cacheWrite;
    if (detail.reasoning !== undefined) this.#reasoning = detail.reasoning;
  }

  finish(): StreamedTurn {
    const ordered = [...this.#partial.entries()].sort((a, b) => a[0] - b[0]);
    ordered.forEach(([, call], i) => {
      if (call.isStarted) this.sink.onToolInputEnd?.(call.id as string);
      let input = call.input;
      if (input === undefined) {
        if (call.args.trim() === "") {
          input = {};
        } else {
          try {
            input = JSON.parse(call.args) as ToolCall["input"];
          } catch {
            throw this.fail.malformed(`the stream ended inside the arguments of tool call ${call.name ?? i + 1}`);
          }
        }
      }
      this.turn.toolCalls.push({ id: call.id ?? "", name: call.name ?? "tool", input });
    });
    if (this.#inputTokens !== undefined || this.#outputTokens !== undefined) {
      this.turn.tokenCounts = {
        input: this.#inputTokens ?? 0,
        output: this.#outputTokens ?? 0,
        ...(this.#cached !== undefined ? { cachedInput: this.#cached } : {}),
        ...(this.#cacheWrite !== undefined ? { cacheWriteInput: this.#cacheWrite } : {}),
        ...(this.#reasoning !== undefined ? { reasoningOutput: this.#reasoning } : {}),
      };
    }
    return this.turn;
  }
}
