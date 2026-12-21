/**
 * How a failed provider call is classified.
 *
 * @see {@link ProviderTokenRecord}
 */
export type ProviderErrorClass =
  | "Timeout"
  | "AuthFailed"
  | "ModelNotFound"
  | "RateLimited"
  | "Upstream5xx"
  | "ContentFilterBlocked"
  | "ContextLengthExceeded"
  | "InvalidRequest";

/**
 * Whether a failure of this class is worth retrying: rate limits, 5xx answers and timeouts.
 *
 * @see {@link ProviderTokenRecord}
 */
export function isRetryableErrorClass(reason: ProviderErrorClass): boolean {
  return reason === "RateLimited" || reason === "Upstream5xx" || reason === "Timeout";
}
