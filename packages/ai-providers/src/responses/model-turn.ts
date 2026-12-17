import type { ModelTurn, ModelRequest, ModelStreamHandler } from "@syncfusion/ai-contract";
import { AIError, redactCredentials } from "@syncfusion/ai-contract";
import { createHttpError } from "../errors/http-errors.js";
import { isStreamedContentType, readProviderStream } from "../streaming/read-provider-stream.js";
import type { StreamKind, StreamedTurn, StreamFailures } from "../streaming/stream-types.js";
import { finishFieldsOf } from "./chat-completions.js";

export const STREAM_TOOL_ID_PREFIX: Record<StreamKind, string> = {
  openai: "call-",
  azure: "call-",
  "foundry-local": "call-",
  ollama: "call-",
  anthropic: "toolu_",
  gemini: "gemini-call-",
  bedrock: "tooluse-",
};

/**
 * Turns a streamed answer into the turn `complete` returns for the same answer.
 *
 * @internal
 */
export function toModelTurn(kind: StreamKind, streamed: StreamedTurn): ModelTurn {
  const toolCalls = streamed.toolCalls.map((call, i) => ({ id: call.id || `${STREAM_TOOL_ID_PREFIX[kind]}${i + 1}`, name: call.name, input: call.input }));
  const base = {
    ...(toolCalls.length > 0 ? { toolCalls } : {}),
    ...(streamed.tokenCounts ? { tokenCounts: streamed.tokenCounts } : {}),
    ...(streamed.reasoning ? { reasoning: streamed.reasoning } : {}),
  };
  const finishFields = finishFieldsOf(streamed.finishReason, toolCalls.length > 0);
  if (kind === "anthropic" || kind === "gemini" || kind === "bedrock") return { text: streamed.text, ...base, ...finishFields };
  const refusal = streamed.refusal ?? null;
  const isFiltered = finishFields.finishReason === "content_filter" || refusal !== null;
  return {
    text: streamed.text || refusal || "",
    ...base,
    ...(isFiltered ? { fail: "policy_blocked" as const } : {}),
    ...(streamed.systemFingerprint ? { systemFingerprint: streamed.systemFingerprint } : {}),
    ...(streamed.model ? { resolvedModel: streamed.model } : {}),
    ...finishFields,
  };
}

/**
 * Reads a successful provider answer for a streaming call. A server that answers with a whole JSON
 * body instead of a
 * stream (a gateway that does not stream) is read as `complete` reads it, and its text is sent as
 * one piece.
 *
 * @internal
 */
export async function readStreamingAnswer<T extends { text: string }, D>(
  kind: StreamKind,
  label: string,
  res: Response,
  req: ModelRequest,
  handlers: ModelStreamHandler,
  credentials: ReadonlyArray<string | null | undefined>,
  parseWhole: (data: D) => T,
): Promise<T | ModelTurn> {
  if (!isStreamedContentType(kind, res.headers.get("content-type"))) {
    const turn = parseWhole((await res.json()) as D);
    if (turn.text) handlers.onText(turn.text);
    return turn;
  }
  const failures: StreamFailures = {
    providerError: (status, detail) => createHttpError(label, status, detail, credentials),
    malformed: (detail) =>
      new AIError(`${label} sent a stream that could not be read: ${redactCredentials(detail, credentials)}`, { code: "provider.stream_malformed" }),
  };
  const sink = {
    onText: handlers.onText,
    ...(handlers.onReasoning ? { onReasoning: handlers.onReasoning } : {}),
    ...(handlers.onToolInputStart ? { onToolInputStart: handlers.onToolInputStart } : {}),
    ...(handlers.onToolInputDelta ? { onToolInputDelta: handlers.onToolInputDelta } : {}),
    ...(handlers.onToolInputEnd ? { onToolInputEnd: handlers.onToolInputEnd } : {}),
  };
  return toModelTurn(kind, await readProviderStream(kind, res.body, sink, failures, req.abortSignal, req.onActivity));
}
