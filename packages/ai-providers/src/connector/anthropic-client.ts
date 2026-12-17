import type { ModelRequest, ModelStreamHandler } from "@syncfusion/ai-contract";
import { AIError } from "@syncfusion/ai-contract";
import { createHttpError } from "../errors/http-errors.js";
import { withReasoning } from "../requests/reasoning.js";
import { withStreaming, jsonInstruction, withProviderOptions } from "../requests/request-options.js";
import { withNestedValue, withSampling, effectiveTemperature } from "../requests/sampling.js";
import { withToolChoice } from "../requests/tool-choice.js";
import { secretsOf } from "../requests/wire-messages.js";
import { parseToolInput, unfenceJson, withResponse } from "../responses/chat-completions.js";
import { readStreamingAnswer } from "../responses/model-turn.js";
import { parseAnthropicResponse } from "../responses/native-responses.js";
import type { AnthropicResponse } from "../responses/response-types.js";
import type { ProviderClientContext } from "./types.js";

function anthropicMessagesUrl(endpoint: string | null): string {
  const baseUrl = endpoint ?? "https://api.anthropic.com";
  return baseUrl.endsWith("/v1/messages")
    ? baseUrl
    : baseUrl.endsWith("/v1")
      ? `${baseUrl}/messages`
      : `${baseUrl}/v1/messages`;
}

function anthropicWireMessages(req: ModelRequest) {
  const messages = [];
  for (let i = 0; i < (req.messages ?? []).length; i++) {
    const m = (req.messages ?? [])[i];
    if (m.role === "tool") {
      const toolUseId = m.toolCallId ?? `call-${i + 1}`;
      const parsedInput = parseToolInput(m.toolInput ?? {});
      messages.push({
        role: "assistant",
        content: [
          {
            type: "tool_use",
            id: toolUseId,
            name: m.toolName ?? "tool",
            input: parsedInput,
          },
        ],
      });
      messages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUseId,
            content: m.text ?? "",
          },
        ],
      });
    } else {
      messages.push({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.text ?? "",
      });
    }
  }
  return messages;
}

function anthropicWireTools(req: ModelRequest) {
  return Array.isArray(req.tools) && req.tools.length > 0
    ? req.tools.map((t) => ({
        name: t.name,
        description: t.description ?? "",
        input_schema: t.inputSchema ?? { type: "object" },
        ...(t.inputExamples?.length ? { input_examples: t.inputExamples.map((example) => example.input) } : {}),
      }))
    : undefined;
}

function anthropicSystem(req: ModelRequest) {
  return req.instructions || req.outputSchema || req.isJsonOutput
    ? {
        system: [
          req.instructions,
          jsonInstruction(req),
        ]
          .filter(Boolean)
          .join("\n\n"),
      }
    : {};
}

export function createAnthropicClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  if (!endpoint && !apiKey) {
    return async () => {
      throw new AIError(
        `Provider '${name}' (anthropic) has no configured client or callback. Configure apiKey/endpoint or add a client with addProvider().`,
        { code: "provider.credentials_missing" },
      );
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    const url = anthropicMessagesUrl(endpoint);
    const headers = {
      ...(req.headers ?? {}),
      "Content-Type": "application/json",
      "anthropic-version": entry.apiVersion ?? "2023-06-01",
      ...(apiKey ? { "x-api-key": apiKey } : {}),
      ...(entry.headers ?? {}),
    };
    const messages = anthropicWireMessages(req);
    const tools = anthropicWireTools(req);
    const base = {
      model: modelId,
      ...(handlers ? { stream: true } : {}),
      max_tokens: Math.min(entry.maxTokens ?? 4096, req.maxOutputTokens ?? Infinity),
      ...anthropicSystem(req),
      messages,
      ...(tools ? { tools } : {}),
    };
    const body = withToolChoice("anthropic", withReasoning("anthropic", withNestedValue(withSampling("anthropic", withProviderOptions("anthropic", base, req), req), ["temperature"], effectiveTemperature(kind, modelId, entry, req)), req, modelId, entry), req);
    const res = await fetchFn(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: req.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw createHttpError(`Anthropic provider '${name}'`, res.status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    const parse = req.outputSchema || req.isJsonOutput ? (data: AnthropicResponse | null | undefined) => unfenceJson(parseAnthropicResponse(data)) : parseAnthropicResponse;
    if (handlers) return withResponse("anthropic", await readStreamingAnswer("anthropic", `Anthropic provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), parse), res);
    return withResponse("anthropic", parse(await res.json()), res);
  });
}
