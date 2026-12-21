import { promises as dnsPromises } from "node:dns";
import { isIP } from "node:net";
import type { SsrfValidationResult, SsrfDnsResolver, SsrfFetchOptions, SsrfPinnedFetchOptions } from "./ssrf-types.js";
import { BLOCKED_HOSTNAMES, parseIpv4ToUint, isBlockedIpv4Uint, isBlockedIpv6Bytes, parseIpv6ToBytes } from "./ssrf-ip-ranges.js";
import { pinnedRequest } from "./ssrf-transport.js";

/**
 * Protects against server-side request forgery (SSRF): it stops your server from being tricked into
 * calling internal addresses.
 *
 * Use {@link SsrfUrlValidator.fetchPinned} (or {@link SsrfUrlValidator.createPinnedFetch}) when
 * your server calls an address that a user or a model
 * gave. It refuses internal names, private and reserved IP addresses, and cloud metadata addresses,
 * and connects to the address that it checked, so the name
 * cannot be changed between the check and the call.
 *
 *
 * @example
 * ```js
 * const safeFetch = SsrfUrlValidator.createPinnedFetch();
 * const response = await safeFetch(userSuppliedAddress);
 * ```
 * @see {@link SsrfDnsResolver}
 * @see {@link SsrfValidationResult}
 */
export class SsrfUrlValidator {
  /**
   * Tells whether an IP address must not be called: private, loopback, link-local, carrier,
   * documentation, multicast and reserved ranges, for IPv4 and IPv6.
   *
   * @param {string} ipString The address.
   * @returns {boolean} `true` when it is blocked. An empty or invalid address is blocked.
   * @see {@link SsrfUrlValidator}
   */
  static isBlockedIPAddress(ipString: unknown): boolean {
    if (!ipString || !String(ipString).trim()) return true;
    const clean = String(ipString).trim().replace(/^\[|\]$/g, "").toLowerCase();
    const v4Uint = parseIpv4ToUint(clean);
    if (v4Uint !== null) {
      return isBlockedIpv4Uint(v4Uint);
    }

    const bytes = parseIpv6ToBytes(clean);
    if (!bytes) return true;

    return isBlockedIpv6Bytes(bytes);
  }

  /**
   * Checks an address before the server calls it. The address must be `http` or `https`, the name
   * must not be a known internal name, and every IP
   * address that the name resolves to must be allowed.
   *
   * @param {string} url The address.
   * @param {((hostname: string) => Promise<string[]>) | null} [dnsResolver] Resolves a name to IP
   * addresses. The system resolver is used when it is left out.
   * @returns {Promise<{isAllowed: boolean, errorCode: string | null, errorMessage: string | null,
   * pinnedAddress: string | null, resolvedAddresses: string[]}>} The result, with the address to
   * connect to.
   * @see {@link SsrfUrlValidator}
   * @see {@link SsrfDnsResolver}
   * @see {@link SsrfValidationResult}
   */
  static async validate(url: unknown, dnsResolver: SsrfDnsResolver | null = null): Promise<SsrfValidationResult> {
    let parsed: URL;
    try {
      parsed = new URL(String(url ?? ""));
    } catch {
      return {
        isAllowed: false,
        errorCode: "INVALID_URL",
        errorMessage: "URL must be a valid absolute URI.",
        pinnedAddress: null,
        resolvedAddresses: [],
      };
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        isAllowed: false,
        errorCode: "UNSUPPORTED_PROTOCOL",
        errorMessage: `Protocol '${parsed.protocol}' is not allowed; only http and https are permitted.`,
        pinnedAddress: null,
        resolvedAddresses: [],
      };
    }

    const host = parsed.hostname.trim().replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
    if (!host) {
      return {
        isAllowed: false,
        errorCode: "INVALID_HOST",
        errorMessage: "URL hostname is empty.",
        pinnedAddress: null,
        resolvedAddresses: [],
      };
    }

    if (
      BLOCKED_HOSTNAMES.has(host) ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return {
        isAllowed: false,
        errorCode: "BLOCKED_HOSTNAME",
        errorMessage: `Hostname '${host}' is blocked by SSRF policy.`,
        pinnedAddress: null,
        resolvedAddresses: [],
      };
    }

    if (isIP(host) !== 0 || parseIpv4ToUint(host) !== null) {
      if (SsrfUrlValidator.isBlockedIPAddress(host)) {
        return {
          isAllowed: false,
          errorCode: "BLOCKED_IP_CIDR",
          errorMessage: `IP address '${host}' is in a private or reserved CIDR range.`,
          pinnedAddress: null,
          resolvedAddresses: [],
        };
      }
      return {
        isAllowed: true,
        errorCode: null,
        errorMessage: null,
        pinnedAddress: host,
        resolvedAddresses: [host],
      };
    }

