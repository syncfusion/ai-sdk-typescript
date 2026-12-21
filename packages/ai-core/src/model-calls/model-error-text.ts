/** Builds the redacted error text and error codes recorded for a failed model call. */
import { redactCredentials } from "@syncfusion/ai-contract";
import type { AIError } from "@syncfusion/ai-contract";

/**
 * Defaults for `retry`: attempts per model call or router hop, first backoff, longest wait, and
 * jitter.
 */
/**
 * The error text a span may carry. A provider HTTP failure keeps only `<label> HTTP <status>`: its
 * body is the provider's
 * answer and can echo the prompt or user data. Any other error keeps its
 * credential-redacted message.
 *
 * @internal
 */
export function spanErrorMessage(error: AIError): string {
  const head = error.statusCode ? /^(.*? HTTP \d{3}):/.exec(error.message) : null;
  return redactCredentials(head ? head[1] : error.message);
}

/**
 * The longest `error.message` a record keeps.
 */
const MAX_ERROR_MESSAGE_LENGTH = 2000;

/** @internal */
export const HTTP_CLASS_CODES: Readonly<Record<string, string>> = {
  Timeout: "provider.timeout",
  AuthFailed: "provider.auth_rejected",
  ModelNotFound: "provider.model_not_found",
  RateLimited: "provider.rate_limited",
  Upstream5xx: "provider.server_error",
  ContentFilterBlocked: "provider.content_filtered",
  ContextLengthExceeded: "provider.context_length_exceeded",
  InvalidRequest: "provider.invalid_request",
};

/**
 * The message of a record's `error`: credentials removed, at most 2000 characters, never empty.
 *
 * @internal
 */
export function recordErrorMessage(text: string, fallback: string): string {
  const message = redactCredentials(text).slice(0, MAX_ERROR_MESSAGE_LENGTH);
  return message === "" ? fallback : message;
}
