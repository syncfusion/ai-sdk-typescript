/**
 * What the SSRF validator decided about a URL.
 *
 * @see {@link SsrfUrlValidator}
 */
export interface SsrfValidationResult {
  /**
   * `true` when the URL may be fetched.
   */
  isAllowed: boolean;
  /**
   * The reason code when it is refused, otherwise `null`.
   */
  errorCode: string | null;
  /**
   * A message when it is refused, otherwise `null`.
   */
  errorMessage: string | null;
  /**
   * The address to connect to, so a second lookup cannot change it. `null` when refused.
   */
  pinnedAddress: string | null;
  /**
   * Every address the host name resolved to.
   */
  resolvedAddresses: string[];
}

/**
 * Resolves the addresses of a host.
 *
 * @see {@link SsrfPinnedFetchOptions}
 * @see {@link SsrfUrlValidator}
 */
export type SsrfDnsResolver = (host: string) => string[] | Promise<string[]>;

/**
 * The options of a request that the SSRF validator pins to an address.
 *
 * @see {@link SsrfFetchHandler}
 * @see {@link SsrfUrlValidator}
 */
export type SsrfFetchOptions = RequestInit & {
  lookup?: (hostname: string, options: unknown, callback: unknown) => void;
  pinnedAddress?: string;
  originalHost?: string;
};

/**
 * Sends a request.
 *
 * @see {@link SsrfFetchOptions}
 * @see {@link SsrfPinnedFetchOptions}
 */
export type SsrfFetchHandler = (url: string, init: SsrfFetchOptions) => Promise<Response>;

/**
 * What the pinned fetch is configured with.
 *
 * @see {@link SsrfDnsResolver}
 * @see {@link SsrfFetchHandler}
 * @see {@link SsrfUrlValidator}
 */
export interface SsrfPinnedFetchOptions {
  /**
   * Resolves a host name to addresses. Default: the system resolver.
   */
  dnsResolver?: SsrfDnsResolver | null;
  /**
   * Sends the request instead of the built-in connection. A test can pass one.
   */
  fetchHandler?: SsrfFetchHandler;
}
