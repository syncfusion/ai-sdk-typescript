import type { RunResult } from "../run-record/run-result.js";
import type { AIErrorCode } from "./error-codes.js";

/**
 * Where `docsUrl` points by default: the production AI SDK guide.
 *
 * @see {@link setAIDocsBaseUrl}
 */
export const DEFAULT_AI_DOCS_BASE_URL = "https://help.syncfusion.com/ai-sdk/";

let docsBaseUrl: string | null = DEFAULT_AI_DOCS_BASE_URL;

/**
 * Sets the base URL that `docsUrl` on new errors starts with, for example an internal mirror of the
 * guide.
 * Pass `null` to leave `docsUrl` out. The setting is process-wide.
 *
 * @example
 * ```ts
 * import { AIError, setAIDocsBaseUrl } from "@syncfusion/ai-contract";
 *
 * setAIDocsBaseUrl("docs.example.test/guide");
 * const error = new AIError("No key.", { code: "provider.credentials_missing" });
 * console.log(error.docsUrl); // docs.example.test/guide/errors/provider-credentials-missing/
 * setAIDocsBaseUrl(null);
 * ```
 *
 * @param baseUrl The new base URL; a trailing `/` is added when missing. `null` leaves `docsUrl`
 * out.
 * @see {@link getAIErrorDocsPath}
 */
export function setAIDocsBaseUrl(baseUrl: string | null): void {
  docsBaseUrl = baseUrl === null ? null : baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}

/**
 * The guide page for a code, relative to the guide root, as `docsPath` in error-codes.json.
 *
 * @example
 * ```ts
 * import { getAIErrorDocsPath } from "@syncfusion/ai-contract";
 *
 * console.log(getAIErrorDocsPath("provider.rate_limited")); // errors/provider-rate-limited/
 * ```
 *
 * @param code The error code.
 * @returns The path, such as `errors/provider-rate-limited/`.
 * @see {@link AIErrorCode}
 */
export function getAIErrorDocsPath(code: AIErrorCode): string {
  return `errors/${code.replace(/[._]/g, "-")}/`;
}

/**
 * Options for {@link AIError}.
 *
 * @see {@link AIErrorCode}
 * @see {@link RunResult}
 * @see {@link AIError}
 */
export interface AIErrorOptions extends ErrorOptions {
  /**
   * The stable code of the error.
   */
  code: AIErrorCode;
  /**
   * The HTTP status of a provider failure; `0` for a timeout or network failure. Defaults to none
   * (`undefined`).
   */
  statusCode?: number;
  /**
   * Whether the same call may succeed later.
   *
   * @defaultValue false
   */
  isRetryable?: boolean;
  /**
   * Seconds the provider asked the caller to wait, from `Retry-After`. Defaults to none
   * (`undefined`).
   */
  retryAfterSeconds?: number;
  /**
   * The result of the run that failed, so a caller can read `e.result.record`. Defaults to none
   * (`undefined`).
   */
  result?: RunResult;
}

/**
 * An SDK error with a stable code and a link to the page that explains it. The message starts with
 * the text the SDK
 * used before codes existed, so code that matches on the message keeps working.
 *
 * @example
 * ```ts
 * import { AIError } from "@syncfusion/ai-contract";
 *
 * try {
 *   throw new AIError("No key.", { code: "provider.credentials_missing" });
 * } catch (error) {
 *   if (error instanceof AIError) console.log(error.code, error.isRetryable);
 *   // provider.credentials_missing false
 * }
 * ```
 *
 * @see {@link AIErrorCode}
 * @see {@link RunResult}
 * @see {@link ToolErrorEvent}
 */
export class AIError extends Error {
  /**
   * The stable code of the error.
   *
   * @see {@link AIError}
   * @see {@link AIErrorCode}
   */
  readonly code: AIErrorCode;
  /**
   * The guide page that explains the code. `undefined` when the docs base URL was set to `null`.
   *
   * @see {@link AIError}
   */
  readonly docsUrl: string | undefined;
  /**
   * The HTTP status of a provider failure; `0` for a timeout or network failure. `undefined` for
   * other errors.
   *
   * @see {@link AIError}
   */
  readonly statusCode: number | undefined;
  /**
   * Whether the same call may succeed later.
   *
   * @see {@link AIError}
   */
  readonly isRetryable: boolean;
  /**
   * Seconds the provider asked the caller to wait. `undefined` when it did not ask.
   *
   * @see {@link AIError}
   */
  readonly retryAfterSeconds: number | undefined;
  /**
   * The result of the run that failed. `undefined` for errors that do not come from a run.
   *
   * @see {@link AIError}
   * @see {@link RunResult}
   */
  readonly result: RunResult | undefined;

  /**
   * @param message The error message.
   * @param options The code and the optional status, retry hint and cause.
   * @see {@link AIError}
   * @see {@link AIErrorOptions}
   */
  constructor(message: string, options: AIErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AIError";
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.isRetryable = options.isRetryable ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.result = options.result;
    this.docsUrl = docsBaseUrl === null ? undefined : `${docsBaseUrl}${getAIErrorDocsPath(options.code)}`;
  }
}
