import type { AIErrorCode } from "@syncfusion/ai-contract";
import { AIError, redactCredentials } from "@syncfusion/ai-contract";
import type { FetchFn } from "../connector/types.js";
import type { ProviderErrorClass } from "./error-class.js";
import { isRetryableErrorClass } from "./error-class.js";

export function isContentFilterHttpError(statusCode: number, errText: string) {
  if (statusCode !== 400 || !errText) return false;
  const lower = String(errText).toLowerCase();
  return lower.includes("content_filter") || lower.includes("responsibleaipolicyviolation");
}

export const HTTP_ERROR_CODES: Readonly<Record<ProviderErrorClass, AIErrorCode>> = {
  Timeout: "provider.unreachable",
  AuthFailed: "provider.auth_rejected",
  ModelNotFound: "provider.model_not_found",
  RateLimited: "provider.rate_limited",
  Upstream5xx: "provider.server_error",
  ContentFilterBlocked: "provider.content_filtered",
  ContextLengthExceeded: "provider.context_length_exceeded",
  InvalidRequest: "provider.invalid_request",
};

/**
 * Builds the error for a provider's failed HTTP answer: `<label> HTTP <status>: <body>`, with the
 * credentials and any
 * key-shaped text removed from the body. Every status gives an `AIError` with a code, `statusCode`,
 * `isRetryable` and, for a 429, `retryAfterSeconds`. Custom models and test doubles can use it to
 * fail the way the built-in providers do.
 *
 * @example
 * ```ts
 * throw createHttpError("OpenAI provider 'main'", 401, await res.text(), [apiKey]);
 * ```
 * @see {@link OpenAIProvider}
 */
export function createHttpError(
  label: string,
  status: number,
  body: string,
  credentials: ReadonlyArray<string | null | undefined> = [],
  retryAfterHeader: string | null = null,
): AIError {
  const message = `${label} HTTP ${status}: ${redactCredentials(body, credentials)}`;
  const { reason, retryAfterSeconds } = classifyHttpError(status, body, retryAfterHeader);
  const errorClass = reason as ProviderErrorClass;
  return new AIError(message, {
    code: HTTP_ERROR_CODES[errorClass],
    statusCode: status,
    isRetryable: isRetryableErrorClass(errorClass),
    ...(retryAfterSeconds === null ? {} : { retryAfterSeconds }),
  });
}

/**
 * Wraps fetch so a request that gets no answer fails as `provider.unreachable`. Aborts and timeouts
 * pass through.
 *
 * @internal
 */
export function reachableFetch(name: string, kind: string, fetchFn: FetchFn): FetchFn {
  return async (input, init) => {
    try {
      return await fetchFn(input, init);
    } catch (thrown) {
      if (!(thrown instanceof TypeError)) throw thrown;
      throw new AIError(`${redactCredentials(thrown.message)} (provider '${name}' (${kind}) could not be reached)`, {
        code: "provider.unreachable",
        statusCode: 0,
        isRetryable: true,
        cause: thrown,
      });
    }
  };
}

// A provider can send any number; a day is longer than any wait the SDK honors, and it keeps the
// value finite for JSON and spans.
export const MAX_RETRY_AFTER_SECONDS = 86400;

export function clampRetryAfter(seconds: number): number {
  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS);
}

// A whole number of seconds, rounded up, or null. The header is seconds ("120") or an HTTP date;
// without one, the body is
// searched for "try again in 1.2s" / "850ms" or "retry-after: 30". Taking the first small number
// instead read "gpt-4" as 4
// seconds and a date's day of the month as the wait.
export function parseRetryAfterSeconds(header: string | number | null, body: string | null, nowMs: number): number | null {
  const text = header === null ? "" : String(header).trim();
  if (/^\d+(\.\d+)?$/.test(text)) return clampRetryAfter(Math.ceil(Number(text)));
  const at = text ? Date.parse(text) : Number.NaN;
  if (!Number.isNaN(at)) return clampRetryAfter(Math.max(0, Math.ceil((at - nowMs) / 1000)));
  const m = /(?:try again in|retry[-\s]?after[:\s])\s*(\d+(?:\.\d+)?)\s*(milliseconds?|ms|seconds?|secs?|s|minutes?|mins?|hours?|hrs?|h)?(?![A-Za-z])/i.exec(body ?? "");
  if (!m) return null;
  const unit = (m[2] ?? "s").toLowerCase();
  const perUnit = unit.startsWith("ms") || unit.startsWith("milli") ? 0.001 : unit.startsWith("m") ? 60 : unit.startsWith("h") ? 3600 : 1;
  return clampRetryAfter(Math.ceil(Number(m[1]) * perUnit));
}

// Decides what an HTTP error means so `createHttpError` can set the code, retry flag and retry
// delay.
export function classifyHttpError(statusCode: number, responseBody: string | null = null, retryAfterHeader: unknown = null, nowMs = Date.now()) {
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
    return { reason: "RateLimited", shouldTripCircuitBreaker: true, retryAfterSeconds: parseRetryAfterSeconds(typeof retryAfterHeader === "string" || typeof retryAfterHeader === "number" ? retryAfterHeader : null, responseBody, nowMs) };
  }
  if (statusCode >= 500 && statusCode <= 599) {
    return { reason: "Upstream5xx", shouldTripCircuitBreaker: true, retryAfterSeconds: null };
  }
  if (statusCode === 400) {
    const reason = classifyBadRequestBody(String(responseBody ?? "").toLowerCase());
    if (reason) return { reason, shouldTripCircuitBreaker: false, retryAfterSeconds: null };
  }
  return { reason: "InvalidRequest", shouldTripCircuitBreaker: false, retryAfterSeconds: null };
}

function classifyBadRequestBody(bodyLower: string): string | null {
  if (bodyLower.includes("content_filter") || bodyLower.includes("responsibleaipolicyviolation")) return "ContentFilterBlocked";
  if (
    bodyLower.includes("context length") ||
    bodyLower.includes("context_length_exceeded") ||
    bodyLower.includes("too many tokens") ||
    bodyLower.includes("maximum context") ||
    bodyLower.includes("prompt is too long")
  ) {
    return "ContextLengthExceeded";
  }
  if (
    bodyLower.includes("does not exist") ||
    bodyLower.includes("model_not_found") ||
    bodyLower.includes("no such model") ||
    bodyLower.includes("not found") ||
    bodyLower.includes("unknown model")
  ) {
    return "ModelNotFound";
  }
  return null;
}
