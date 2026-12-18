/**
 * What the credential gate answers.
 *
 * @see {@link ExecutionCredentialGate}
 */
export interface ExecutionCredentialGateResult {
  /**
   * `true` when a credential was obtained.
   */
  isSuccessful: boolean;
  /**
   * The credential, or `null` when none was obtained.
   */
  accessToken: string | null;
  /**
   * The error code when it failed, otherwise `null`.
   */
  errorCode: string | null;
  /**
   * A message when it failed, otherwise `null`.
   */
  errorMessage: string | null;
}

/**
 * A credential from the vault.
 *
 * @see {@link ExecutionCredentialGate}
 */
export interface ExecutionCredentialFetchResult {
  /**
   * The credential from the vault.
   */
  accessToken: string;
  /**
   * The revision of the connection it came from, checked again after the fetch.
   */
  connectionRevision: unknown;
}

/**
 * Protects the moment when a credential is fetched from a vault: the vault is only contacted after
 * the call is allowed, and the credential is only
 * handed out if nothing changed while it was fetched (a "time of check to time of use" check).
 *
 * @example
 * ```ts
 * import { ExecutionCredentialGate } from "@syncfusion/ai-governance";
 *
 * const gate = new ExecutionCredentialGate();
 * const granted = await gate.acquireCredential(
 *   () => true,
 *   () => ({ accessToken: "vault-token", connectionRevision: "rev-1" }),
 *   (revision) => revision === "rev-1",
 * );
 * console.log(granted.isSuccessful, granted.accessToken); // true vault-token
 *
 * const denied = await gate.acquireCredential(
 *   () => false,
 *   () => { throw new Error("the vault is not contacted"); },
 *   () => true,
 * );
 * console.log(denied.isSuccessful, denied.errorCode); // false POLICY_DENIED_PRE_FETCH
 * ```
 *
 * @see {@link ExecutionCredentialFetchResult}
 * @see {@link ExecutionCredentialGateResult}
 */
export class ExecutionCredentialGate {
  /**
   * Gets a credential in a safe order: it asks for permission first, fetches the credential, and
   * then checks that nothing changed while it was fetched.
   *
   * @param {() => Promise<boolean>} preAuthorize Tells whether the call is allowed. The vault is
   * not contacted when it says no.
   * @param {() => Promise<{accessToken: string, connectionRevision: string}>} fetchCredential Gets
   * the credential from the vault.
   * @param {(connectionRevision: string) => Promise<boolean>} verifyPostFetchAndRevision Checks
   * that the connection and the permission are still the same.
   * @returns {Promise<{isSuccessful: boolean, accessToken: string | null, errorCode: string | null,
   * errorMessage: string | null}>} The result. The error code is `POLICY_DENIED_PRE_FETCH` or
   * `TOCTOU_REVISION_STALE`.
   * @see {@link ExecutionCredentialGate}
   * @see {@link ExecutionCredentialFetchResult}
   * @see {@link ExecutionCredentialGateResult}
   */
  async acquireCredential(preAuthorize: () => boolean | Promise<boolean>, fetchCredential: () => ExecutionCredentialFetchResult | Promise<ExecutionCredentialFetchResult>, verifyPostFetchAndRevision: (connectionRevision: unknown) => boolean | Promise<boolean>): Promise<ExecutionCredentialGateResult> {
    if (!(await preAuthorize())) {
      return {
        isSuccessful: false,
        accessToken: null,
        errorCode: "POLICY_DENIED_PRE_FETCH",
        errorMessage: "Authorization failed before credential fetch; vault was not contacted.",
      };
    }

    const fetched = await fetchCredential();
    if (!(await verifyPostFetchAndRevision(fetched.connectionRevision))) {
      return {
        isSuccessful: false,
        accessToken: null,
        errorCode: "TOCTOU_REVISION_STALE",
        errorMessage: "Connection revision or authorization changed during credential acquisition.",
      };
    }

    return {
      isSuccessful: true,
      accessToken: fetched.accessToken,
      errorCode: null,
      errorMessage: null,
    };
  }
}
