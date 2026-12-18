/** Checks pointers, regular expressions and HTML of A2UI input. */
import { PATTERN_MAX_LENGTH, hasNestedQuantifier } from "../tools/tool-input-schema.js";

const FORBIDDEN_POINTER_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);

// The `regex` function of an A2UI expression runs a pattern that the agent wrote against text that
// the user typed.
// JavaScript cannot stop a regular expression once it runs, so patterns that can backtrack for
// minutes are refused.
// shortcut: refuses nested quantifiers and any alternation in a pattern with a quantified group (so
// "((a|aa))+" too),
// and caps pattern and text length; patterns that are
// slow only on long text (such as \w*\w*\w*) still run, on at most A2UI_REGEX_MAX_INPUT characters.
// Patterns are not
// cached, since the agent can send any number of them.
const A2UI_REGEX_MAX_INPUT = 1024;

const QUANTIFIED_GROUP_RE = /\)[*+{]/;

/**
 * Whether `input` matches the agent's `pattern`; false when the pattern is refused, does not
 * compile, or the text is too long.
 *
 * @internal
 */
export function a2uiRegexTest(pattern: string, input: string): boolean {
  if (input.length > A2UI_REGEX_MAX_INPUT || pattern.length > PATTERN_MAX_LENGTH || (pattern.includes("|") && QUANTIFIED_GROUP_RE.test(pattern)) || hasNestedQuantifier(pattern)) {
    return false;
  }
  try {
    return new RegExp(pattern).test(input);
  } catch {
    return false;
  }
}

// Tags that run code, send a form, redirect, restyle or rebase the page, event handler attributes,
// and links with a script scheme.
// It runs on JSON text, where a quote is escaped with a backslash.
/** @internal */
export const DANGEROUS_HTML_RE =
  /<\s*(?:script|iframe|object|embed|form|meta|base|style|link)\b|\bon[a-z]+\s*=|\bsrcdoc\s*=|\b(?:href|src|action|formaction|xlink:href)\s*=\s*\\?["']?\s*(?:javascript|vbscript|data)\s*:/i;

/** @internal */
export function assertSafePointerSegments(segments: string[]) {
  for (const seg of segments) {
    if (FORBIDDEN_POINTER_SEGMENTS.has(seg)) {
      throw new Error(`Disallowed prototype-polluting JSON Pointer segment '${seg}'.`);
    }
  }
}
