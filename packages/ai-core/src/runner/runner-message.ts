/** A message in a run. */
import type { RunMessage } from "@syncfusion/ai-contract";

/**
 * A message in a run. Tool messages also keep the `toolInput` the tool was called with; it is left
 * out of the public record.
 *
 * @see {@link RunnerAuditRecord}
 */
export type RunnerMessage = RunMessage & { toolInput?: unknown };
