import type { TenantIdentityContext } from "../governance/tenant-identity.js";

/**
 * Who a run acts for. The runner reads `tenantId` and `userId`; other fields are passed on as they
 * are.
 * In .NET the same name is a different type: `RunnerIdentity` there is a record of `TenantId` and
 * `UserId` only.
 *
 * @see {@link TenantIdentityContext}
 * @see {@link GuardrailPipeline}
 * @see {@link ToolAuthorizationPolicy}
 */
export type RunnerIdentity = TenantIdentityContext & { tenantId?: string; userId?: string };
