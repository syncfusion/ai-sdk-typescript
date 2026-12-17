import type { GuardrailFinding, PiiKind } from "@syncfusion/ai-contract";
import { PII_DETECTORS } from "@syncfusion/ai-contract";
import type { GuardrailOptions, GuardrailPseudonymState, GuardrailRecognizerDescriptor } from "./guardrail-types.js";

export function compileCustomPatterns(options: GuardrailOptions): GuardrailRecognizerDescriptor[] {
  return (options._compiledCustomPatterns ?? (options.customPatterns ?? []).map((cp): GuardrailRecognizerDescriptor => ({
    ruleId: cp.name.startsWith("custom.") ? cp.name : `custom.${cp.name}`,
    category: "PII",
    severity: "Medium",
    token: cp.token,
    isReversible: cp.reversible ?? true,
    patterns: [cp.pattern instanceof RegExp ? new RegExp(cp.pattern.source, cp.pattern.flags.includes("g") ? cp.pattern.flags : `${cp.pattern.flags}g`) : new RegExp(cp.pattern, "g")],
  })));
}

const SENSITIVE_KEY = /password|secret|token|ssn|card/i;

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function validSsn(match: string): boolean {
  const [area, group, serial] = match.split("-");
  return area !== "000" && area !== "666" && area[0] !== "9" && group !== "00" && serial !== "0000";
}

function validCard(match: string): boolean {
  const digits = match.replace(/[ -]/g, "");
  return digits.length >= 13 && digits.length <= 19 && luhn(digits);
}

function validIban(match: string): boolean {
  const compact = match.replace(/ /g, "");
  if (compact.length < 15 || compact.length > 34) return false;
  let remainder = 0;
  for (const ch of compact.slice(4) + compact.slice(0, 4)) {
    const code = ch.charCodeAt(0);
    const value = code >= 65 ? String(code - 55) : ch;
    for (const digit of value) remainder = (remainder * 10 + (digit.charCodeAt(0) - 48)) % 97;
  }
  return remainder === 1;
}

// The patterns come from the shared table in @syncfusion/ai-contract, so eval scorers and
// guardrails detect the same things.
function patternsOf(type: PiiKind): RegExp[] {
  return PII_DETECTORS.filter((detector) => detector.type === type).map((detector) => new RegExp(detector.source, detector.flags));
}

// Applied in this order. Each recognizer has one rule id and one redaction token.
export const RECOGNIZERS: GuardrailRecognizerDescriptor[] = [
  {
    ruleId: "secret.credential",
    category: "Secret",
    severity: "High",
    token: "SECRET",
    isReversible: false,
    patterns: patternsOf("apiKey"),
  },
  { ruleId: "pii.us_ssn", category: "PII", severity: "High", token: "SSN", isReversible: true, patterns: patternsOf("ssn"), isValid: validSsn },
  { ruleId: "pii.credit_card", category: "PII", severity: "High", token: "CARD", isReversible: true, patterns: patternsOf("card"), isValid: validCard },
  { ruleId: "pii.iban", category: "PII", severity: "Medium", token: "IBAN", isReversible: true, patterns: patternsOf("iban"), isValid: validIban },
  { ruleId: "pii.email", category: "PII", severity: "Medium", token: "EMAIL", isReversible: true, patterns: patternsOf("email") },
  { ruleId: "pii.phone", category: "PII", severity: "Medium", token: "PHONE", isReversible: true, patterns: patternsOf("phone") },
  { ruleId: "pii.mac_address", category: "PII", severity: "Low", token: "MAC", isReversible: true, patterns: patternsOf("mac") },
];

export function maskPii(text: string, recognizers: GuardrailRecognizerDescriptor[] = RECOGNIZERS, pseudonymState: GuardrailPseudonymState | null = null): { text: string; findings: GuardrailFinding[] } {
  const findings: GuardrailFinding[] = [];
  let out = text;
  for (const recognizer of recognizers) {
    let count = 0;
    for (const pattern of recognizer.patterns) {
      out = out.replace(pattern, (match: string) => {
        if (recognizer.isValid && !recognizer.isValid(match)) return match;
        count++;
        if (pseudonymState && recognizer.isReversible !== false) {
          let placeholder = pseudonymState.rawToPseudonym.get(match);
          if (!placeholder) {
            const next = (pseudonymState.counters.get(recognizer.token) ?? 0) + 1;
            pseudonymState.counters.set(recognizer.token, next);
            placeholder = `<PII:${recognizer.token}_${next}>`;
            pseudonymState.rawToPseudonym.set(match, placeholder);
            pseudonymState.pseudonymToRaw.set(placeholder, match);
          }
          return placeholder;
        }
        return `[REDACTED:${recognizer.token}]`;
      });
    }
    if (count > 0) {
      findings.push({
        ruleId: recognizer.ruleId,
        category: recognizer.category,
        severity: recognizer.severity,
        actionTaken: "Mask",
        description: `Masked ${count} occurrence(s) matching ${recognizer.ruleId}.`,
      });
    }
  }
  return { text: out, findings };
}

export function redactValue(value: unknown, recognizers: GuardrailRecognizerDescriptor[] = RECOGNIZERS): unknown {
  if (typeof value === "string") return maskPii(value, recognizers, null).text;
  if (Array.isArray(value)) return value.map((item) => redactValue(item, recognizers));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]): [string, unknown] => {
        if (SENSITIVE_KEY.test(key) && (typeof inner === "string" || typeof inner === "number")) {
          const token = /ssn/i.test(key) ? "SSN" : /card/i.test(key) ? "CARD" : "SECRET";
          return [key, `[REDACTED:${token}]`];
        }
        return [key, redactValue(inner, recognizers)];
      }),
    );
  }
  return value;
}
