/**
 * Why a run failed.
 *
 * @see {@link ModelTurn}
 * @see {@link RunRecord}
 */
export type RunFailureKind =
  | "model_error"
  | "tool_error"
  | "timeout"
  | "schema_invalid"
  | "quota_exceeded"
  | "policy_blocked"
  | "verification_failed"
  | "interrupted";

/**
 * Why a run failed, as stored on the record.
 *
 * @see {@link RunRecord}
 */
export interface RunError {
  /**
   * The stable error code, such as `provider.rate_limited`.
   */
  code: string;
  /**
   * The redacted message, at most 2000 characters.
   */
  message: string;
  /**
   * The HTTP status of a provider failure, from 100 to 599.
   */
  statusCode?: number;
  /**
   * Whether the same call may succeed later.
   */
  retryable?: boolean;
}
