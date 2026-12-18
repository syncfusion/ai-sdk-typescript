/** The tool call an approval is asked for. */
import type { JsonValue } from "@syncfusion/ai-contract";

/**
 * The kinds of {@link ToolApprovalStatus}: run the tool (`"not-applicable"`, `"approved"`), ask a
 * person (`"user-approval"`), or refuse (`"denied"`).
 *
 * @see {@link ToolApprovalStatus}
 */
export type ToolApprovalType = "not-applicable" | "approved" | "denied" | "user-approval";

/**
 * The answer of a `toolApproval` function or map entry: a kind, or a kind with a reason text.
 * `undefined` means `"not-applicable"`.
 *
 * @see {@link ToolApprovalType}
 * @see {@link ToolApprovalFunction}
 * @see {@link ToolApprovalEntry}
 */
export type ToolApprovalStatus = ToolApprovalType | { type: ToolApprovalType; reason?: string } | undefined;

/**
 * The tool call a `toolApproval` function is asked about.
 *
 * @see {@link ToolApprovalFunctionOptions}
 * @see {@link RepairToolCallOptions}
 * @see {@link RepairToolCall}
 */
export interface ToolApprovalCall {
  /**
   * The id of the call.
   */
  toolCallId: string;
  /**
   * The name of the tool.
   */
  toolName: string;
  /**
   * The input the model gave.
   */
  input: JsonValue;
}
