import type { RunnerIdentity } from "../run-record/runner-identity.js";
import type { ToolDeclaration } from "../tools/tool-declaration.js";

/**
 * A tool call that is about to run.
 *
 * @see {@link tool}
 * @see {@link ToolAuthorizationPolicy}
 */
export interface ToolAuthorizationCall {
  /**
   * The id of the call.
   */
  id: string;
  /**
   * The name of the tool.
   */
  name: string;
  /**
   * The input the model supplied.
   */
  input: unknown;
}

/**
 * What the authorization policy decides about a tool call.
 *
 * @see {@link ToolAuthorizationPolicy}
 */
export type ToolAuthorizationDecisionKind = "approved" | "denied" | "requires_user_approval";

/**
 * Decides which tools an identity may see, run and approve.
 *
 * @see {@link tool}
 * @see {@link ToolDeclaration}
 */
export interface ToolAuthorizationPolicy {
  /**
   * Picks the tools the model may see.
   *
   * @param declared Every tool the run has.
   * @param identity Who the run acts for.
   * @returns The tools to show.
   */
  filterVisibleTools(
    declared: ToolDeclaration[],
    identity: RunnerIdentity,
  ): ToolDeclaration[] | Promise<ToolDeclaration[]>;
  /**
   * Decides whether a call runs, is denied, or waits for a person. When absent, the runner uses
   * `authorizeExecution`.
   *
   * @param call The call about to run.
   * @param identity Who the run acts for.
   * @returns The decision.
   */
  evaluatePolicy?(call: ToolAuthorizationCall, identity: RunnerIdentity): ToolAuthorizationDecisionKind | Promise<ToolAuthorizationDecisionKind>;
  /**
   * Decides whether a call may run.
   *
   * @param call The call about to run.
   * @param identity Who the run acts for.
   * @returns `true` to let it run.
   */
  authorizeExecution?(call: ToolAuthorizationCall, identity: RunnerIdentity): boolean | Promise<boolean>;
  /**
   * Decides whether a person may approve a call that another person started.
   *
   * @param toolName The tool that waits.
   * @param initiator Who started the run.
   * @param approver Who wants to approve.
   * @returns `true` to accept the approval.
   */
  authorizeApproval?(toolName: string, initiator: RunnerIdentity, approver: RunnerIdentity): boolean | Promise<boolean>;
}
