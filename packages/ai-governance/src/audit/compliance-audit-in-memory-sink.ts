import { canonicalizeJson, sha256Hex } from "@syncfusion/ai-contract";
import { VALID_AUDIT_EVENTS } from "./audit-types.js";
import type { ComplianceAuditRecord, ComplianceAuditStoredRecord } from "./audit-types.js";
import { TenantIsolationViolationError } from "../policy/tenant-isolation.js";

/**
 * Keeps the compliance audit trail in memory, as a chain of records for each tenant. Each record
 * carries the SHA-256 hash of the record before it, so any
 * change, removal or reordering can be found later.
 *
 * Use it for tests and demos. A production system uses a durable sink, such as
 * {@link ComplianceAuditFileSink}.
 *
 *
 * @example
 * ```js
 * import { ComplianceAuditInMemorySink } from "@syncfusion/ai-governance";
 *
 * const sink = new ComplianceAuditInMemorySink();
 * await sink.writeAuditRecord({ auditId: "a1", timestampUtc: new Date(), tenantId: "acme",
 *   userId: "u1", runId: "r1", eventType: "ToolExecuted", payloadSha256: "..." });
 * await sink.verifyHashChainIntegrity("acme"); // true
 * ```
 * @see {@link ComplianceAuditStoredRecord}
 * @see {@link ComplianceAuditRecord}
 * @see {@link ComplianceAuditFileSink}
 */
export class ComplianceAuditInMemorySink {
  /**
   * The hash that starts every chain: 64 zeros.
   *
   * @type {string}
   * @see {@link ComplianceAuditInMemorySink}
   */
  static genesisHash = "0".repeat(64);
  #chains = new Map<string, ComplianceAuditStoredRecord[]>();

  /**
   * Computes the hash of an audit record, from its fields and the hash of the record before it.
   *
   * @param {object} record The record.
   * @param {string} previousRecordSha256 The hash of the record before it.
   * @returns {string} The SHA-256 hash as hex.
   * @see {@link ComplianceAuditInMemorySink}
   * @see {@link ComplianceAuditRecord}
   * @internal
   */
  static computeRecordHash(record: ComplianceAuditRecord, previousRecordSha256: string): string {
    const withoutHash = {
      ...(record.isApproved !== undefined && record.isApproved !== null ? { approved: record.isApproved } : {}),
      ...(record.approvalActorId !== undefined && record.approvalActorId !== null ? { approvalActorId: record.approvalActorId } : {}),
      auditId: record.id,
      eventType: record.eventType,
      ...(record.modelId !== undefined && record.modelId !== null ? { modelId: record.modelId } : {}),
      payloadSha256: record.payloadSha256,
      runId: record.runId,
      tenantId: record.tenantId,
      timestampUtc: record.timestampUtc instanceof Date ? record.timestampUtc.toISOString() : String(record.timestampUtc),
      ...(record.toolName !== undefined && record.toolName !== null ? { toolName: record.toolName } : {}),
      userId: record.userId,
    };
    const canonical = canonicalizeJson(withoutHash);
    return sha256Hex(canonical + previousRecordSha256);
  }

  /**
   * Adds a record to the chain of its tenant.
   *
   * @param {{auditId: string, timestampUtc: Date | string, tenantId: string, userId: string, runId:
   * string, eventType: string, payloadSha256: string, toolName?: string, modelId?: string,
   * approved?: boolean, approvalActorId?: string}} record The record.
   * @returns {Promise<object>} The record with the hash of the one before it, and its own hash.
   * @throws {TenantIsolationViolationError} When the tenant is empty.
   * @throws {Error} When the event type is not one of {@link COMPLIANCE_AUDIT_EVENT_KINDS}.
   * @see {@link ComplianceAuditInMemorySink}
   * @see {@link ComplianceAuditRecord}
   * @see {@link ComplianceAuditStoredRecord}
   */
  async writeAuditRecord(record: ComplianceAuditRecord): Promise<ComplianceAuditStoredRecord> {
    if (!record?.tenantId || !String(record.tenantId).trim()) {
      throw new TenantIsolationViolationError("Audit record requires a non-empty tenantId.");
    }
    if (!VALID_AUDIT_EVENTS.has(record.eventType)) {
      throw new Error(`Unknown compliance audit event type '${record.eventType}'.`);
    }
    let chain = this.#chains.get(record.tenantId);
    if (!chain) {
      chain = [];
      this.#chains.set(record.tenantId, chain);
    }
    const previousRecordSha256 = chain.length > 0 ? chain[chain.length - 1].recordSha256 : ComplianceAuditInMemorySink.genesisHash;
    const timestampUtc = record.timestampUtc instanceof Date ? record.timestampUtc.toISOString() : String(record.timestampUtc);
    const normalized: ComplianceAuditStoredRecord = {
      ...record,
      timestampUtc,
      previousRecordSha256,
      recordSha256: ComplianceAuditInMemorySink.computeRecordHash({ ...record, timestampUtc }, previousRecordSha256),
    };
    chain.push(normalized);
    return { ...normalized };
  }

  /**
   * Checks that no record of a tenant was changed, removed or reordered.
   *
   * @param {string} tenantId The tenant.
   * @returns {Promise<boolean>} `true` when every record has the hash that its fields and its
   * predecessor give.
   * @throws {TenantIsolationViolationError} When the tenant is empty.
   * @see {@link ComplianceAuditInMemorySink}
   */
  async verifyHashChainIntegrity(tenantId: string): Promise<boolean> {
    if (!tenantId || !String(tenantId).trim()) {
      throw new TenantIsolationViolationError("Cannot verify hash chain for an empty tenantId.");
    }
    return verifyTenantAuditChain(this.#chains.get(tenantId) ?? []);
  }

  /**
   * Reads the records of a tenant, in order.
   *
   * @param {string} tenantId The tenant.
   * @returns {object[]} A copy of the records.
   * @see {@link ComplianceAuditInMemorySink}
   * @see {@link ComplianceAuditStoredRecord}
   */
  getRecords(tenantId: string): ComplianceAuditStoredRecord[] {
    return (this.#chains.get(tenantId) ?? []).map((entry) => ({ ...entry }));
  }
}

/**
 * Checks an ordered list of stored audit records of one tenant: each record must name the hash
 * before it (the genesis hash for the first) and carry the hash its fields give.
 *
 * @param {object[]} records The records, in order.
 * @returns {boolean} `true` when the chain is intact; an empty list is intact.
 * @see {@link ComplianceAuditStoredRecord}
 */
export function verifyTenantAuditChain(records: readonly ComplianceAuditStoredRecord[]): boolean {
  let expectedPrev = ComplianceAuditInMemorySink.genesisHash;
  for (const entry of records) {
    if (entry.previousRecordSha256 !== expectedPrev) return false;
    const recomputed = ComplianceAuditInMemorySink.computeRecordHash(entry, entry.previousRecordSha256);
    if (entry.recordSha256 !== recomputed) return false;
    expectedPrev = entry.recordSha256;
  }
  return true;
}
