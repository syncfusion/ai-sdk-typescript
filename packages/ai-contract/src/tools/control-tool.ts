import type { ToolDeclaration } from "./tool-declaration.js";

/**
 * The outcome of running a control tool: whether it succeeded, its output, and any error or
 * checkpoint.
 *
 * @see {@link tool}
 * @see {@link ControlToolProvider}
 */
export interface ControlToolExecutionResult {
  /**
   * `true` when the tool ran without error.
   */
  isSuccessful: boolean;
  /**
   * What the tool returned.
   */
  outputPayload: unknown;
  /**
   * A short code for the failure. Absent on success.
   */
  errorCode?: string;
  /**
   * A message for the failure. Absent on success.
   */
  errorMessage?: string;
  /**
   * The id of the checkpoint taken before the change, when the control supports it.
   */
  checkpointId?: string;
  /**
   * A diff of the change that is staged and not yet applied, when the control stages changes.
   */
  stagedChangeDiff?: unknown;
}

/**
 * A control's current state, summarized for the model, with its estimated token cost.
 *
 * @see {@link ControlToolProvider}
 */
export interface ControlContextSnapshot {
  /**
   * The id of the control.
   */
  controlId: string;
  /**
   * The type of the control, such as a grid or a chart.
   */
  controlType: string;
  /**
   * A summary of the control's data shape.
   */
  schemaSummary: Record<string, unknown>;
  /**
   * What the user has selected in the control.
   */
  currentSelection: unknown;
  /**
   * The control's active state, such as filters and sort order.
   */
  activeState: Record<string, unknown>;
  /**
   * The estimated number of tokens this snapshot takes in the model's context.
   */
  estimatedTokens: number;
}

/**
 * A control that exposes tools to the agent: it declares them, runs them, and reports its state,
 * with optional checkpoint and restore.
 *
 * @see {@link tool}
 * @see {@link ToolDeclaration}
 */
export interface ControlToolProvider {
  /**
   * The id of the control.
   */
  readonly controlId: string;
  /**
   * The type of the control.
   */
  readonly controlType: string;
  /**
   * Lists the tools the control offers.
   *
   * @returns The tool declarations.
   */
  getToolDeclarations(): ToolDeclaration[];
  /**
   * Runs one of the control's tools.
   *
   * @param toolName The tool to run.
   * @param args The arguments the model gave.
   * @param signal Aborts the call when it fires.
   * @returns The outcome of the call.
   */
  executeTool(toolName: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<ControlToolExecutionResult>;
  /**
   * Summarizes the control's current state for the model.
   *
   * @param signal Aborts the call when it fires.
   * @returns The snapshot.
   */
  getContextSnapshot(signal?: AbortSignal): Promise<ControlContextSnapshot | Record<string, unknown>>;
  /**
   * Saves the control's state so a change can be undone. Absent when the control cannot checkpoint.
   *
   * @returns An opaque snapshot to pass to `restoreCheckpoint`.
   */
  captureCheckpoint?(): Promise<unknown>;
  /**
   * Puts back the state saved by `captureCheckpoint`. Absent when the control cannot checkpoint.
   *
   * @param snapshot The value `captureCheckpoint` returned.
   */
  restoreCheckpoint?(snapshot: unknown): Promise<void>;
  /**
   * A hash of the control's state when the model last saw it. Absent when the control does not hash
   * its state.
   *
   * @returns The hash.
   */
  getStateHash?(): string;
  /**
   * A hash of the control's state now. Absent when the control does not hash its state.
   *
   * @returns The hash.
   */
  getCurrentStateHash?(): string;
  /**
   * The fields of the control's data schema, when it has one.
   */
  readonly schemaFields?: Record<string, unknown>[];
  /**
   * `true` when the control has the user's focus.
   */
  readonly hasFocus?: boolean;
}
