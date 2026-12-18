import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Hex } from "@syncfusion/ai-contract";
import { VALID_AUDIT_EVENTS } from "./audit-types.js";
import type { ComplianceAuditRecord, ComplianceAuditStoredRecord } from "./audit-types.js";
import { TenantIsolationViolationError } from "../policy/tenant-isolation.js";
import { ComplianceAuditInMemorySink, verifyTenantAuditChain } from "./compliance-audit-in-memory-sink.js";

/**
 * Keeps the compliance audit trail in files, one file for each tenant, with the same chain of
 * hashes as {@link ComplianceAuditInMemorySink}. Records are appended, so they
 * stay after a restart. A file is named `audit-<sha256 of the tenant id>.jsonl`. One process must
 * own the folder.
 *
 *
 * @example
 * ```js
 * const sink = new ComplianceAuditFileSink("./audit");
 * ```
 * @see {@link ComplianceAuditStoredRecord}
 * @see {@link ComplianceAuditInMemorySink}
 */
export class ComplianceAuditFileSink {
  #directory: string;

  /**
   * @param {string} directory The folder for the audit files. It is created when it does not exist.
   * @throws {TypeError} When the path is empty.
   * @see {@link ComplianceAuditFileSink}
   */
  constructor(directory: string) {
    if (!directory || !String(directory).trim()) {
      throw new TypeError("ComplianceAuditFileSink requires a non-empty directory path.");
    }
    this.#directory = String(directory);
    mkdirSync(this.#directory, { recursive: true });
  }

  // The last hash of each tenant's chain, and whether its file ends inside a line (a write that a
  // crash cut short).
  #tails = new Map<string, { recordSha256: string; endsMidLine: boolean }>();

  // The file name is a hash of the tenant id, so two tenants never share a file: replacing
  // characters made
  // "acme eu" and "acme_eu" one file, and "Acme" and "acme" one file on a case-insensitive disk.
  #tenantPath(tenantId: string): string {
    return join(this.#directory, `audit-${sha256Hex(String(tenantId))}.jsonl`);
  }

  #readText(tenantId: string): string {
    const path = this.#tenantPath(tenantId);
    return existsSync(path) ? readFileSync(path, "utf8") : "";
  }

  // A line that does not parse is a write cut short by a crash; it never joined the chain, so it is
  // skipped.
  // A record removed or changed on purpose still breaks the chain, because the next record names
  // its hash.
  static #parseChain(text: string): ComplianceAuditStoredRecord[] {
    const chain: ComplianceAuditStoredRecord[] = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        chain.push(JSON.parse(line) as ComplianceAuditStoredRecord);
      } catch {
        // skipped: see above
      }
    }
    return chain;
  }

  #readChain(tenantId: string): ComplianceAuditStoredRecord[] {
    return ComplianceAuditFileSink.#parseChain(this.#readText(tenantId));
  }

  /**
   * Appends a record to the file of its tenant, which is named
   * `audit-<sha256 of the tenant id>.jsonl`.
   *
   * @param {object} record The record. See {@link ComplianceAuditInMemorySink#writeAuditRecord}.
   * @returns {Promise<object>} The record with its hashes.
   * @throws {TenantIsolationViolationError} When the tenant is empty.
   * @throws {Error} When the event type is not valid.
   * @see {@link ComplianceAuditFileSink}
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
    // shortcut: the tail is cached in this instance, so one process (one sink) must own the folder;
    // use a database-backed sink for several writers.
    let tail = this.#tails.get(record.tenantId);
    if (!tail) {
      const text = this.#readText(record.tenantId);
      const chain = ComplianceAuditFileSink.#parseChain(text);
      tail = {
        recordSha256: chain.length > 0 ? chain[chain.length - 1].recordSha256 : ComplianceAuditInMemorySink.genesisHash,
        endsMidLine: text.length > 0 && !text.endsWith("\n"),
      };
    }
    const previousRecordSha256 = tail.recordSha256;
    const timestampUtc = record.timestampUtc instanceof Date ? record.timestampUtc.toISOString() : String(record.timestampUtc);
    const normalized: ComplianceAuditStoredRecord = {
      ...record,
      timestampUtc,
      previousRecordSha256,
      recordSha256: ComplianceAuditInMemorySink.computeRecordHash({ ...record, timestampUtc }, previousRecordSha256),
    };
    appendFileSync(this.#tenantPath(record.tenantId), `${tail.endsMidLine ? "\n" : ""}${JSON.stringify(normalized)}\n`, "utf8");
    this.#tails.set(record.tenantId, { recordSha256: normalized.recordSha256, endsMidLine: false });
    return normalized;
  }

  /**
   * Reads the file of a tenant and checks that its chain of hashes is intact.
   *
   * @param {string} tenantId The tenant.
   * @returns {Promise<boolean>} `true` when no record was changed, removed or reordered.
   * @throws {TenantIsolationViolationError} When the tenant is empty.
   * @see {@link ComplianceAuditFileSink}
   */
  async verifyHashChainIntegrity(tenantId: string): Promise<boolean> {
    if (!tenantId || !String(tenantId).trim()) {
      throw new TenantIsolationViolationError("Cannot verify hash chain for an empty tenantId.");
    }
    return verifyTenantAuditChain(this.#readChain(tenantId));
  }

  /**
   * Reads the records of a tenant from its file.
   *
   * @param {string} tenantId The tenant.
   * @returns {object[]} The records, in order.
   * @see {@link ComplianceAuditFileSink}
   * @see {@link ComplianceAuditStoredRecord}
   */
  getRecords(tenantId: string): ComplianceAuditStoredRecord[] {
    return this.#readChain(tenantId);
  }
}
