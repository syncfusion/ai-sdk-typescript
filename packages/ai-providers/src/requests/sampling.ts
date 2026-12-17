import type { JsonValue, ModelRequest } from "@syncfusion/ai-contract";
import type { ModelCapabilities, ProviderDescriptor } from "../connector/types.js";

/**
 * Step 3 helper: sets one value at a nested path after the merge, keeping the sibling keys that
 * `providerOptions` set.
 *
 * @internal
 */
export function withNestedValue(body: Record<string, JsonValue>, path: readonly string[], value: number | undefined): Record<string, JsonValue> {
  if (value === undefined) return body;
  const [head, ...rest] = path;
  if (head === undefined) return body;
  if (rest.length === 0) return { ...body, [head]: value };
  const current = body[head];
  const child = typeof current === "object" && current !== null && !Array.isArray(current) ? current : {};
  return { ...body, [head]: withNestedValue(child, rest, value) };
}

export type SamplingKey = "topP" | "topK" | "seed" | "stopSequences" | "presencePenalty" | "frequencyPenalty";

export const SAMPLING_KEYS: readonly SamplingKey[] = ["topP", "topK", "seed", "stopSequences", "presencePenalty", "frequencyPenalty"];

export const SAMPLING_WARNING: Record<SamplingKey, string> = {
  topP: "top_p_unsupported",
  topK: "top_k_unsupported",
  seed: "seed_unsupported",
  stopSequences: "stop_sequences_unsupported",
  presencePenalty: "presence_penalty_unsupported",
  frequencyPenalty: "frequency_penalty_unsupported",
};

export const CHAT_COMPLETIONS_SAMPLING: Partial<Record<SamplingKey, readonly string[]>> = {
  topP: ["top_p"],
  seed: ["seed"],
  stopSequences: ["stop"],
  presencePenalty: ["presence_penalty"],
  frequencyPenalty: ["frequency_penalty"],
};

/**
 * Where each sampling setting goes on the wire, per provider kind. A setting that is absent here is
 * dropped with a warning.
 *
 * @internal
 */
export const SAMPLING_WIRE: Record<string, Partial<Record<SamplingKey, readonly string[]>>> = {
  openai: CHAT_COMPLETIONS_SAMPLING,
  azure: CHAT_COMPLETIONS_SAMPLING,
  "foundry-local": CHAT_COMPLETIONS_SAMPLING,
  anthropic: { topP: ["top_p"], topK: ["top_k"], stopSequences: ["stop_sequences"] },
  gemini: {
    topP: ["generationConfig", "topP"],
    topK: ["generationConfig", "topK"],
    seed: ["generationConfig", "seed"],
    stopSequences: ["generationConfig", "stopSequences"],
    presencePenalty: ["generationConfig", "presencePenalty"],
    frequencyPenalty: ["generationConfig", "frequencyPenalty"],
  },
  bedrock: { topP: ["inferenceConfig", "topP"], stopSequences: ["inferenceConfig", "stopSequences"] },
  ollama: {
    topP: ["options", "top_p"],
    topK: ["options", "top_k"],
    seed: ["options", "seed"],
    stopSequences: ["options", "stop"],
    presencePenalty: ["options", "presence_penalty"],
    frequencyPenalty: ["options", "frequency_penalty"],
  },
};

export function withPathValue(body: Record<string, JsonValue>, path: readonly string[], value: JsonValue): Record<string, JsonValue> {
  const [head, ...rest] = path;
  if (head === undefined) return body;
  if (rest.length === 0) return { ...body, [head]: value };
  const current = body[head];
  const child = typeof current === "object" && current !== null && !Array.isArray(current) ? current : {};
  return { ...body, [head]: withPathValue(child, rest, value) };
}

/**
 * Applies the request's sampling settings (`topP`, `topK`, `seed`, `stopSequences`, the penalties)
 * where the provider takes them.
 *
 * @internal
 */
export function withSampling<T extends Record<string, JsonValue>>(kind: string, body: T, req: ModelRequest): Record<string, JsonValue> {
  const wire = SAMPLING_WIRE[kind] ?? {};
  let out: Record<string, JsonValue> = body;
  for (const key of SAMPLING_KEYS) {
    const value = req[key];
    const path = wire[key];
    if (value !== undefined && path) out = withPathValue(out, path, value);
  }
  return out;
}

export const DEFAULT_TEMPERATURE_ONLY_MODEL = /^(?:o[134]|gpt-5)(?:[-._\d]|$)/i;

/**
 * What the model does with `temperature`: the registration's override, else the default by provider
 * kind and model id.
 *
 * @internal
 */
export function temperatureMode(kind: string, modelId: string, capabilities: ModelCapabilities | undefined): "any" | "default-only" | "none" {
  if (capabilities?.temperature) return capabilities.temperature;
  return (kind === "openai" || kind === "azure") && DEFAULT_TEMPERATURE_ONLY_MODEL.test(modelId) ? "default-only" : "any";
}

/**
 * The temperature to send: the request's, else the registration's, and none when the model does not
 * take one.
 *
 * @internal
 */
export function effectiveTemperature(kind: string, modelId: string, entry: ProviderDescriptor, req: ModelRequest): number | undefined {
  return temperatureMode(kind, modelId, entry.capabilities) === "any" ? (req.temperature ?? entry.temperature) : undefined;
}

/**
 * The warning codes of sampling settings the provider kind has no field for.
 *
 * @internal
 */
export function samplingWarnings(kind: string, req: ModelRequest): string[] {
  const wire = SAMPLING_WIRE[kind] ?? {};
  return SAMPLING_KEYS.filter((key) => req[key] !== undefined && !wire[key]).map((key) => SAMPLING_WARNING[key]);
}
