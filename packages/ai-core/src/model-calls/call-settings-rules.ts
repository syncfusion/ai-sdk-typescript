/** Validates and merges the per-call model settings of a run. */
import type { ModelCallSettings, ToolChoice } from "@syncfusion/ai-contract";
import type { JsonValue } from "../tools/tool-input-schema.js";

function isPlainObject(value: JsonValue | undefined): value is { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeJson(base: JsonValue, over: JsonValue): JsonValue {
  if (!isPlainObject(base) || !isPlainObject(over)) return over;
  const out: { [key: string]: JsonValue } = { ...base };
  for (const key of Object.keys(over)) out[key] = key in out ? mergeJson(out[key], over[key]) : over[key];
  return out;
}

const INHERITED_SCALAR_SETTINGS = ["temperature", "maxOutputTokens", "topP", "topK", "seed", "stopSequences", "presencePenalty", "frequencyPenalty", "maxRetries"] as const;

/**
 * Throws before any model call when a call setting is out of range.
 *
 * @internal
 */
export function validateCallSettings(settings: ModelCallSettings): void {
  const { temperature, maxOutputTokens } = settings;
  validateToolChoice(settings.toolChoice);
  if (temperature !== undefined && !(typeof temperature === "number" && Number.isFinite(temperature) && temperature >= 0)) {
    throw new RangeError(`temperature must be a finite number of at least 0, got ${String(temperature)}.`);
  }
  if (maxOutputTokens !== undefined && !(typeof maxOutputTokens === "number" && Number.isInteger(maxOutputTokens) && maxOutputTokens >= 1)) {
    throw new RangeError(`maxOutputTokens must be an integer of at least 1, got ${String(maxOutputTokens)}.`);
  }
  const { topP, topK, seed, presencePenalty, frequencyPenalty, maxRetries, stopSequences, headers } = settings;
  if (topP !== undefined && !(typeof topP === "number" && topP >= 0 && topP <= 1)) throw new RangeError(`topP must be a number from 0 to 1, got ${String(topP)}.`);
  if (topK !== undefined && !(typeof topK === "number" && Number.isInteger(topK) && topK >= 1)) throw new RangeError(`topK must be an integer of at least 1, got ${String(topK)}.`);
  if (seed !== undefined && !(typeof seed === "number" && Number.isInteger(seed))) throw new RangeError(`seed must be an integer, got ${String(seed)}.`);
  for (const [name, value] of [["presencePenalty", presencePenalty], ["frequencyPenalty", frequencyPenalty]] as const) {
    if (value !== undefined && !(typeof value === "number" && value >= -2 && value <= 2)) throw new RangeError(`${name} must be a number from -2 to 2, got ${String(value)}.`);
  }
  if (maxRetries !== undefined && !(typeof maxRetries === "number" && Number.isInteger(maxRetries) && maxRetries >= 0)) {
    throw new RangeError(`maxRetries must be an integer of at least 0, got ${String(maxRetries)}.`);
  }
  if (stopSequences !== undefined && !(Array.isArray(stopSequences) && stopSequences.every((item) => typeof item === "string" && item.length > 0))) {
    throw new RangeError("stopSequences must be an array of non-empty strings.");
  }
  if (headers !== undefined && !(typeof headers === "object" && headers !== null && Object.values(headers).every((item) => typeof item === "string"))) {
    throw new RangeError("headers must be an object of string values.");
  }
}

/**
 * Throws when `toolChoice` is not one of the four shapes.
 *
 * @internal
 */
export function validateToolChoice(choice: ToolChoice | undefined): void {
  if (choice === undefined || choice === "auto" || choice === "none" || choice === "required") return;
  if (typeof choice === "object" && choice !== null && choice.type === "tool" && typeof choice.toolName === "string" && choice.toolName.length > 0) return;
  throw new RangeError("toolChoice must be 'auto', 'none', 'required' or { type: 'tool', toolName }.");
}

/**
 * The run's call settings: the runner's defaults with the run's own values over them.
 * `providerOptions` merge deeply per kind.
 *
 * @internal
 */
export function resolveCallSettings(defaults: ModelCallSettings, context: ModelCallSettings): ModelCallSettings | undefined {
  validateCallSettings(defaults);
  validateCallSettings(context);
  const base = defaults.providerOptions;
  const own = context.providerOptions;
  const toolChoice = context.toolChoice ?? defaults.toolChoice;
  const reasoning = context.reasoning ?? defaults.reasoning;
  const headers = defaults.headers || context.headers ? { ...defaults.headers, ...context.headers } : undefined;
  const scalars: ModelCallSettings = {
    ...(reasoning !== undefined ? { reasoning } : {}),
    ...(toolChoice !== undefined ? { toolChoice } : {}),
    ...(headers !== undefined ? { headers } : {}),
  };
  for (const key of INHERITED_SCALAR_SETTINGS) {
    const value = context[key] ?? defaults[key];
    if (value !== undefined) Object.assign(scalars, { [key]: value });
  }
  if (!base && !own) return Object.keys(scalars).length > 0 ? scalars : undefined;
  const merged: Record<string, { [key: string]: JsonValue }> = {};
  for (const source of [base, own]) {
    if (!source) continue;
    for (const kind of Object.keys(source)) merged[kind] = kind in merged ? (mergeJson(merged[kind], source[kind] as JsonValue) as { [key: string]: JsonValue }) : { ...source[kind] };
  }
  return { ...scalars, providerOptions: merged };
}

/**
 * The settings a model request carries: the scalar values (and the options) of the run's resolved
 * settings.
 *
 * @internal
 */
export function requestSettings(settings: ModelCallSettings | undefined): ModelCallSettings {
  const out: ModelCallSettings = {};
  if (!settings) return out;
  if (settings.toolChoice !== undefined) out.toolChoice = settings.toolChoice;
  if (settings.reasoning !== undefined) out.reasoning = settings.reasoning;
  if (settings.headers !== undefined) out.headers = settings.headers;
  for (const key of INHERITED_SCALAR_SETTINGS) {
    const value = settings[key];
    if (value !== undefined) Object.assign(out, { [key]: value });
  }
  if (settings.providerOptions) out.providerOptions = settings.providerOptions;
  return out;
}
