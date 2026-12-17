// A copy of the HTTP error classification the runner needs. Providers owns the original
// (ProviderWireNormalizer); Core takes no Providers dependency.

/**
 * Classifies a failed HTTP call as a reason the runner can retry or fail on. `0` means the call
 * timed out.
 */
// A provider can send any number; a day is longer than any wait the SDK honors, and it keeps the
// value finite for JSON and spans.
const MAX_RETRY_AFTER_SECONDS = 86400;
function clampRetryAfter(seconds: number): number {
  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS);
}

// A whole number of seconds, rounded up, or null. The header is seconds ("120") or an HTTP date;
// without one, the body is
// searched for "try again in 1.2s" / "850ms" or "retry-after: 30". Taking the first small number
// instead read "gpt-4" as 4
// seconds and a date's day of the month as the wait.
function parseRetryAfterSeconds(header: string | number | null, body: string | null, nowMs: number): number | null {
  const text = header === null ? "" : String(header).trim();
  if (/^\d+(\.\d+)?$/.test(text)) return clampRetryAfter(Math.ceil(Number(text)));
  const at = text ? Date.parse(text) : Number.NaN;
  if (!Number.isNaN(at)) return clampRetryAfter(Math.max(0, Math.ceil((at - nowMs) / 1000)));
  const m = /(?:try again in|retry[-\s]?after[:\s])\s*(\d+(?:\.\d+)?)\s*(ms|milliseconds?)?/i.exec(body ?? "");
  if (!m) return null;
  return clampRetryAfter(Math.ceil(Number(m[1]) / (m[2] ? 1000 : 1)));
}

/**
 * Returns the classify http error.
 *
 * @param statusCode The status code.
 * @param responseBody The response body.
 * @param retryAfterHeader The retry after header.
 * @param nowMs The now, in milliseconds.
 * @see {@link SfRunner}
 */
export function classifyHttpError(statusCode: number, responseBody: string | null = null, retryAfterHeader: string | number | null = null, nowMs = Date.now()) {
  if (statusCode === 0) {
    return { reason: "Timeout", shouldTripCircuitBreaker: true, retryAfterSeconds: null };
  }
  if (statusCode === 401 || statusCode === 403) {
    return { reason: "AuthFailed", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
  }
  if (statusCode === 404) {
    return { reason: "ModelNotFound", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
  }
  if (statusCode === 429) {
    return { reason: "RateLimited", shouldTripCircuitBreaker: true, retryAfterSeconds: parseRetryAfterSeconds(retryAfterHeader, responseBody, nowMs) };
  }
  if (statusCode >= 500 && statusCode <= 599) {
    return { reason: "Upstream5xx", shouldTripCircuitBreaker: true, retryAfterSeconds: null };
  }
  if (statusCode === 400) {
    const bodyLower = String(responseBody ?? "").toLowerCase();
    if (bodyLower.includes("content_filter") || bodyLower.includes("responsibleaipolicyviolation")) {
      return { reason: "ContentFilterBlocked", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
    }
    if (
      bodyLower.includes("context length") ||
      bodyLower.includes("context_length_exceeded") ||
      bodyLower.includes("too many tokens") ||
      bodyLower.includes("maximum context") ||
      bodyLower.includes("prompt is too long")
    ) {
      return { reason: "ContextLengthExceeded", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
    }
    if (
      bodyLower.includes("does not exist") ||
      bodyLower.includes("model_not_found") ||
      bodyLower.includes("no such model") ||
      bodyLower.includes("not found") ||
      bodyLower.includes("unknown model")
    ) {
      return { reason: "ModelNotFound", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
    }
  }
  return { reason: "InvalidRequest", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
}
