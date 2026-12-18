import { Assembler } from "./assembler.js";
import type { EventStreamFrame } from "./event-stream-parser.js";
import { EventStreamParser } from "./event-stream-parser.js";
import { NdjsonParser } from "./ndjson-parser.js";
import type { EventReader } from "./readers.js";
import { readAnthropicEvent, readGeminiEvent, readOpenAiEvent, readBedrockFrame, readOllamaLine } from "./readers.js";
import { SseParser } from "./sse-parser.js";
import type { StreamKind, StreamSink, StreamFailures, StreamedTurn } from "./stream-types.js";

/**
 * The media types a streamed answer of each kind arrives as. Any other type means the server
 * answered with a whole JSON body.
 *
 * @see {@link ProviderTokenRecord}
 */
export function isStreamedContentType(kind: StreamKind, contentType: string | null): boolean {
  const type = (contentType ?? "").toLowerCase();
  if (kind === "bedrock") return type.includes("eventstream");
  if (kind === "ollama") return type.includes("ndjson") || type.includes("jsonl") || type.includes("x-json-stream");
  return type.includes("event-stream");
}

/**
 * Reads a streamed provider answer to its end, calling the sink for every text and reasoning piece
 * as it arrives.
 * Stops at once when `signal` aborts, and always closes the HTTP stream.
 *
 * @see {@link ProviderTokenRecord}
 */
export async function readProviderStream(
  kind: StreamKind,
  body: ReadableStream<Uint8Array> | null,
  sink: StreamSink,
  fail: StreamFailures,
  signal?: AbortSignal,
  onActivity?: () => void,
): Promise<StreamedTurn> {
  if (!body) throw fail.malformed("the response has no body to stream");
  const asm = new Assembler(sink, fail);
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const sse = new SseParser();
  const ndjson = new NdjsonParser();
  const frames = new EventStreamParser();
  const readSse: EventReader = kind === "anthropic" ? readAnthropicEvent(fail) : kind === "gemini" ? readGeminiEvent(fail) : readOpenAiEvent(fail);
  const feed = (bytes: Uint8Array | undefined) => {
    if (kind === "bedrock") {
      if (!bytes) return;
      let found: EventStreamFrame[];
      try {
        found = frames.push(bytes);
      } catch (thrown) {
        throw fail.malformed(thrown instanceof Error ? thrown.message : "an event-stream frame is broken");
      }
      for (const frame of found) readBedrockFrame(asm, fail, frame, decoder);
      return;
    }
    const text = bytes ? decoder.decode(bytes, { stream: true }) : decoder.decode();
    if (kind === "ollama") {
      for (const line of bytes ? ndjson.push(text) : [...ndjson.push(text), ...ndjson.end()]) readOllamaLine(asm, fail, line);
    } else {
      for (const event of bytes ? sse.push(text) : [...sse.push(text), ...sse.end()]) readSse(asm, event);
    }
  };
  const closeNow = () => {
    reader.cancel().catch(() => undefined);
  };
  signal?.addEventListener("abort", closeNow, { once: true });
  try {
    for (;;) {
      if (signal?.aborted) throw new DOMException("The model stream was aborted.", "AbortError");
      const { done, value } = await reader.read();
      if (done) break;
      onActivity?.();
      feed(value);
    }
    if (signal?.aborted) throw new DOMException("The model stream was aborted.", "AbortError");
    feed(undefined);
    if (kind === "bedrock" && frames.pending > 0) throw fail.malformed("the stream ended inside an event-stream frame");
    return asm.finish();
  } finally {
    signal?.removeEventListener("abort", closeNow);
    reader.cancel().catch(() => undefined);
  }
}
