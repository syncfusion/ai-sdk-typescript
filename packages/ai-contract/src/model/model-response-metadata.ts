import type { JsonValue } from "../canonical/json-value.js";

/**
 * Provider-only response data, keyed by provider kind. Not written to the run record.
 *
 * @see {@link JsonValue}
 * @see {@link ModelTurn}
 * @see {@link RunResult}
 */
export type ProviderMetadata = Readonly<Record<string, Readonly<Record<string, JsonValue>>>>;

/**
 * What a provider's response says about itself. Not written to the run record.
 *
 * @see {@link filterResponseHeaders}
 * @see {@link ModelTurn}
 * @see {@link RunResult}
 */
export interface ModelResponseMetadata {
  /**
   * The id the provider gave the response.
   */
  id?: string;
  /**
   * The model that answered.
   */
  modelId?: string;
  /**
   * When the provider created the response.
   */
  timestamp?: Date;
  /**
   * The response headers, without credentials: see {@link filterResponseHeaders}.
   */
  headers?: Record<string, string>;
}

const SECRET_HEADER = /key|token|secret/i;

const CREDENTIAL_HEADERS: ReadonlySet<string> = new Set(["authorization", "set-cookie", "cookie", "proxy-authorization"]);

/**
 * Removes the headers that can carry credentials: `authorization`, `set-cookie`, `cookie`,
 * `proxy-authorization` and
 * any name that contains `key`, `token` or `secret`, whatever the case.
 *
 * @example
 * ```ts
 * import { filterResponseHeaders } from "@syncfusion/ai-contract";
 *
 * const headers = filterResponseHeaders([
 *   ["Content-Type", "application/json"],
 *   ["Authorization", "Bearer secret"],
 *   ["X-Request-Id", "req-1"],
 * ]);
 * console.log(headers); // { 'content-type': 'application/json', 'x-request-id': 'req-1' }
 * ```
 *
 * @param headers The response headers.
 * @returns A copy with those headers removed, names in lower case.
 * @see {@link ModelResponseMetadata}
 */
export function filterResponseHeaders(headers: Iterable<readonly [string, string]>): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const [name, value] of headers) {
    const lower = name.toLowerCase();
    if (!CREDENTIAL_HEADERS.has(lower) && !SECRET_HEADER.test(lower)) kept[lower] = value;
  }
  return kept;
}
