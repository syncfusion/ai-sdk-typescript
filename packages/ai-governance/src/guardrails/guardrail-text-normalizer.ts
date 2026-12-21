export const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

const INLINE_COMMENT_SMUGGLE = /\/\*[^*]{0,512}\*\//g;

const STRING_CONCAT_SMUGGLE = /"\s*\+\s*"|'\s*\+\s*'/g;

const BASE64_CANDIDATE = /(?<![A-Za-z0-9+/])([A-Za-z0-9+/]{20,4096}={0,2})(?![A-Za-z0-9+/=])/g;

const CONFUSABLE_MAP = new Map([
  ["\u0430", "a"], ["\u0410", "A"], ["\u03B1", "a"], ["\u0391", "A"],
  ["\u0435", "e"], ["\u0415", "E"], ["\u03B5", "e"], ["\u0395", "E"],
  ["\u043E", "o"], ["\u041E", "O"], ["\u03BF", "o"], ["\u039F", "O"],
  ["\u0440", "p"], ["\u0420", "P"],
  ["\u0441", "c"], ["\u0421", "C"],
  ["\u0443", "y"], ["\u0423", "Y"],
  ["\u0445", "x"], ["\u0425", "X"],
  ["\u0456", "i"], ["\u0406", "I"], ["\u03B9", "i"], ["\u0399", "I"],
]);

export function normalizeObfuscation(text: string): string {
  let normalized = ZERO_WIDTH.test(text) ? text.replace(ZERO_WIDTH, "") : text;
  ZERO_WIDTH.lastIndex = 0;
  if (normalized.includes("/*")) normalized = normalized.replace(INLINE_COMMENT_SMUGGLE, "");
  if (normalized.includes("+")) normalized = normalized.replace(STRING_CONCAT_SMUGGLE, "");
  let out = "";
  for (const ch of normalized) {
    out += CONFUSABLE_MAP.get(ch) ?? ch;
  }
  return out;
}

export function decodeBase64Candidates(text: string): Array<{ raw: string; decoded: string }> {
  const decodedSegments: Array<{ raw: string; decoded: string }> = [];
  for (const m of text.matchAll(BASE64_CANDIDATE)) {
    const candidate = m[1];
    if (candidate.length % 4 !== 0) continue;
    try {
      const buf = Buffer.from(candidate, "base64");
      if (buf.length < 12) continue;
      const decoded = buf.toString("utf8");
      if (/^[\x09\x0A\x0D\x20-\x7E\u00A0-\uFFFF]+$/.test(decoded)) {
        decodedSegments.push({ raw: candidate, decoded });
      }
    } catch {
      // ignore invalid base64
    }
  }
  return decodedSegments;
}
