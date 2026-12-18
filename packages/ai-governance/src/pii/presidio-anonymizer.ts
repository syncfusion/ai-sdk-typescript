import { sha256Hex } from "@syncfusion/ai-contract";

/**
 * A piece of text that the Presidio anonymizer found.
 *
 * @see {@link PresidioAnonymizationResult}
 * @see {@link PresidioAnonymizer}
 * @see {@link GuardrailStreamScanner}
 */
export interface PresidioEntitySpan {
  /**
   * Where the entity starts in the text.
   */
  start: number;
  /**
   * Where the entity ends in the text.
   */
  end: number;
  /**
   * The kind of entity, such as `EMAIL_ADDRESS`.
   */
  entityType: string;
  /**
   * How sure the detector is, from 0 to 1.
   */
  score?: number;
  /**
   * The text that was found.
   */
  rawValue: string;
}

/**
 * What the Presidio anonymizer did with a text.
 *
 * @see {@link PresidioEntitySpan}
 * @see {@link PresidioAnonymizer}
 */
export interface PresidioAnonymizationResult {
  /**
   * The text with entities replaced.
   */
  text: string;
  /**
   * `true` when an entity forced the text to be blocked.
   */
  isBlocked: boolean;
  /**
   * The entities that were found.
   */
  entities: PresidioEntitySpan[];
}

/**
 * The names that the anonymizer uses for kinds of private data, and the short names that map to
 * them (for example `SSN` is `US_SSN`).
 *
 * @type {Readonly<Record<string, string>>}
 * @see {@link PresidioAnonymizer}
 */
export const PRESIDIO_ENTITY_TYPE_MAPPING: Readonly<Record<string, string>> = Object.freeze({
  EMAIL: "EMAIL_ADDRESS",
  EMAIL_ADDRESS: "EMAIL_ADDRESS",
  PHONE: "PHONE_NUMBER",
  PHONE_NUMBER: "PHONE_NUMBER",
  CREDIT_CARD: "CREDIT_CARD",
  SSN: "US_SSN",
  US_SSN: "US_SSN",
  IBAN: "IBAN_CODE",
  IBAN_CODE: "IBAN_CODE",
  IP_ADDRESS: "IP_ADDRESS",
  MAC: "MAC_ADDRESS",
  MAC_ADDRESS: "MAC_ADDRESS",
  NATIONAL_ID: "UK_NIN",
  UK_NIN: "UK_NIN",
  SECRET_TOKEN: "SECRET_TOKEN",
  PERSON: "PERSON",
  LOCATION: "LOCATION",
  URL: "URL",
  MEDICAL_LICENSE: "MEDICAL_LICENSE",
  US_PASSPORT: "US_PASSPORT",
  US_DRIVER_LICENSE: "US_DRIVER_LICENSE",
  CRYPTO: "CRYPTO",
});

const EMAIL_RE = /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g;

const PHONE_RE = /(?<![A-Za-z0-9])(\+?\d{1,3}[\s\-.]?)?(\(?\d{2,4}\)?[\s\-.]?){2,4}\d{2,4}(?![A-Za-z0-9])/g;

const SSN_RE = /\b(?!000|666|9\d{2})\d{3}[\s\-.](?!00)\d{2}[\s\-.](?!0000)\d{4}\b/g;

const NIN_RE = /\b[A-CEGHJ-PR-TW-Z]{2}\d{6}[A-D]\b/g;

const CREDIT_CARD_RE = /\b(?:\d[\s\-]?){12,18}\d\b/g;

const IBAN_RE = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;

const MAC_ADDRESS_RE = /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g;

const SECRET_SHAPE_RE = /\b[A-Za-z0-9_\-]{20,}\b/g;

