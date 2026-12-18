import { computeCanonicalSha256 } from "@syncfusion/ai-contract";

/**
 * What a person decided about a tool call, as the validator keeps it.
 *
 * @see {@link ApprovalDecisionValidator}
 */
export interface ApprovalDecisionRecord {
  /**
   * The approval id.
   */
  id: string;
  /**
   * The tenant it was given for.
   */
  tenantId: string;
  /**
   * The user it was given for.
   */
  userId: string;
  /**
   * The connector it was given for.
   */
  connectorId: string;
  /**
   * The action it was given for.
   */
  actionId: string;
  /**
   * Where the approval stands. Only an approved one can be used.
   */
  status: ApprovalDecisionStatus;
  /**
   * When the approval stops working.
   */
  expiresAtUtc: string | Date;
  /**
   * A digest of the arguments it was given for.
   */
  argumentsDigest: string;
}

/**
 * Whether an approval decision is valid.
 *
 * @see {@link ApprovalDecisionValidator}
 */
export interface ApprovalDecisionValidationResult {
  /**
   * `true` when the approval was accepted and used up.
   */
  isValid: boolean;
  /**
   * The error code when it was refused, otherwise `null`.
   */
  errorCode: string | null;
  /**
   * A message when it was refused, otherwise `null`.
   */
  errorMessage: string | null;
}

/**
 * The states of an approval: `Pending`, `Approved`, `Denied`, `Consumed` and `Expired`.
 *
 * @see {@link ApprovalDecisionValidator}
 */
export const ApprovalDecisionStatus = Object.freeze({
  Pending: "Pending",
  Approved: "Approved",
  Denied: "Denied",
  Consumed: "Consumed",
  Expired: "Expired",
} as const);

/**
 * One of the five states of {@link ApprovalDecisionStatus}.
 *
 * @see {@link ApprovalDecisionStatus}
 */
export type ApprovalDecisionStatus = (typeof ApprovalDecisionStatus)[keyof typeof ApprovalDecisionStatus];

/**
 * Makes sure an approval that a person gave is used only once, and only for the action that they
 * approved.
 *
 * An approval is tied to a tenant, a user, a connector, an action and the exact arguments. Using it
 * for anything else fails, and an approval that was used up cannot be used again.
 *
 *
 * @example
 * ```js
 * const validator = new ApprovalDecisionValidator();
 * validator.registerDecision({ id: "ap-1", tenantId: "acme", userId: "u1", connectorId: "crm",
 *   actionId: "update", argumentsDigest: ApprovalDecisionValidator.computeArgumentsDigest(args),
 *   status: "Approved", expiresAtUtc });
 * validator.validateAndConsume("ap-1", "acme", "u1", "crm", "update", args).isValid; // true, once
 * ```
 * @see {@link ApprovalDecisionRecord}
 * @see {@link ApprovalDecisionValidationResult}
 */
export class ApprovalDecisionValidator {
  #records = new Map<string, ApprovalDecisionRecord>();
  // The size at which expired approvals are next removed. It doubles with the map, so removal costs
  // O(1) per approval on average.
  #pruneAt = 1024;

  /**
   * Computes the fingerprint of the arguments of an action.
   *
   * @param {object} args The arguments.
   * @returns {string} The SHA-256 of their canonical JSON.
   * @see {@link ApprovalDecisionValidator}
   */
  static computeArgumentsDigest(args: unknown): string {
    return computeCanonicalSha256(args ?? {});
  }

  /**
   * Remembers an approval that a person gave.
   *
   * @param {{approvalId: string, tenantId: string, userId: string, connectorId: string, actionId:
   * string, argumentsDigest: string, status: string, expiresAtUtc: string}} record The approval.
   * @throws {Error} When the approval has no id.
   * @see {@link ApprovalDecisionValidator}
   * @see {@link ApprovalDecisionRecord}
   */
  registerDecision(record: ApprovalDecisionRecord): void {
    if (!record || !record.id) {
      throw new Error("ApprovalId is required.");
    }
    this.#records.set(record.id, { ...record });
    if (this.#records.size >= this.#pruneAt) {
      // An approval is kept until it expires, so a second use in time is still told "Consumed". A
      // date that does not parse counts as expired.
      const nowMs = Date.now();
      for (const [id, kept] of this.#records) {
        if (!(new Date(kept.expiresAtUtc).getTime() > nowMs)) this.#records.delete(id);
      }
      this.#pruneAt = Math.max(1024, this.#records.size * 2);
    }
  }

  /**
   * Checks an approval and uses it up. An approval works once, for the tenant, user, connector,
   * action and arguments it was given for, and only before it expires.
   *
   * @param {string} approvalId The approval.
   * @param {string} tenantId The tenant of the action.
   * @param {string} userId The user of the action.
   * @param {string} connectorId The connector of the action.
   * @param {string} actionId The action.
   * @param {object} args The arguments of the action.
   * @param {Date | string} [nowUtc] The current time.
   * @returns {{isValid: boolean, errorCode: string | null, errorMessage: string | null}} The
   * result. Any mismatch gives `AM13-APPROVAL-INVALID` with a message.
   * @see {@link ApprovalDecisionValidator}
   * @see {@link ApprovalDecisionValidationResult}
   */
  validateAndConsume(approvalId: string | null | undefined, tenantId: string, userId: string, connectorId: string, actionId: string, args: unknown, nowUtc: Date | string = new Date()): ApprovalDecisionValidationResult {
    const invalid = (errorMessage: string): ApprovalDecisionValidationResult => ({ isValid: false, errorCode: "AM13-APPROVAL-INVALID", errorMessage });

    if (!approvalId || !String(approvalId).trim()) {
      return invalid("ApprovalId is required.");
    }
    const record = this.#records.get(approvalId);
    if (!record) {
      return invalid(`Approval decision '${approvalId}' was not found.`);
    }
    if (record.tenantId !== tenantId) {
      return invalid("Approval decision tenant mismatch.");
    }
    if (record.userId !== userId) {
      return invalid("Approval decision user mismatch.");
    }
    if (record.connectorId !== connectorId) {
      return invalid("Approval decision connector mismatch.");
    }
    if (record.actionId !== actionId) {
      return invalid("Approval decision action mismatch.");
    }
    if (record.status !== ApprovalDecisionStatus.Approved) {
      return invalid(`Approval decision status is '${record.status}' (expected Approved).`);
    }
    const expiresMs = new Date(record.expiresAtUtc).getTime();
    const nowMs = new Date(nowUtc).getTime();
    // A date that does not parse is NaN, and every comparison with NaN is false: treat it as
    // expired, never as valid.
    if (!(expiresMs > nowMs)) {
      return invalid("Approval decision has expired.");
    }
    const digest = ApprovalDecisionValidator.computeArgumentsDigest(args);
    if (record.argumentsDigest !== digest) {
      return invalid("Approval decision arguments digest mismatch.");
    }

    this.#records.set(approvalId, { ...record, status: ApprovalDecisionStatus.Consumed });
    return { isValid: true, errorCode: null, errorMessage: null };
  }
}
