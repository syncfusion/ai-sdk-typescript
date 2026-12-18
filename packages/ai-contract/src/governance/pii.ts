// The PII and secret patterns that guardrails mask and eval scorers look for.
// It lives here, in the lowest layer, so ai-diagnostics and ai-governance can agree on it without
// depending on each other.

/**
 * The kinds of private data and secrets the shared detector finds.
 *
 * @see {@link PiiDetector}
 * @see {@link detectPiiKinds}
 */
export type PiiKind = "email" | "phone" | "card" | "iban" | "ssn" | "mac" | "apiKey" | "entropySecret";

/**
 * A check a match must pass to count, by name.
 *
 * @see {@link PiiDetector}
 */
export type PiiCheckKind = "luhn" | "iban" | "ssn";

/**
 * One detector: a pattern, written as data, and the check a match must pass.
 *
 * @see {@link PiiKind}
 * @see {@link PiiCheckKind}
 * @see {@link PII_DETECTORS}
 */
export interface PiiDetector {
  /**
   * The kind of data the pattern finds.
   */
  type: PiiKind;
  /**
   * The regular expression, as source text.
   */
  source: string;
  /**
   * The `RegExp` flags to build it with, such as `g` or `gi`.
   */
  flags: string;
  /**
   * A check a match must pass to count. Absent when any match counts.
   */
  check?: PiiCheckKind;
}

/**
 * The detectors, in the order guardrails apply them.
 *
 * @see {@link PiiDetector}
 */
export const PII_DETECTORS: readonly PiiDetector[] = Object.freeze([
  { type: "apiKey", source: String.raw`\bsk-[A-Za-z0-9_-]{16,128}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`\b(?:sk|pk|rk)[-_](?:live|test|proj)[-_][A-Za-z0-9]{12,}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`\bAKIA[0-9A-Z]{16}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`\bgh[pousr]_[A-Za-z0-9]{20,}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`\bxox[abprs]-[A-Za-z0-9-]{10,}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`\bAIza[0-9A-Za-z_-]{35}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`\bnpm_[A-Za-z0-9]{36}\b`, flags: "g" },
  { type: "apiKey", source: String.raw`-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----`, flags: "g" },
  { type: "apiKey", source: String.raw`\bBearer\s+[A-Za-z0-9._~+/=-]{16,512}`, flags: "gi" },
  { type: "apiKey", source: String.raw`\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token)\s*[=:]\s*\S{1,256}`, flags: "gi" },
  { type: "ssn", source: String.raw`\b\d{3}-\d{2}-\d{4}\b`, flags: "g", check: "ssn" },
  { type: "card", source: String.raw`\b(?:\d[ -]?){12,18}\d\b`, flags: "g", check: "luhn" },
  { type: "iban", source: String.raw`\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b`, flags: "g", check: "iban" },
  { type: "email", source: String.raw`(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}\b`, flags: "g" },
  { type: "phone", source: String.raw`\+\d{10,14}\b|\+\d{1,3}(?:[ .-]\d{2,5}){2,4}\b|(?<![\w.+-])\d{10}(?![\w-])|(?:\+\d{1,2}[ .-])?(?:\(\d{3}\)[ .-]?|\b\d{3}[ .-])\d{3}[ .-]\d{4}\b`, flags: "g" },
  { type: "mac", source: String.raw`\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b`, flags: "g" },
]);

/**
 * A word that looks like a random token: 20 or more key characters.
 */
const SECRET_SHAPE = /\b[A-Za-z0-9_-]{20,}\b/g;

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

function ibanValid(match: string): boolean {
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

function ssnValid(match: string): boolean {
  const [area, group, serial] = match.split("-");
  return area !== "000" && area !== "666" && area[0] !== "9" && group !== "00" && serial !== "0000";
}

function passes(check: PiiCheckKind | undefined, match: string): boolean {
  if (check === "luhn") {
    const digits = match.replace(/[ -]/g, "");
    return digits.length >= 13 && digits.length <= 19 && luhn(digits);
  }
  if (check === "iban") return ibanValid(match);
  if (check === "ssn") return ssnValid(match);
  return true;
}

function entropyOf(text: string): number {
  const counts = new Map<string, number>();
  for (const ch of text) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / text.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/**
 * Finds the kinds of private data and secrets in a text: email addresses, phone numbers, payment
 * cards that pass the Luhn check, IBANs, social security
 * numbers, MAC addresses, API keys and high-entropy tokens.
 *
 * @example
 * ```ts
 * import { detectPiiKinds } from "@syncfusion/ai-contract";
 *
 * console.log(detectPiiKinds("Mail ada@example.com")); // [ 'email' ]
 * ```
 *
 * @param text The text to look at.
 * @param options `entropy: false` skips the high-entropy token check, for structured text such as a
 * serialized record whose ids look random. `entropy` defaults to `true`; `options` defaults to
 * `{}`.
 * @returns The kinds that were found, each once, in detector order.
 * @see {@link PiiKind}
 */
export function detectPiiKinds(text: string, options: { entropy?: boolean } = {}): PiiKind[] {
  const found = new Set<PiiKind>();
  for (const detector of PII_DETECTORS) {
    if (found.has(detector.type)) continue;
    for (const match of text.matchAll(new RegExp(detector.source, detector.flags))) {
      if (passes(detector.check, match[0])) {
        found.add(detector.type);
        break;
      }
    }
  }
  if (options.entropy === false) return [...found];
  for (const match of text.matchAll(SECRET_SHAPE)) {
    if (entropyOf(match[0]) >= 2.5 && /\d/.test(match[0])) {
      found.add("entropySecret");
      break;
    }
  }
  return [...found];
}

const REDACTION_LABELS: Readonly<Record<PiiKind, string>> = Object.freeze({
  email: "EMAIL",
  phone: "PHONE",
  card: "CARD",
  iban: "IBAN",
  ssn: "SSN",
  mac: "MAC",
  apiKey: "SECRET",
  entropySecret: "SECRET",
});

/**
 * Replaces the private data and secrets that {@link detectPiiKinds} finds with a label such as
 * `[REDACTED:EMAIL]`.
 *
 * @example
 * ```ts
 * import { redactPii } from "@syncfusion/ai-contract";
 *
 * console.log(redactPii("Mail ada@example.com about it."));
 * // Mail [REDACTED:EMAIL] about it.
 * ```
 *
 * @param text The text to clean.
 * @param options `entropy: false` leaves high-entropy tokens alone. `entropy` defaults to `true`;
 * `options` defaults to `{}`.
 * @returns The text with every match replaced.
 * @see {@link detectPiiKinds}
 */
export function redactPii(text: string, options: { entropy?: boolean } = {}): string {
  let result = text;
  for (const detector of PII_DETECTORS) {
    result = result.replace(new RegExp(detector.source, detector.flags), (match) =>
      passes(detector.check, match) ? `[REDACTED:${REDACTION_LABELS[detector.type]}]` : match,
    );
  }
  if (options.entropy === false) return result;
  return result.replace(SECRET_SHAPE, (match) =>
    entropyOf(match) >= 2.5 && /\d/.test(match) ? `[REDACTED:${REDACTION_LABELS.entropySecret}]` : match,
  );
}
