const RFC1123_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/;

const RESERVED_SUBDOMAINS = new Set([
  "admin", "api", "auth", "login", "localhost", "internal",
  "support", "system", "root", "www", "mail", "status",
]);

/**
 * Checks the sub-domain that a tenant chooses: it must be a valid DNS label (lower case letters,
 * digits and hyphens, at most 63 characters) and must not be a reserved name such as `admin` or
 * `api`.
 *
 *
 * @example
 * ```js
 * SubDomainValidator.validate("acme"); // { isValid: true, errorCode: null }
 * SubDomainValidator.validate("admin"); // { isValid: false, errorCode: "RESERVED_SUBDOMAIN" }
 * ```
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export class SubDomainValidator {
  /**
   * The names that cannot be used as a sub-domain: `admin`, `api`, `auth`, `login`, `localhost`,
   * `internal`, `support`, `system`, `root`, `www`, `mail` and `status`.
   *
   * @type {ReadonlySet<string>}
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static reservedSubDomains = RESERVED_SUBDOMAINS;

  /**
   * Checks the name of a tenant's sub-domain.
   *
   * @param {string} subDomain The name.
   * @returns {{isValid: boolean, errorCode: string | null}} The result. The error code is
   * `EMPTY_SUBDOMAIN`, `RESERVED_SUBDOMAIN` or `INVALID_RFC1123_LABEL`.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static validate(subDomain: string | null | undefined): { isValid: boolean; errorCode: string | null } {
    if (!subDomain || !String(subDomain).trim()) {
      return { isValid: false, errorCode: "EMPTY_SUBDOMAIN" };
    }
    const normalized = String(subDomain).trim();
    if (RESERVED_SUBDOMAINS.has(normalized.toLowerCase())) {
      return { isValid: false, errorCode: "RESERVED_SUBDOMAIN" };
    }
    if (!RFC1123_LABEL_RE.test(normalized)) {
      return { isValid: false, errorCode: "INVALID_RFC1123_LABEL" };
    }
    return { isValid: true, errorCode: null };
  }
}
