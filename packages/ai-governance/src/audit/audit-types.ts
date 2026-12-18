/**
 * The names of the events that the compliance audit trail records: `PromptSubmitted`,
 * `ContextMasked`, `GuardrailTriggered`, `ToolAuthorized`,
 * `ToolAuthorizationDenied`, `ApprovalRequested`, `ApprovalDecided`, `ToolExecuted`,
 * `ControlMutated`, `DocumentModified`, `DocumentRedacted` and `MemoryForgotten`.
 *
 * An audit sink refuses a record with any other event type.
 *
 * @type {Readonly<Record<string, string>>}
 * @see {@link ComplianceAuditEventKind}
 * @see {@link ComplianceAuditInMemorySink}
 */
export const COMPLIANCE_AUDIT_EVENT_KINDS = Object.freeze({
  PromptSubmitted: "PromptSubmitted",
  ContextMasked: "ContextMasked",
  GuardrailTriggered: "GuardrailTriggered",
  ToolAuthorized: "ToolAuthorized",
  ToolAuthorizationDenied: "ToolAuthorizationDenied",
  ApprovalRequested: "ApprovalRequested",
  ApprovalDecided: "ApprovalDecided",
  ToolExecuted: "ToolExecuted",
  ControlMutated: "ControlMutated",
  DocumentModified: "DocumentModified",
  DocumentRedacted: "DocumentRedacted",
  MemoryForgotten: "MemoryForgotten",
});

/**
 * A kind of event of the compliance audit log.
 *
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export type ComplianceAuditEventKind = keyof typeof COMPLIANCE_AUDIT_EVENT_KINDS;

export const VALID_AUDIT_EVENTS = new Set<string>(Object.values(COMPLIANCE_AUDIT_EVENT_KINDS));

/**
 * An entry of the compliance audit log, before it is chained.
 *
 * @see {@link ComplianceAuditStoredRecord}
 * @see {@link ComplianceAuditSink}
 * @see {@link ComplianceAuditInMemorySink}
 */
export interface ComplianceAuditRecord {
  /**
   * The id of the entry.
   */
  id: string;
  /**
   * When it happened, in UTC.
   */
  timestampUtc: string | Date;
  /**
   * The tenant the entry belongs to. A record whose tenant is empty is refused.
   */
  tenantId: string;
  /**
   * The person on whose behalf the action ran.
   */
  userId: string;
  /**
   * The run it belongs to.
   */
  runId: string;
  /**
   * What happened, one of the `COMPLIANCE_AUDIT_EVENT_KINDS`.
   */
  eventType: string;
  /**
   * The model, when the event involves one.
   */
  modelId?: string;
  /**
   * The tool, when the event involves one.
   */
  toolName?: string;
  /**
   * Who decided, for an approval event.
   */
  approvalActorId?: string;
  /**
   * The decision, for an approval event.
   */
  isApproved?: boolean;
  /**
   * The SHA-256 of the payload, so the payload itself is never stored.
   */
  payloadSha256: string;
}

/**
 * An entry of the compliance audit log, with its place in the hash chain.
 *
 * @see {@link ComplianceAuditRecord}
 * @see {@link ComplianceAuditInMemorySink}
 * @see {@link ComplianceAuditFileSink}
 */
export interface ComplianceAuditStoredRecord extends Omit<ComplianceAuditRecord, "timestampUtc"> {
  /**
   * When it happened, as an RFC 3339 UTC text.
   */
  timestampUtc: string;
  /**
   * The hash of the previous entry of the tenant, which links the chain.
   */
  previousRecordSha256: string;
  /**
   * The hash of this entry.
   */
  recordSha256: string;
}

/**
 * Where compliance audit records are written.
 *
 * @see {@link ComplianceAuditRecord}
 * @see {@link McpServerOptions}
 */
export interface ComplianceAuditSink {
  /**
   * Writes one entry.
   */
  writeAuditRecord(record: ComplianceAuditRecord): unknown;
}
