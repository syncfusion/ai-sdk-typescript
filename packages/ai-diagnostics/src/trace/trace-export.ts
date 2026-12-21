// The trace export (trace-export.schema.json): valid run records, redacted, inlined into
// the shared viewer
// template. Both stacks write the same file except for generatedAt.
import { canonicalizeJson, getRunRecordProblems } from "@syncfusion/ai-contract";
import type { RunRecord } from "@syncfusion/ai-contract";

/**
 * The placeholder the viewer template holds once; the export document replaces it.
 */
const TRACE_DATA_PLACEHOLDER = "/*__SF_AI_TRACE_DATA__*/";

/**
 * The data the trace viewer shows, as `trace-export.schema.json` defines it.
 *
 * @see {@link TraceExportResult}
 * @see {@link renderTraceViewer}
 */
export interface TraceExportDocument {
  /**
   * The version of the export file format. Always `1`.
   */
  schemaVersion: 1;
  /**
   * When the file was written, RFC 3339 UTC with milliseconds.
   */
  generatedAt: string;
  /**
   * `false` only when redaction was turned off.
   */
  redacted: boolean;
  /**
   * The exported run records.
   */
  runs: RunRecord[];
  /**
   * Files that held a record that is not a valid `RunRecord`.
   */
  skipped: { file: string }[];
}

/**
 * One input file: its name relative to the `--runs` path, with `/` separators, and its text.
 *
 * @see {@link buildTraceExport}
 */
export interface TraceExportInput {
  /**
   * The file name relative to the runs path, with `/` separators.
   */
  file: string;
  /**
   * The text of the file.
   */
  content: string;
}

/**
 * Options for {@link buildTraceExport}.
 *
 * @see {@link buildTraceExport}
 */
export interface TraceExportOptions {
  /**
   * Cleans a run before it is written, such as `SfGuardrails.redactRunForTraceStore`. Required:
   * pass `false` to export prompts and
   * tool data in full, so an unredacted file is always a deliberate choice.
   */
  redact: ((run: RunRecord) => RunRecord) | false;
}

/**
 * What {@link buildTraceExport} returns: the document and, for each skipped file, why.
 *
 * @see {@link TraceExportDocument}
 * @see {@link buildTraceExport}
 */
export interface TraceExportResult {
  /**
   * The export file that was built.
   */
  document: TraceExportDocument;
  /**
   * Why each skipped file was skipped. Names fields, never record values.
   */
  reasons: { file: string; reason: string }[];
}

/**
 * Builds the trace export document from run record files. Files are read in ordinal name order; a
 * file holds one record or an array of
 * records. A file with a record that is not a valid `RunRecord` is listed in `skipped`, and its
 * valid records are still exported.
 *
 * @example
 * ```js
 * const { document } = buildTraceExport([{ file: "run-1.json", content }],
 *   { redact: (run) => pipeline.redactRunForTraceStore(run) });
 * ```
 * @see {@link TraceExportInput}
 * @see {@link TraceExportOptions}
 */
export function buildTraceExport(inputs: TraceExportInput[], options: TraceExportOptions): TraceExportResult {
  return buildTraceExportAt(inputs, options, new Date());
}

/**
 * The same as {@link buildTraceExport}, with the time written as `generatedAt` given, so tests are
 * deterministic.
 *
 * @see {@link TraceExportInput}
 * @see {@link TraceExportOptions}
 */
export function buildTraceExportAt(inputs: TraceExportInput[], options: TraceExportOptions, now: Date): TraceExportResult {
  const runs: RunRecord[] = [];
  const reasons: { file: string; reason: string }[] = [];
  // Ordinal (code unit) order, as the schema requires; not localeCompare.
  for (const input of [...inputs].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))) {
    // Unchecked until getRunRecordProblems has read each record.
    let parsed: RunRecord | RunRecord[];
    try {
      parsed = JSON.parse(input.content) as RunRecord | RunRecord[];
    } catch {
      reasons.push({ file: input.file, reason: "not valid JSON" });
      continue;
    }
    const problems: string[] = [];
    for (const value of Array.isArray(parsed) ? parsed : [parsed]) {
      const found = getRunRecordProblems(value);
      if (found.length) problems.push(...found);
      else runs.push(options.redact === false ? value : options.redact(value));
    }
    if (problems.length) reasons.push({ file: input.file, reason: `not a valid run record: ${problems.slice(0, 3).join("; ")}` });
  }
  const document: TraceExportDocument = {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    redacted: options.redact !== false,
    runs,
    skipped: reasons.map(({ file }) => ({ file })),
  };
  return { document, reasons };
}

/**
 * Writes the export document into the viewer template, as `renderTraceViewer` in the contract's
 * `conformance.mjs` does: canonical JSON
 * with every `<` escaped, in place of the placeholder.
 *
 * @example
 * ```js
 * const html = renderTraceViewer(template, document);
 * ```
 * @see {@link TraceExportDocument}
 */
export function renderTraceViewer(template: string, document: TraceExportDocument): string {
  const parts = template.split(TRACE_DATA_PLACEHOLDER);
  if (parts.length !== 2) throw new Error(`the trace viewer template must contain ${TRACE_DATA_PLACEHOLDER} exactly once`);
  return parts[0] + canonicalizeJson(document).replaceAll("<", "\\u003c") + parts[1];
}
