import type { ModelRequest, ModelStreamHandler } from "@syncfusion/ai-contract";
import { AIError } from "@syncfusion/ai-contract";
import { createHttpError } from "../errors/http-errors.js";
import { withReasoning } from "../requests/reasoning.js";
import { withStreaming, withProviderOptions, jsonInstruction } from "../requests/request-options.js";
import { withSampling, withNestedValue, effectiveTemperature } from "../requests/sampling.js";
import { withToolChoice } from "../requests/tool-choice.js";
import { describeTool, secretsOf } from "../requests/wire-messages.js";
import { parseToolInput, unfenceJson, withResponse } from "../responses/chat-completions.js";
import { readStreamingAnswer } from "../responses/model-turn.js";
import { parseBedrockResponse } from "../responses/native-responses.js";
import type { BedrockResponse } from "../responses/response-types.js";
import { signBedrockRequestSigV4 } from "../signing/sigv4.js";
import type { ProviderClientContext, ProviderDescriptor } from "./types.js";

function bedrockConverseUrl(endpoint: string | null, region: string, modelId: string, handlers: ModelStreamHandler | undefined): string {
  const baseUrl = endpoint ?? `https://bedrock-runtime.${region}.amazonaws.com`;
  return baseUrl.endsWith("/converse") || baseUrl.endsWith("/converse-stream")
    ? handlers
      ? baseUrl.replace(/\/converse$/, "/converse-stream")
      : baseUrl.replace(/\/converse-stream$/, "/converse")
    : `${baseUrl}/model/${encodeURIComponent(modelId)}/${handlers ? "converse-stream" : "converse"}`;
}

function bedrockWireMessages(req: ModelRequest) {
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
            toolUse: {
              toolUseId,
              name: m.toolName ?? "tool",
              input: parsedInput,
            },
          },
        ],
      });
      messages.push({
        role: "user",
        content: [
          {
            toolResult: {
              toolUseId,
              content: [{ text: m.text ?? "" }],
            },
          },
        ],
      });
    } else {
      messages.push({
        role: m.role === "assistant" ? "assistant" : "user",
        content: [{ text: m.text ?? "" }],
      });
    }
  }
  return messages;
}

function bedrockToolConfig(req: ModelRequest) {
  return Array.isArray(req.tools) && req.tools.length > 0
    ? {
        tools: req.tools.map((t) => ({
          toolSpec: {
            name: t.name,
            description: describeTool(t),
            inputSchema: { json: t.inputSchema ?? { type: "object" } },
          },
        })),
      }
    : undefined;
}

function bedrockSystem(req: ModelRequest) {
  return req.instructions || req.outputSchema || req.isJsonOutput
    ? {
        system: [
          ...(req.instructions ? [{ text: req.instructions }] : []),
          ...(jsonInstruction(req) ? [{ text: jsonInstruction(req) as string }] : []),
        ],
      }
    : {};
}

function bedrockBodyJson(req: ModelRequest, kind: string, modelId: string, entry: ProviderDescriptor): string {
  const messages = bedrockWireMessages(req);
  const toolConfig = bedrockToolConfig(req);
  const bedrockBody = withSampling("bedrock", withProviderOptions("bedrock", {
    messages,
    ...bedrockSystem(req),
    ...(toolConfig ? { toolConfig } : {}),
  }, req), req);
  return JSON.stringify(
    withToolChoice(
      "bedrock",
      withReasoning(
        "bedrock",
        withNestedValue(
          withNestedValue(bedrockBody, ["inferenceConfig", "temperature"], effectiveTemperature(kind, modelId, entry, req)),
          ["inferenceConfig", "maxTokens"],
          req.maxOutputTokens ?? entry.maxTokens,
        ),
        req,
        modelId,
        entry,
      ),
      req,
    ),
  );
}

export function createBedrockClient(ctx: ProviderClientContext) {
  const { name, kind, entry, fetchFn, modelId, endpoint, apiKey } = ctx;
  const region = entry.region ?? "us-east-1";
  const accessKeyId = entry.accessKeyId ?? null;
  const secretAccessKey = entry.secretAccessKey ?? null;
  const sessionToken = entry.sessionToken ?? null;
  const hasBearer = Boolean(apiKey);
  const hasSigV4 = Boolean(accessKeyId && secretAccessKey);

  if (!endpoint && !hasBearer && !hasSigV4) {
    return async () => {
      throw new AIError(
        `Provider '${name}' (bedrock) has no configured client or callback. Configure AWS credentials/apiKey/endpoint or add a client with addProvider().`,
        { code: "provider.credentials_missing" },
      );
    };
  }
  return withStreaming(async (req: ModelRequest = {}, handlers?: ModelStreamHandler) => {
    const url = bedrockConverseUrl(endpoint, region, modelId, handlers);
    const bodyJson = bedrockBodyJson(req, kind, modelId, entry);
    let authHeaders = {};
    if (hasBearer) {
      authHeaders = { Authorization: `Bearer ${apiKey}` };
    } else if (hasSigV4) {
      authHeaders = signBedrockRequestSigV4({
        url,
        region,
        accessKeyId,
        secretAccessKey,
        sessionToken,
        bodyJson,
      });
    }
    const headers = {
      ...(req.headers ?? {}),
      "Content-Type": "application/json",
      ...authHeaders,
      ...(entry.headers ?? {}),
    };
    const res = await fetchFn(url, {
      method: "POST",
      headers,
      body: bodyJson,
      signal: req.abortSignal,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw createHttpError(`Bedrock provider '${name}'`, res.status, errText, secretsOf(apiKey, req), res.headers.get("retry-after"));
    }
    const parse = req.outputSchema || req.isJsonOutput ? (data: BedrockResponse | null | undefined) => unfenceJson(parseBedrockResponse(data)) : parseBedrockResponse;
    if (handlers) return withResponse("bedrock", await readStreamingAnswer("bedrock", `Bedrock provider '${name}'`, res, req, handlers, secretsOf(apiKey, req), parse), res);
    return withResponse("bedrock", parse(await res.json()), res);
  });
}
