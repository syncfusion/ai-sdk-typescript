/**
 * Store error classification and handling utilities.
 *
 * Distinguishes between 404 NotFound errors (expected and safe to ignore) and
 * other errors (permission, network, server errors) that should be re-thrown or recorded.
 */

/**
 * Determines if an error represents a 404 Not Found response from the store.
 *
 * Checks multiple sources:
 * - HTTP status code property
 * - Error name/code strings
 * - Error message content
 *
 * @param error The error to classify
 * @returns true if the error represents a 404 Not Found; false otherwise
 *
 * @example
 * try {
 *   const history = await store.loadHistory(threadId);
 * } catch (err) {
 *   if (!isNotFoundError(err)) throw err; // Re-throw non-404 errors
 *   // Safe to proceed without history
 * }
 * @see {@link SfRunner}
 */
export function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const err = error as Record<string, unknown>;

  // Check HTTP status code
  if (err.status === 404 || err.statusCode === 404) return true;

  // Check error code property (e.g., "ENOTFOUND", "NotFound", "404")
  const code = String(err.code ?? err.errorCode ?? "").toLowerCase();
  if (code === "notfound" || code === "404" || code === "enotfound") return true;

  // Check error name property (e.g., "NotFoundError")
  const name = String(err.name ?? "").toLowerCase();
  if (name.includes("notfound") || name === "404") return true;

  // Check error message for 404 indicators
  const message = String(err.message ?? "").toLowerCase();
  if (message.includes("404") || message.includes("not found") || message.includes("no such") || message.includes("does not exist")) {
    return true;
  }

  return false;
}
