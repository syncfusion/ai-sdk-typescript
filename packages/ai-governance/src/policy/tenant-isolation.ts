import { computeCanonicalSha256 } from "@syncfusion/ai-contract";

/**
 * The value of a tenant mode.
 *
 * @see {@link McpServerOptions}
 */
export type TenantIsolationKind = "Optional" | "Enforced";

type TenantMode = TenantIsolationKind;

/**
 * Whether the application keeps tenants apart strictly: `Enforced` (every request needs a tenant)
 * or `Optional`.
 *
 * @type {Readonly<{Optional: string, Enforced: string}>}
 * @see {@link TenantIsolationGuard}
 */
export const TenantIsolationMode: Readonly<{ Optional: "Optional"; Enforced: "Enforced" }> = Object.freeze({
  Optional: "Optional",
  Enforced: "Enforced",
});

/**
 * The error that is thrown when code tries to reach the data of another tenant, or runs without a
 * tenant when one is required.
 *
 * @example
 * ```ts
 * import { TenantIsolationGuard, TenantIsolationViolationError } from "@syncfusion/ai-governance";
 *
 * try {
 *   TenantIsolationGuard.ensureSameTenant("tenant-a", "tenant-b");
 * } catch (error) {
 *   console.log(error instanceof TenantIsolationViolationError); // true
 *   console.log((error as Error).message); // Cross-tenant access denied between ...
 * }
 * ```
 *
 * @extends Error
 * @see {@link TenantIsolationGuard}
 * @see {@link ComplianceAuditInMemorySink}
 * @see {@link ComplianceAuditFileSink}
 */
export class TenantIsolationViolationError extends Error {
  /**
   * @param {string} message What was refused.
   * @see {@link TenantIsolationViolationError}
   */
  constructor(message: string) {
    super(message);
    this.name = "TenantIsolationViolationError";
  }
}

/**
 * Helpers that keep the data of tenants apart: they check that a tenant is present, that two
 * tenants are the same, and that cache keys cannot
 * collide across tenants.
 *
 * @example
 * ```js
 * TenantIsolationGuard.requireTenantId("acme"); // "acme"
 * TenantIsolationGuard.ensureSameTenant("acme", "globex"); // throws TenantIsolationViolationError
 * ```
 * @see {@link TenantIsolationViolationError}
 * @see {@link TenantIsolationMode}
 */
export const TenantIsolationGuard = {
  /**
   * Makes sure that a tenant id is present when tenants are enforced.
   *
   * @param {string | null | undefined} tenantId The tenant.
   * @param {"Optional" | "Enforced"} [mode="Enforced"] How strict to be.
   * @returns {string} The tenant id, or an empty text when it is missing and tenants are optional.
   * @throws {TenantIsolationViolationError} When the tenant is missing and tenants are enforced.
   */
  requireTenantId(tenantId: string | null | undefined, mode: TenantMode = TenantIsolationMode.Enforced): string {
    if (mode === TenantIsolationMode.Enforced && (!tenantId || !String(tenantId).trim())) {
      throw new TenantIsolationViolationError("TenantId is required when TenantIsolationMode is Enforced.");
    }
    return tenantId ?? "";
  },

  /**
   * Makes sure that two tenant ids are the same.
   *
   * @param {string} expectedTenantId The tenant that owns the data.
   * @param {string} actualTenantId The tenant that asks for it.
   * @param {"Optional" | "Enforced"} [mode="Enforced"] How strict to be.
   * @throws {TenantIsolationViolationError} When the tenants differ.
   */
  ensureSameTenant(expectedTenantId: string | null | undefined, actualTenantId: string | null | undefined, mode: TenantMode = TenantIsolationMode.Enforced): void {
    if (mode === TenantIsolationMode.Enforced) {
      const expected = this.requireTenantId(expectedTenantId, mode);
      const actual = this.requireTenantId(actualTenantId, mode);
      if (expected !== actual) {
        throw new TenantIsolationViolationError(`Cross-tenant access denied between '${expected}' and '${actual}'.`);
      }
    } else if (expectedTenantId && actualTenantId && expectedTenantId !== actualTenantId) {
      throw new TenantIsolationViolationError(`Cross-tenant access denied between '${expectedTenantId}' and '${actualTenantId}'.`);
    }
  },

  /**
   * Adds the tenant to the scope of a cache key, as `tenant:<id>:<scope>`.
   *
   * @param {string} tenantId The tenant.
   * @param {string} [scope] The scope.
   * @param {"Optional" | "Enforced"} [mode="Enforced"] How strict to be.
   * @returns {string} The scope with the tenant.
   * @throws {TenantIsolationViolationError} When the tenant is missing and tenants are enforced.
   */
  prefixCacheScope(tenantId: string | null | undefined, scope: string | undefined = "", mode: TenantMode = TenantIsolationMode.Enforced): string {
    const validTenant = this.requireTenantId(tenantId, mode);
    if (!validTenant || !String(validTenant).trim()) return scope ?? "";
    return scope ? `tenant:${validTenant}:${scope}` : `tenant:${validTenant}:`;
  },

  /**
   * Computes the key of a cache entry, so the same request from two tenants gets two different
   * keys.
   *
   * @param {string} tenantId The tenant.
   * @param {{intent?: string, toolSetRevision?: string, modelId?: string, scope?: string,
   * knowledgeRevision?: string, contextFingerprint?: string}} [keyParts] The parts of the key.
   * @param {"Optional" | "Enforced"} [mode="Enforced"] How strict to be.
   * @returns {string} A 64 character hash.
   */
  computeCacheKeyHash(tenantId: string | null | undefined, keyParts: Record<string, unknown> = {}, mode: TenantMode = TenantIsolationMode.Enforced): string {
    const prefixedScope = this.prefixCacheScope(tenantId, keyParts.scope as string | undefined, mode);
    const merged: Record<string, unknown> = { ...keyParts, scope: prefixedScope };
    const normalized: Record<string, string> = {};
    for (const k of ["intent", "toolSetRevision", "modelId", "scope", "knowledgeRevision", "contextFingerprint"]) {
      if (merged[k] !== undefined && merged[k] !== null && merged[k] !== "") normalized[k] = String(merged[k]);
    }
    return computeCanonicalSha256(normalized);
  },
};
