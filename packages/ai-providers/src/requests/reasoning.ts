import type { JsonValue, ReasoningSettings, ModelRequest } from "@syncfusion/ai-contract";
import type { ModelCapabilities, ProviderDescriptor } from "../connector/types.js";

export interface ReasoningPlan {
  /**
   * Applies the typed reasoning fragment after the `providerOptions` merge.
   */
  readonly patch: (body: Record<string, JsonValue>) => Record<string, JsonValue>;
  /**
   * Codes for the parts the provider cannot honour.
   */
  readonly warnings: string[];
}

export const NO_REASONING: ReasoningPlan = { patch: (body) => body, warnings: [] };

/**
 * Step 3 helper: merges `value` into the object at `path`, keeping the sibling keys that
 * `providerOptions` set.
 *
 * @internal
 */
export function withMergedObject(body: Record<string, JsonValue>, path: readonly string[], value: Record<string, JsonValue>): Record<string, JsonValue> {
  const [head, ...rest] = path;
  if (head === undefined) return { ...body, ...value };
  const current = body[head];
  const child = typeof current === "object" && current !== null && !Array.isArray(current) ? current : {};
  return { ...body, [head]: rest.length === 0 ? { ...child, ...value } : withMergedObject(child, rest, value) };
}

/**
 * Decides what a request's `reasoning` setting becomes for one provider kind.
 *
 * @internal
 */
export function planReasoning(kind: string, modelId: string, reasoning: ReasoningSettings | undefined, capabilities: ModelCapabilities | undefined): ReasoningPlan {
  const effort = reasoning?.effort;
  const summary = reasoning?.summary;
  if (effort === undefined && summary === undefined) return NO_REASONING;
  if (capabilities?.supportsReasoning === false) return { patch: (body) => body, warnings: ["reasoning_unsupported"] };
  const wantsSummary = summary === "auto" || summary === "detailed";
  const mapped = (target: string): Record<string, JsonValue> => (effort ? ProviderReasoningMapper.map(target, effort) : {});
  if (kind === "openai" || kind === "azure" || kind === "foundry-local") {
    return { patch: effort ? (body) => ({ ...body, ...mapped(kind) }) : (body) => body, warnings: wantsSummary ? ["reasoning_summary_unsupported"] : [] };
  }
  if (kind === "anthropic") {
    return { patch: effort ? (body) => ({ ...body, ...mapped(`anthropic ${modelId}`) }) : (body) => body, warnings: [] };
  }
  if (kind === "bedrock") return bedrockReasoning(modelId, effort, wantsSummary, mapped);
  if (kind === "gemini") return geminiReasoning(modelId, summary, wantsSummary, mapped);
  if (kind === "ollama") return ollamaReasoning(modelId, effort, wantsSummary);
  return NO_REASONING;
}

function geminiReasoning(modelId: string, summary: ReasoningSettings["summary"], wantsSummary: boolean, mapped: (target: string) => Record<string, JsonValue>): ReasoningPlan {
  const config: Record<string, JsonValue> = { ...mapped(`gemini ${modelId}`), ...(summary ? { includeThoughts: wantsSummary } : {}) };
  return { patch: (body) => withMergedObject(body, ["generationConfig", "thinkingConfig"], config), warnings: [] };
}

function bedrockReasoning(modelId: string, effort: ReasoningSettings["effort"], wantsSummary: boolean, mapped: (target: string) => Record<string, JsonValue>): ReasoningPlan {
  if (!/anthropic|claude/i.test(modelId)) {
    return { patch: (body) => body, warnings: [...(effort ? ["reasoning_unsupported"] : []), ...(wantsSummary ? ["reasoning_summary_unsupported"] : [])] };
  }
  return { patch: effort ? (body) => withMergedObject(body, ["additionalModelRequestFields"], mapped(`bedrock ${modelId}`)) : (body) => body, warnings: [] };
}

function ollamaReasoning(modelId: string, effort: ReasoningSettings["effort"], wantsSummary: boolean): ReasoningPlan {
  const level = effort === "minimal" || effort === "low" ? "low" : effort === "max" ? "high" : effort;
  const think: JsonValue | undefined = effort ? (/gpt-oss/i.test(modelId) ? (level as string) : true) : wantsSummary ? true : undefined;
  return { patch: think === undefined ? (body) => body : (body) => ({ ...body, think }), warnings: [] };
}