function validIbanMod97(match: string): boolean {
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

/**
 * Finds private data in text and hides it: email addresses, social security numbers, payment cards,
 * IBANs, phone numbers, MAC addresses, secret tokens and more.
 *
 * Detection uses patterns and checks (the Luhn check for cards, a checksum for IBANs, and how
 * random a token looks), so it works without any model or service. You choose
 * what to do with what is found: redact it, mask it but keep the last four characters, replace it
 * with a hash, or block the text.
 *
 *
 * @example
 * ```js
 * import { PresidioAnonymizer } from "@syncfusion/ai-governance";
 *
 * const input = "Mail ada@example.org about card 4111 1111 1111 1111";
 * const { text } = PresidioAnonymizer.anonymize(input, "redact");
 * // text is "Mail [REDACTED:EMAIL_ADDRESS] about card [REDACTED:CREDIT_CARD]"
 * ```
 * @see {@link PRESIDIO_ENTITY_TYPE_MAPPING}
 * @see {@link GuardrailStreamScanner}
 */
export class PresidioAnonymizer {
  /**
   * The default score at which a text counts as a prompt injection: `0.75`.
   *
   * @type {number}
   * @see {@link PresidioAnonymizer}
   */
  static defaultInjectionThreshold = 0.75;
  /**
   * The default score at which a text counts as a jailbreak attempt: `0.75`.
   *
   * @type {number}
   * @see {@link PresidioAnonymizer}
   */
  static defaultJailbreakThreshold = 0.75;
  /**
   * The default score at which a text counts as toxic: `0.70`.
   *
   * @type {number}
   * @see {@link PresidioAnonymizer}
   */
  static defaultToxicityThreshold = 0.70;
  /**
   * The default confidence at which a detected piece of private data is acted on: `0.60`.
   *
   * @type {number}
   * @see {@link PresidioAnonymizer}
   */
  static defaultPiiConfidenceThreshold = 0.60;
  /**
   * The default similarity at which an answer counts as leaking the system prompt: `0.85`.
   *
   * @type {number}
   * @see {@link PresidioAnonymizer}
   */
  static defaultLeakageSimilarityThreshold = 0.85;

  /**
   * Gives the standard name of a kind of private data.
   *
   * @param {string} entityType The kind, for example `SSN` or `EMAIL`.
   * @returns {string} The standard name, for example `US_SSN`. An unknown kind is returned in upper
   * case.
   * @see {@link PresidioAnonymizer}
   */
  static mapEntityType(entityType: unknown): string {
    const key = String(entityType ?? "UNKNOWN").toUpperCase();
    return PRESIDIO_ENTITY_TYPE_MAPPING[key] ?? key;
  }

  /**
   * Hides a value but keeps its last four letters or digits and the separators, for example
   * `****-****-****-1111`.
   *
   * @param {string} value The value.
   * @returns {string} The masked value.
   * @see {@link PresidioAnonymizer}
   */
  static maskKeepLast4(value: unknown): string {
    const text = String(value ?? "");
    let alnumCount = 0;
    for (let i = 0; i < text.length; i++) {
      if (/[A-Za-z0-9]/.test(text[i])) alnumCount++;
    }
    if (alnumCount <= 4) {
      return "*".repeat(text.length);
    }
    let seen = 0;
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (!/[A-Za-z0-9]/.test(ch)) {
        out += ch;
      } else {
        seen++;
        out += alnumCount - seen < 4 ? ch : "*";
      }
    }
    return out;
  }

  /**
   * Replaces a value with a short hash that is the same for the same value, so records can still be
   * matched without showing the value.
   *
   * @param {string} entityType The kind of data.
   * @param {string} value The value.
   * @returns {string} A text such as `[HASH:EMAIL_ADDRESS:1a2b3c4d]`.
   * @see {@link PresidioAnonymizer}
   * @internal
   */
  static hashEntity(entityType: unknown, value: unknown): string {
    const mapped = PresidioAnonymizer.mapEntityType(entityType);
    const hex10 = sha256Hex(String(value ?? "")).slice(0, 10);
    return `<${mapped}:${hex10}>`;
  }

  /**
   * Measures how random a text looks, in bits for each character. Keys and tokens score high.
   *
   * @param {string} text The text.
   * @returns {number} The entropy.
   * @see {@link PresidioAnonymizer}
   * @internal
   */
  static calculateShannonEntropy(text: unknown): number {
    const str = String(text ?? "");
    if (!str.length) return 0.0;
    const counts = new Int32Array(128);
    let distinct = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      const bucket = code < 128 ? code : 0;
      if (counts[bucket] === 0) distinct++;
      counts[bucket]++;
    }
    if (distinct === 0) return 0.0;
    const total = str.length;
    let entropy = 0.0;
    for (let i = 0; i < counts.length; i++) {
      if (counts[i] === 0) continue;
      const p = counts[i] / total;
      entropy -= p * Math.log2(p);
    }
    return entropy;
  }

  /**
   * Checks a number with the Luhn check that payment cards use.
   *
   * @param {string} candidate The digits. Spaces and hyphens are ignored.
   * @returns {boolean} `true` when the check passes.
   * @see {@link PresidioAnonymizer}
   */
  static isLuhnValid(candidate: unknown): boolean {
    const str = String(candidate ?? "");
    const digits: number[] = [];
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        if (digits.length >= 19) return false;
        digits.push(code - 48);
      }
    }
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let alt = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = digits[i];
      if (alt) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  /**
   * Chooses between spans of text that overlap: the first one wins, and then the longer one, and
   * then the one with the higher score.
   *
   * @param {Array<{start: number, end: number, entityType: string, score?: number}>} [spans] The
   * detected pieces.
   * @returns {object[]} The pieces that do not overlap, in order, with the standard type names.
   * @see {@link PresidioAnonymizer}
   * @see {@link PresidioEntitySpan}
   * @internal
   */
  static resolveOverlaps(spans: PresidioEntitySpan[] = []): PresidioEntitySpan[] {
    const sorted = [...spans].sort((a, b) => {
      if (a.start !== b.start) return a.start - b.start;
      const lenA = a.end - a.start;
      const lenB = b.end - b.start;
      if (lenA !== lenB) return lenB - lenA;
      return (b.score ?? 0) - (a.score ?? 0);
    });
    const resolved: PresidioEntitySpan[] = [];
    let lastEnd = -1;
    for (const span of sorted) {
      if (span.start < lastEnd) continue;
      resolved.push({
        ...span,
        entityType: PresidioAnonymizer.mapEntityType(span.entityType),
      });
      lastEnd = span.end;
    }
    return resolved;
  }

  /**
   * Finds private data in a text: email addresses, social security numbers, UK national insurance
   * numbers, payment card numbers, IBANs, MAC addresses, phone numbers and secret tokens.
   *
   * @param {string} text The text.
   * @returns {Array<{start: number, end: number, entityType: string, score: number, rawValue:
   * string}>} The pieces that were found.
   * @see {@link PresidioAnonymizer}
   * @see {@link PresidioEntitySpan}
   */
  static detectEntities(text: unknown): PresidioEntitySpan[] {
    const input = String(text ?? "");
    if (!input.length) return [];
    const raw: PresidioEntitySpan[] = [];
    const collect = (re: RegExp, entityType: string, score: number, accept?: (value: string) => boolean): void => {
      for (const m of input.matchAll(re)) {
        if (!accept || accept(m[0])) {
          raw.push({ start: m.index, end: m.index + m[0].length, entityType, score, rawValue: m[0] });
        }
      }
    };

    collect(EMAIL_RE, "EMAIL_ADDRESS", 0.95);
    collect(SSN_RE, "US_SSN", 0.95);
    collect(NIN_RE, "UK_NIN", 0.90);
    collect(CREDIT_CARD_RE, "CREDIT_CARD", 0.95, (v) => PresidioAnonymizer.isLuhnValid(v));
    collect(IBAN_RE, "IBAN_CODE", 0.90, (v) => validIbanMod97(v));
    collect(MAC_ADDRESS_RE, "MAC_ADDRESS", 0.90);
    collect(PHONE_RE, "PHONE_NUMBER", 0.80, (v) => v.replace(/\D/g, "").length >= 7);
    collect(SECRET_SHAPE_RE, "SECRET_TOKEN", 0.85, (v) => PresidioAnonymizer.calculateShannonEntropy(v) >= 2.5 && /\d/.test(v));

    return PresidioAnonymizer.resolveOverlaps(raw);
  }

  /**
   * Finds private data in a text and hides it, or refuses the text.
   *
   * @param {string} text The text.
   * @param {"redact" | "mask" | "mask_keep_last4" | "hash" | "block"} [strategy="redact"] What to
   * do. `redact` writes `[REDACTED:<TYPE>]`, `mask` keeps the last four characters, `hash` writes a
   * short hash, and `block` leaves the text as it is and reports it as blocked.
   * @param {object[] | null} [explicitSpans] Pieces to hide, when you found them yourself.
   * @returns {{text: string, blocked: boolean, entities: object[]}} The new text, whether it was
   * blocked, and what was found.
   * @see {@link PresidioAnonymizer}
   * @see {@link PresidioEntitySpan}
   * @see {@link PresidioAnonymizationResult}
   */
  static anonymize(text: unknown, strategy: string | null = "redact", explicitSpans: PresidioEntitySpan[] | null = null): PresidioAnonymizationResult {
    const input = String(text ?? "");
    const resolved = explicitSpans
      ? PresidioAnonymizer.resolveOverlaps(explicitSpans)
      : PresidioAnonymizer.detectEntities(input);

    if (resolved.length === 0) {
      return { text: input, isBlocked: false, entities: [] };
    }

    const normStrategy = String(strategy ?? "redact").toLowerCase();
    if (normStrategy === "block") {
      return { text: input, isBlocked: true, entities: resolved };
    }

    let out = input;
    for (let i = resolved.length - 1; i >= 0; i--) {
      const span = resolved[i];
      const mappedType = PresidioAnonymizer.mapEntityType(span.entityType);
      let replacement: string;
      if (normStrategy === "mask" || normStrategy === "mask_keep_last4") {
        replacement = PresidioAnonymizer.maskKeepLast4(span.rawValue);
      } else if (normStrategy === "hash") {
        replacement = PresidioAnonymizer.hashEntity(mappedType, span.rawValue);
      } else {
        replacement = `[REDACTED:${mappedType}]`;
      }
      out = out.slice(0, span.start) + replacement + out.slice(span.end);
    }

    return { text: out, isBlocked: false, entities: resolved };
  }
}
