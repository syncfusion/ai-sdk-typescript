import type { ModelRequest, JsonValue, ModelStreamHandler } from "@syncfusion/ai-contract";
import { mergeProviderOptions } from "@syncfusion/ai-contract";
import type { ModelCapabilities } from "../connector/types.js";
import { RESERVED_PROVIDER_OPTION_KEYS, PROVIDER_OPTION_ALIASES } from "./provider-options-keys.js";
import { planReasoning } from "./reasoning.js";
import { temperatureMode, samplingWarnings } from "./sampling.js";
import { toStrictSchema } from "./strict-output.js";
import { mapToolChoice } from "./tool-choice.js";

/**
 * Step 2 of the request order: merges `providerOptions.<kind>` into the base body. Typed fragments
 * are applied after it.
 *
 * @internal
 */
export function withProviderOptions(kind: string, base: object, req: ModelRequest): Record<string, JsonValue> {
  const body = JSON.parse(JSON.stringify(base)) as Record<string, JsonValue>;
  return mergeProviderOptions(kind, body, req.providerOptions, RESERVED_PROVIDER_OPTION_KEYS[kind] ?? [], PROVIDER_OPTION_ALIASES[kind]);
}

/**
 * True when `kind` + `capabilities` support OpenAI-style `strict: true` structured output.
 *
 * @internal
 */
export function supportsStrictOutput(kind: string, capabilities: ModelCapabilities | undefined): boolean {
  return capabilities?.supportsStrictOutput ?? (kind === "openai" || kind === "azure");
}

/**
 * Step 3 helper: sets the structured-output keys after the merge so `providerOptions` cannot
 * replace them.
 *
 * @internal
 */
export function withResponseFormat(body: Record<string, JsonValue>, req: ModelRequest, strict = false): Record<string, JsonValue> {
  if (!req.outputSchema) return req.isJsonOutput ? { ...body, response_format: { type: "json_object" } } : body;
  const schema = strict ? toStrictSchema(req.outputSchema) : req.outputSchema;
  return {
    ...body,
    response_format: {
      type: "json_schema",
      json_schema: {
        name: req.outputName ?? "structured_output",
        ...(req.outputDescription !== undefined ? { description: req.outputDescription } : {}),
        schema: schema as JsonValue,
        ...(strict ? { strict: true } : {}),
      },
    },
  };
}

/**
 * The instruction text that tells a provider without a schema parameter what JSON to answer with.
 *
 * @internal
 */
export function jsonInstruction(req: ModelRequest): string | undefined {
  if (req.outputSchema) {
    const about = req.outputDescription !== undefined ? ` ${req.outputDescription}` : "";
    return `Reply with only a JSON object, with no code fence, that matches this JSON schema: ${JSON.stringify(req.outputSchema)}${about ? `.${about}` : ""}`;
  }
  return req.isJsonOutput ? "Reply with only valid JSON, with no code fence." : undefined;
}

/**
 * The warning codes of a request the provider could only partly honour.
 *
 * @internal
 */
export function requestWarnings(kind: string, req: ModelRequest, modelId: string, capabilities: ModelCapabilities | undefined): string[] {
  const toolChoice =
    req.toolChoice !== undefined && Array.isArray(req.tools) && req.tools.length > 0 && mapToolChoice(kind, req.toolChoice).unsupported ? ["tool_choice_unsupported"] : [];
  const isStrictOutput = req.isStrictOutput && req.outputSchema && !supportsStrictOutput(kind, capabilities) ? ["strict_output_unsupported"] : [];
  const temperature = req.temperature !== undefined && temperatureMode(kind, modelId, capabilities) !== "any" ? ["temperature_unsupported"] : [];
  return [...toolChoice, ...isStrictOutput, ...temperature, ...samplingWarnings(kind, req), ...planReasoning(kind, modelId, req.reasoning, capabilities).warnings];
}

export function withStreaming<T extends { text: string }>(call: (req: ModelRequest, handlers?: ModelStreamHandler) => Promise<T>) {
  return Object.assign((req: ModelRequest = {}) => call(req), {
    streamTurn: (req: ModelRequest, handlers: ModelStreamHandler) => call(req, handlers),
  });
}

/**
 * Adds the request warnings of a built-in client (`tool_choice_unsupported`,
 * `reasoning_unsupported`) to the turn it returns,
 * and drops the reasoning text when the caller asked for `summary: "none"`.
 *
 * @internal
 */
export function withRequestWarnings<T extends { text: string; warnings?: string[]; reasoning?: string }, C extends (req?: ModelRequest) => Promise<T>>(
  kind: string,
  client: C & { streamTurn?: (req: ModelRequest, handlers: ModelStreamHandler) => Promise<T> },
  modelId: string,
  capabilities: ModelCapabilities | undefined,
): C {
  const finish = async (req: ModelRequest | undefined, turn: Promise<T>): Promise<T> => {
    const answer = await turn;
    const { reasoning: _dropped, ...rest } = answer;
    const result = req?.reasoning?.summary === "none" ? (rest as T) : answer;
    const warnings = requestWarnings(kind, req ?? {}, modelId, capabilities);
    return warnings.length > 0 ? { ...result, warnings: [...(result.warnings ?? []), ...warnings] } : result;
  };
  const stream = client.streamTurn;
  const wrapped = (req: ModelRequest = {}) => finish(req, client(req));
  const streamed = (req: ModelRequest, handlers: ModelStreamHandler) => {
    const { onReasoning: _muted, ...quiet } = handlers;
    return finish(req, stream!(req, req.reasoning?.summary === "none" ? quiet : handlers));
  };
  return Object.assign(wrapped, stream ? { streamTurn: streamed } : {}) as C;
}