    return validateResolved(host, dnsResolver);
  }

  /**
   * Makes a `fetch` that checks every address first, and connects only to the address that was
   * checked.
   *
   * @param {object} [options]
   * @param {Function | null} [options.dnsResolver] Resolves names.
   * @param {Function} [options.fetchHandler] Sends the request instead of the built-in connection.
   * It gets the URL with the checked IP address as its host, plus
   * `pinnedAddress`, `originalHost` and a `lookup` that returns that address, and must connect to
   * that address. Left out, the built-in connection keeps the hostname
   *   (so HTTPS checks the certificate for it) and connects to the checked address.
   * @returns {(url: string, init?: object) => Promise<Response>} The safe `fetch`.
   * @see {@link SsrfUrlValidator}
   * @see {@link SsrfPinnedFetchOptions}
   */
  static createPinnedFetch({ dnsResolver = null, fetchHandler: fetchImpl }: SsrfPinnedFetchOptions = {}) {
    return async (url: string | URL, init: SsrfFetchOptions = {}) => SsrfUrlValidator.fetchPinned(url, init, { dnsResolver, fetchHandler: fetchImpl });
  }

  /**
   * Calls an address safely: it checks the address, connects to the IP address that was checked (so
   * the name cannot change between the check and the call), and does not follow redirects.
   *
   * @param {string} url The address.
   * @param {object} [init] The options of `fetch`.
   * @param {object} [options]
   * @param {Function | null} [options.dnsResolver] Resolves names.
   * @param {Function} [options.fetchHandler] Sends the request instead of the built-in connection.
   * See {@link SsrfUrlValidator.createPinnedFetch}.
   * @returns {Promise<Response>} The response.
   * @throws {Error} When the address is blocked. The error has a `code` that says why.
   * @see {@link SsrfUrlValidator}
   * @see {@link SsrfFetchOptions}
   * @see {@link SsrfPinnedFetchOptions}
   */
  static async fetchPinned(url: string | URL, init: SsrfFetchOptions = {}, { dnsResolver = null, fetchHandler: fetchImpl }: SsrfPinnedFetchOptions = {}): Promise<Response> {
    const validation = await SsrfUrlValidator.validate(url, dnsResolver);
    if (!validation.isAllowed || !validation.pinnedAddress) {
      throw Object.assign(
        new Error(`SSRF policy blocked request to '${url}' (${validation.errorCode}): ${validation.errorMessage}`),
        { code: validation.errorCode },
      );
    }

    const parsed = new URL(String(url));
    const pinnedIp = validation.pinnedAddress;
    // Without a handler, connect to the checked address but keep the hostname, so TLS checks the
    // certificate for that name.
    if (!fetchImpl) return pinnedRequest(parsed, pinnedIp, init);
    const pinnedHostSegment = isIP(pinnedIp) === 6 ? `[${pinnedIp}]` : pinnedIp;
    const pinnedUrl = new URL(parsed.toString());
    pinnedUrl.hostname = pinnedHostSegment;

    const headers = new Headers(init?.headers ?? {});
    if (!headers.has("host")) {
      headers.set("host", parsed.host);
    }

    const family = isIP(pinnedIp) === 6 ? 6 : 4;
    const ssrfLookup = (_hostname: string, options: unknown, callback: unknown) => {
      const cb = (typeof options === "function" ? options : callback) as ((...args: unknown[]) => void) | undefined;
      const opts = (typeof options === "object" && options !== null ? options : {}) as { all?: boolean };
      if (typeof cb !== "function") return;
      if (opts.all) {
        cb(null, [{ address: pinnedIp, family }]);
      } else {
        cb(null, pinnedIp, family);
      }
    };

    return fetchImpl(pinnedUrl.toString(), {
      ...init,
      redirect: "manual",
      headers,
      lookup: ssrfLookup,
      pinnedAddress: pinnedIp,
      originalHost: parsed.hostname,
    });
  }
}

async function validateResolved(host: string, dnsResolver: SsrfDnsResolver | null): Promise<SsrfValidationResult> {
  let resolvedIps: string[];
  if (typeof dnsResolver === "function") {
    resolvedIps = await dnsResolver(host);
  } else {
    try {
      const records = await dnsPromises.lookup(host, { all: true });
      resolvedIps = records.map((r) => r.address);
    } catch (err) {
      return {
        isAllowed: false,
        errorCode: "DNS_LOOKUP_FAILED",
        errorMessage: `DNS resolution failed for '${host}': ${err instanceof Error ? err.message : String(err)}`,
        pinnedAddress: null,
        resolvedAddresses: [],
      };
    }
  }

  if (!Array.isArray(resolvedIps) || resolvedIps.length === 0) {
    return {
      isAllowed: false,
      errorCode: "DNS_NO_RECORDS",
      errorMessage: `DNS resolution returned no A/AAAA records for '${host}'.`,
      pinnedAddress: null,
      resolvedAddresses: [],
    };
  }

  for (const ip of resolvedIps) {
    if (SsrfUrlValidator.isBlockedIPAddress(ip)) {
      return {
        isAllowed: false,
        errorCode: "DNS_REBINDING_BLOCKED",
        errorMessage: `DNS record '${ip}' for host '${host}' resolves to a private or reserved CIDR range.`,
        pinnedAddress: null,
        resolvedAddresses: [],
      };
    }
  }

  return {
    isAllowed: true,
    errorCode: null,
    errorMessage: null,
    pinnedAddress: resolvedIps[0],
    resolvedAddresses: [...resolvedIps],
  };
}
