/** Turns caller and stored messages into runner messages. */
import type { RunnerMessage } from "./runner-message.js";

/**
 * Caller messages carry their text in `content`; stored history (`strict` false) carries it in
 * `text`.
 *
 * @internal
 */
export function normalizeInputMessage(m: Parameters<typeof normalizeMessage>[0]): RunnerMessage {
  return normalizeMessage(m, false);
}

/** @internal */
export function normalizeMessage(m: unknown, strict: boolean): RunnerMessage {
  if (!m || typeof m !== "object") {
    return { role: "user", text: String(m ?? "") };
  }
  const msg = m as RunnerMessage & { content?: unknown };
  if (strict && "text" in msg) {
    throw new TypeError("A message takes its text in `content`; `text` is not accepted.");
  }
  if ((msg.role as string) === "system") {
    throw new TypeError("A run takes no system messages; pass `instructions` instead.");
  }
  const role = msg.role === "assistant" || msg.role === "tool" ? msg.role : "user";
  const text = msg.text !== undefined ? msg.text : typeof msg.content === "string" ? msg.content : "";
  return {
    role,
    ...(text !== undefined && text !== null ? { text: String(text) } : {}),
    ...(msg.toolCallId ? { toolCallId: msg.toolCallId } : {}),
    ...(msg.toolName ? { toolName: msg.toolName } : {}),
    ...(msg.failed ? { failed: true } : {}),
    ...(msg.partial ? { partial: true } : {}),
    ...(msg.reasoning ? { reasoning: msg.reasoning } : {}),
    ...(Array.isArray(msg.citations) && msg.citations.length ? { citations: msg.citations } : {}),
    ...(msg.toolInput !== undefined ? { toolInput: msg.toolInput } : {}),
  };
}
