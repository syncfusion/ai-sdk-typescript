/** Audit records and sinks of a runner. */
/**
 * One entry of the audit log.
 *
 * @see {@link RunnerAuditSink}
 */
export interface RunnerAuditRecord {
  /**
   * The id.
   */
  id: string;
  /**
   * The timestamp utc.
   */
  timestampUtc: string;
  /**
   * The id of the tenant.
   */
  tenantId: string;
  /**
   * The id of the user.
   */
  userId: string;
  /**
   * The id of the run.
   */
  runId: string;
  /**
   * The event type.
   */
  eventType: string;
  /**
   * The id of the model.
   */
  modelId?: string;
  /**
   * The name of the tool.
   */
  toolName?: string;
  /**
   * The id of the approval actor.
   */
  approvalActorId?: string;
  /**
   * Whether approved.
   */
  approved?: boolean;
  /**
   * The payload sha256.
   */
  payloadSha256: string;
}

/**
 * Receives the audit log.
 *
 * @see {@link RunnerAuditRecord}
 * @see {@link SfRunner}
 * @see {@link RunnerOptions}
 */
export interface RunnerAuditSink {
  /**
   * Writes the audit record.
   *
   * @param record The record.
   * @returns The audit record.
   */
  writeAuditRecord(record: RunnerAuditRecord): unknown;
}
