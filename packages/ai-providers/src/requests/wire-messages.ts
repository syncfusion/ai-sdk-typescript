import type { ModelMessage, ModelRequest, JsonValue, ModelToolDeclaration } from "@syncfusion/ai-contract";

export interface WireToolCall {
  id?: string;
  name?: string;
  arguments?: unknown;
  input?: unknown;
  function?: { name?: string; arguments?: unknown };
}

/**
 * A chat message in the OpenAI chat-completions request format.
 *
 * @internal
 */
export interface WireChatMessage {
  role: string;
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{ id: string; type: string; function: { name: string; arguments: string } }>;
}

function synthToolCall(tm: ModelMessage, j: number) {
  const rawInput = tm.toolInput;
  const argsStr =
    typeof rawInput === "string"
      ? rawInput
      : rawInput && typeof rawInput === "object"
        ? JSON.stringify(rawInput)
        : "{}";
  return {
    id: tm.toolCallId ?? `call-${j + 1}`,
    type: "function",
    function: {
      name: tm.toolName ?? "tool",
      arguments: argsStr,
    },
  };
}

function endsWithToolCalls(list: WireChatMessage[]): boolean {
  const prev = list.length > 0 ? list[list.length - 1] : null;
  return Boolean(prev && prev.role === "assistant" && Array.isArray(prev.tool_calls));
}

export function toWireMessages(messages: ModelMessage[] = [], instructions?: string) {
  const list: WireChatMessage[] = instructions ? [{ role: "system", content: instructions }] : [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === "tool") {
      const toolRunStart = i;
      while (i + 1 < messages.length && messages[i + 1].role === "tool") {
        i++;
      }
      if (!endsWithToolCalls(list)) {
        const synthToolCalls = [];
        for (let j = toolRunStart; j <= i; j++) synthToolCalls.push(synthToolCall(messages[j], j));
        list.push({
          role: "assistant",
          content: null,
          tool_calls: synthToolCalls,
        });
      }
      for (let j = toolRunStart; j <= i; j++) {
        const tm = messages[j];
        list.push({
          role: "tool",
          tool_call_id: tm.toolCallId ?? `call-${j + 1}`,
          content: tm.text ?? "",
        });
      }
      continue;
    }
    list.push({
      role: m.role ?? "user",
      content: m.text ?? "",
    });
  }
  return list;
}

/**
 * The secrets to strip from a provider's error text: the API key plus every string value in
 * `providerOptions`.
 * Providers often echo a rejected parameter, and option values are host data that must not reach
 * the run record.
 * Values under 8 characters are not stripped by `redactCredentials`.
 *
 * @internal
 */
export function secretsOf(apiKey: string | null | undefined, req: ModelRequest): string[] {
  const found: string[] = apiKey ? [apiKey] : [];
  const walk = (value: JsonValue | undefined): void => {
    if (typeof value === "string") found.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === "object" && value !== null) Object.values(value).forEach(walk);
  };
  for (const fragment of Object.values(req.providerOptions ?? {})) walk(fragment);
  return found;
}

/**
 * Gemini's alternate schema field; with an output schema set it would conflict with
 * `responseSchema`, so step 3 drops it.
 *
 * @internal
 */
export function withoutKey(object: Record<string, JsonValue>, key: string): Record<string, JsonValue> {
  const { [key]: _dropped, ...rest } = object;
  return rest;
}

export function hasToolHistory(req: ModelRequest): boolean {
  return (req.messages ?? []).some((m) => m.role === "tool");
}

/**
 * The description with the tool's examples appended: a blank line, `Input examples:` and one
 * compact JSON line per example.
 *
 * @internal
 */
export function describeTool(t: ModelToolDeclaration): string {
  const description = t.description ?? "";
  if (!t.inputExamples?.length) return description;
  return `${description}\n\nInput examples:\n${t.inputExamples.map((example) => JSON.stringify(example.input)).join("\n")}`;
}

export function toWireTools(tools: ModelToolDeclaration[] = []) {
  if (!Array.isArray(tools) || tools.length === 0) return undefined;
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: describeTool(t),
      parameters: t.inputSchema ?? { type: "object" },
    },
  }));
}
