import type { ModelRequest, ModelStreamHandler, JsonValue } from "@syncfusion/ai-contract";
import { AIError } from "@syncfusion/ai-contract";
import { createHttpError } from "../errors/http-errors.js";
import { withReasoning } from "../requests/reasoning.js";
import { withStreaming, withProviderOptions } from "../requests/request-options.js";
import { withNestedValue, withSampling, effectiveTemperature } from "../requests/sampling.js";
import { withToolChoice } from "../requests/tool-choice.js";
import { describeTool, withoutKey, secretsOf } from "../requests/wire-messages.js";
import { parseToolInput, withResponse } from "../responses/chat-completions.js";
import { sanitizeGeminiSchemaNode, toGeminiSchema } from "../responses/gemini-schema-sanitizer.js";
import { readStreamingAnswer } from "../responses/model-turn.js";
import { parseGeminiResponse } from "../responses/native-responses.js";
import type { ProviderClientContext } from "./types.js";

function geminiGenerateUrl(endpoint: string | null, modelId: string, handlers: ModelStreamHandler | undefined): string {
  const baseUrl = endpoint ?? "https://generativelanguage.googleapis.com";
  const action = handlers ? "streamGenerateContent" : "generateContent";
  return baseUrl.includes(":generateContent") || baseUrl.includes(":streamGenerateContent")
    ? handlers
      ? `${baseUrl.replace(":generateContent", ":streamGenerateContent")}${baseUrl.includes("alt=sse") ? "" : `${baseUrl.includes("?") ? "&" : "?"}alt=sse`}`
      : baseUrl
    : baseUrl.endsWith("/v1beta")
      ? `${baseUrl}/models/${encodeURIComponent(modelId)}:${action}${handlers ? "?alt=sse" : ""}`
      : `${baseUrl}/v1beta/models/${encodeURIComponent(modelId)}:${action}${handlers ? "?alt=sse" : ""}`;
}

function geminiContents(req: ModelRequest) {
  const contents = [];
  for (let i = 0; i < (req.messages ?? []).length; i++) {
    const m = (req.messages ?? [])[i];
    if (m.role === "tool") {
      const fnName = m.toolName ?? m.toolCallId ?? "tool";
      const parsedInput = parseToolInput(m.toolInput ?? {});
      contents.push({
        role: "model",
        parts: [
          {
            functionCall: {
              name: fnName,
              args: parsedInput,
            },
          },
        ],
      });
      contents.push({
        role: "user",
        parts: [
          {
            functionResponse: {
              name: fnName,
              response: { result: m.text ?? "" },
            },
          },
        ],
      });
    } else {
      contents.push({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text ?? "" }],
      });
    }
  }
  return contents;
}

function geminiToolDeclarations(req: ModelRequest) {
  return Array.isArray(req.tools) && req.tools.length > 0
    ? [
        {
          functionDeclarations: req.tools.map((t) => ({
            name: t.name,
            description: describeTool(t),
            parameters: sanitizeGeminiSchemaNode(t.inputSchema ?? { type: "object" }) as JsonValue,
          })),
        },
      ]
    : undefined;
}

function applyGeminiJsonOutput(merged: Record<string, JsonValue>, req: ModelRequest): Record<string, JsonValue> {
  const mergedConfig = merged.generationConfig;
  return req.outputSchema || req.isJsonOutput
    ? {
        ...merged,
        generationConfig: {
          ...withoutKey(typeof mergedConfig === "object" && mergedConfig !== null && !Array.isArray(mergedConfig) ? mergedConfig : {}, "responseJsonSchema"),
          responseMimeType: "application/json",
          ...(req.outputSchema ? { responseSchema: toGeminiSchema(req.outputSchema) as JsonValue } : {}),
        },
      }
    : merged;
}

export function createGeminiClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  if (!endpoint && !apiKey) {
    return async () => {
      throw new AIError(
        `Provider '${name}' (gemini) has no configured client or callback. Configure apiKey/endpoint or add a client with addProvider().`,
        { code: "provider.credentials_missing" },
      );
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    const url = geminiGenerateUrl(endpoint, modelId, handlers);
    const headers = {
      ...(req.headers ?? {}),
      "Content-Type": "application/json",
      ...(apiKey ? { "x-goog-api-key": apiKey } : {}),
      ...(entry.headers ?? {}),
    };
    const contents = geminiContents(req);
    const tools = geminiToolDeclarations(req);
    const base = {
      contents,
      ...(req.instructions ? { systemInstruction: { parts: [{ text: req.instructions }] } } : {}),
      ...(tools ? { tools } : {}),
    };
    const merged = withReasoning(
      "gemini",
      withNestedValue(
        withNestedValue(withSampling("gemini", withProviderOptions("gemini", base, req), req), ["generationConfig", "temperature"], effectiveTemperature(kind, modelId, entry, req)),
        ["generationConfig", "maxOutputTokens"],
        req.maxOutputTokens ?? entry.maxTokens,
      ),
      req,
      modelId,
      entry,
    );
    const body: Record<string, JsonValue> = withToolChoice("gemini", applyGeminiJsonOutput(merged, req), req);
    const res = await fetchFn(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: req.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      // Gemini answers a rejected key with HTTP 400 and "API key not valid"; report it as the
      // auth failure it is.
      const status = res.status === 400 && /API key not valid/i.test(errText) ? 401 : res.status;
      throw createHttpError(`Gemini provider '${name}'`, status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    if (handlers) return withResponse("gemini", await readStreamingAnswer("gemini", `Gemini provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), parseGeminiResponse), res);
    return withResponse("gemini", parseGeminiResponse(await res.json()), res);
  });
}