/**
 * Step 3: applies the request's reasoning setting after the `providerOptions` merge.
 *
 * @internal
 */
export function withReasoning(kind: string, body: Record<string, JsonValue>, req: ModelRequest, modelId: string, entry: ProviderDescriptor): Record<string, JsonValue> {
  return planReasoning(kind, modelId, req.reasoning, entry.capabilities).patch(body);
}

/**
 * Translates one "how hard should the model think" setting into the options each provider expects.
 *
 * Providers name reasoning differently (a token budget, an effort level, a thinking level). Give it
 * a
 * provider or model name and an effort, and it returns the right request fields.
 *
 * @example
 * ```js
 * import { ProviderReasoningMapper } from "@syncfusion/ai-providers";
 *
 * ProviderReasoningMapper.mapReasoningConfig("claude-sonnet",
 *   "high"); // { thinking: { type: "enabled", budget_tokens: 16384 } }
 * ```
 * @see {@link ProviderTokenRecord}
 */
export class ProviderReasoningMapper {
  /**
   * Maps an effort level to the reasoning options for a provider or model.
   *
   * @param {string} providerOrModel A provider or model name. Names that contain `4-6` or `4.6` get
   * adaptive
   * thinking, `claude`, `anthropic` or `bedrock` get a thinking budget, `gemini-3` gets a thinking
   * level,
   * other `gemini` models get a thinking budget, and anything else is treated as OpenAI chat
   * completions style
   *   (`reasoning_effort`).
   * @param {"minimal" | "low" | "medium" | "high" | "max"} [effort="medium"] The effort. Unknown
   * values become `medium`.
   * @returns {object} The request fields to merge into the call.
   * @see {@link ProviderTokenRecord}
   */
  static map(providerOrModel: string, effort = "medium"): Record<string, JsonValue> {
    const target = String(providerOrModel ?? "").trim().toLowerCase();
    const rawEffort = String(effort ?? "medium").trim().toLowerCase();
    const normalizedEffort = ["minimal", "low", "medium", "high", "max"].includes(rawEffort)
      ? rawEffort
      : "medium";

    if (target.includes("4-6") || target.includes("4.6")) {
      return {
        thinking: { type: "adaptive" },
        output_config: { effort: adaptiveEffort(normalizedEffort) },
      };
    }

    if (target.includes("claude") || target.includes("anthropic") || target.includes("bedrock")) {
      return {
        thinking: { type: "enabled", budget_tokens: thinkingBudget(normalizedEffort) },
      };
    }

    if (target.includes("gemini-3")) return { thinkingLevel: geminiThinkingLevel(normalizedEffort) };

    if (target.includes("gemini")) return { thinkingBudget: geminiThinkingBudget(normalizedEffort, target) };

    // Chat completions takes `reasoning_effort` and has no summary option; `max` is sent as `high`.
    return { reasoning_effort: normalizedEffort === "max" ? "high" : normalizedEffort };
  }
}

function adaptiveEffort(normalizedEffort: string): string {
  return normalizedEffort === "minimal" || normalizedEffort === "low"
    ? "low"
    : normalizedEffort === "high" || normalizedEffort === "max"
      ? "high"
      : "medium";
}

function thinkingBudget(normalizedEffort: string): number {
  return normalizedEffort === "minimal" || normalizedEffort === "low"
    ? 2048
    : normalizedEffort === "medium"
      ? 8192
      : normalizedEffort === "high"
        ? 16384
        : 32000;
}

function geminiThinkingLevel(normalizedEffort: string): string {
  return normalizedEffort === "minimal" || normalizedEffort === "low"
    ? "LOW"
    : normalizedEffort === "high" || normalizedEffort === "max"
      ? "HIGH"
      : "MEDIUM";
}

function geminiThinkingBudget(normalizedEffort: string, target: string): number {
  let budget = 8192;
  if (normalizedEffort === "minimal" && target.includes("flash")) {
    budget = 0;
  } else if (normalizedEffort === "minimal" || normalizedEffort === "low") {
    budget = 1024;
  } else if (normalizedEffort === "high" || normalizedEffort === "max") {
    budget = 24576;
  }
  return budget;
}
