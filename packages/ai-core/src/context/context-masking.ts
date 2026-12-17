/** Masks sensitive values of a context item. */
import { PII_DETECTORS } from "@syncfusion/ai-contract";
import { isAsciiAlnum } from "./context-text.js";
import type { ContextItem } from "./context-types.js";

function maskValue(value: unknown): string {
  const text = String(value);
  let alnum = 0;
  for (let i = 0; i < text.length; i++) {
    if (isAsciiAlnum(text.charCodeAt(i))) alnum += 1;
  }
  let seen = 0;
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!isAsciiAlnum(text.charCodeAt(i))) {
      out += ch;
      continue;
    }
    seen += 1;
    out += alnum - seen < 4 ? ch : "*";
  }
  return out;
}

// Masks only the PII-shaped spans of a string and keeps the text around them. The field is
// already tagged MaskPii, so the checksum checks are skipped: a shape match is masked.
function maskPiiSpans(text: string): string {
  let result = text;
  for (const detector of PII_DETECTORS) {
    result = result.replace(new RegExp(detector.source, detector.flags), (match) => maskValue(match));
  }
  return result;
}

// Masks the string leaves of a value, so an object or array keeps its shape.
/** @internal */
export function maskLeaves<T>(value: T): T {
  if (typeof value === "string") return maskPiiSpans(value) as T;
  if (typeof value === "number") {
    const text = String(value);
    const masked = maskPiiSpans(text);
    return (masked === text ? value : masked) as T;
  }
  if (Array.isArray(value)) return value.map((leaf: T) => maskLeaves(leaf)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, leaf]) => [key, maskLeaves(leaf)])) as T;
  }
  return value;
}

// Stage 2 for one item. Returns the value to put in the prompt and what the policy did to it.
/** @internal */
export function applySensitivity(item: Pick<ContextItem, "fieldSensitivity">, value: unknown): { value: unknown; masked: string[]; excluded: string[] } {
  const masked: string[] = [];
  const excluded: string[] = [];
  let output = value;
  const fields = item.fieldSensitivity ?? {};
  if (output && typeof output === "object" && !Array.isArray(output) && Object.keys(fields).length) {
    const copy: Record<string, unknown> = { ...(output as Record<string, unknown>) };
    output = copy;
    for (const key of Object.keys(fields).sort()) {
      if (!(key in copy)) continue;
      if (fields[key] === "ExcludeFromPrompt") {
        delete copy[key];
        excluded.push(key);
      } else if (fields[key] === "MaskPii") {
        copy[key] = maskLeaves(copy[key]);
        masked.push(key);
      }
    }
  }
  return { value: output, masked, excluded };
}
