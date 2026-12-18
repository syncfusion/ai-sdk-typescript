import type { JsonValue, ToolChoice, ModelRequest } from "@syncfusion/ai-contract";
import { withoutKey, hasToolHistory } from "./wire-messages.js";

/**
 * What a `ToolChoice` becomes on the wire for one provider kind.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface ToolChoiceMapping {
  /**
   * Body fields to set after the `providerOptions` merge.
   */
  readonly fragment: Record<string, JsonValue>;
  /**
   * The request leaves out `tools` (Ollama `none`).
   */
  readonly omitTools?: boolean;
  /**
   * The request leaves out `toolConfig` (Bedrock `none`).
   */
  readonly omitToolConfig?: boolean;
  /**
   * The provider cannot honour the choice; the call goes out as `auto` and the caller records
   * `tool_choice_unsupported`.
   */
  readonly unsupported?: boolean;
}

/**
 * Maps a tool choice to the body fragment of one provider kind.
 *
 * @param {string} kind The provider kind.
 * @param {ToolChoice} choice The choice.
 * @returns {ToolChoiceMapping} The fragment, or `unsupported` when the provider cannot do it.
 * @see {@link ProviderTokenRecord}
 */
export function mapToolChoice(kind: string, choice: ToolChoice): ToolChoiceMapping {
  const mode = typeof choice === "string" ? choice : "tool";
  const name = typeof choice === "string" ? "" : choice.toolName;
  if (kind === "openai" || kind === "azure" || kind === "foundry-local") {
    return { fragment: { tool_choice: mode === "tool" ? { type: "function", function: { name } } : mode } };
  }
  if (kind === "anthropic") return anthropicToolChoice(mode, name);
  if (kind === "gemini") return geminiToolChoice(mode, name);
  if (kind === "bedrock") return bedrockToolChoice(mode, name);
  if (kind === "ollama") return ollamaToolChoice(mode);
  return { fragment: {} };
}

function anthropicToolChoice(mode: string, name: string): ToolChoiceMapping {
  const wire: JsonValue = mode === "required" ? { type: "any" } : mode === "tool" ? { type: "tool", name } : { type: mode };
  return { fragment: { tool_choice: wire } };
}

function geminiToolChoice(mode: string, name: string): ToolChoiceMapping {
  const config: Record<string, JsonValue> =
    mode === "tool" ? { mode: "ANY", allowedFunctionNames: [name] } : { mode: mode === "required" ? "ANY" : mode.toUpperCase() };
  return { fragment: { toolConfig: { functionCallingConfig: config } } };
}

function bedrockToolChoice(mode: string, name: string): ToolChoiceMapping {
  if (mode === "none") return { fragment: {}, omitToolConfig: true };
  const wire: JsonValue = mode === "auto" ? { auto: {} } : mode === "required" ? { any: {} } : { tool: { name } };
  return { fragment: { toolChoice: wire } };
}

function ollamaToolChoice(mode: string): ToolChoiceMapping {
  if (mode === "auto") return { fragment: {} };
  if (mode === "none") return { fragment: {}, omitTools: true };
  return { fragment: {}, unsupported: true };
}

/**
 * Step 3: applies the request's tool choice after the `providerOptions` merge, so options cannot
 * replace it.
 *
 * @internal
 */
export function withToolChoice(kind: string, body: Record<string, JsonValue>, req: ModelRequest): Record<string, JsonValue> {
  if (req.toolChoice === undefined || !Array.isArray(req.tools) || req.tools.length === 0) return body;
  const mapping = mapToolChoice(kind, req.toolChoice);
  if (mapping.unsupported) return body;
  let out = body;
  if (mapping.omitTools) out = withoutKey(out, "tools");
  // Bedrock rejects a thread that holds tool blocks without `toolConfig`, so `none` keeps it there;
  // the runner ignores any call.
  if (mapping.omitToolConfig && !hasToolHistory(req)) out = withoutKey(out, "toolConfig");
  if (kind === "bedrock" && mapping.fragment.toolChoice !== undefined) {
    const current = out.toolConfig;
    const config = typeof current === "object" && current !== null && !Array.isArray(current) ? current : {};
    return { ...out, toolConfig: { ...config, ...mapping.fragment } };
  }
  return { ...out, ...mapping.fragment };
}
