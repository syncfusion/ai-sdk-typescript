/**
 * Bug #3 Phase 2: Paused Run Persistence, TTL, and Cancel API
 *
 * This module provides types and utilities for managing paused runs with:
 * - Persistence to durable store
 * - TTL/expiry mechanism
 * - Public cancel API
 * - Store-aware sweep operation
 */

import type { ModelCallSettings } from "@syncfusion/ai-contract";
import type { RunUpdate } from "../runner/run-updates.js";

/**
 * Entry in the in-memory paused run map, tracking approval state and expiry.
 *
 * @see {@link SfRunner}
 */
export interface PausedRunEntry {
  /**
   * The id of the run.
   */
  runId: string;
  /**
   * The id of the approval.
   */
  approvalId: string;
  /**
   * The paused at.
   */
  pausedAt: Date;
  /**
   * The expires at.
   */
  expiresAt: Date;
  /**
   * The reason.
   */
  reason: "approval_required" | "manual";
  /**
   * The call settings the run started with; a resume reuses them. Never recorded.
   */
  callSettings?: ModelCallSettings;
  /**
   * The declaration hash of each per-run tool, by name. A resume must pass the same tools again.
   */
  runTools?: Record<string, string>;
}

/**
 * Default TTL for paused runs: 24 hours
 *
 * @see {@link PausedRunEntry}
 */
export const DEFAULT_PAUSE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Result of attempting to cancel a paused run
 *
 * @see {@link SfRunner}
 */
export interface PausedRunCancelResult {
  /**
   * Whether successful.
   */
  isSuccessful: boolean;
  /**
   * The reason.
   */
  reason?: string;
  /**
   * The `run.cancelled` event of a successful cancel, with the stored record in its payload.
   */
  update?: RunUpdate;
}

/**
 * Checks if a paused run entry has expired
 * @param entry The paused run entry
 * @param nowMs The current time in milliseconds. Default `Date.now()`.
 * @returns true if now > expiresAt
 * @see {@link PausedRunEntry}
 */
export function isPausedRunExpired(entry: PausedRunEntry, nowMs: number = Date.now()): boolean {
  return nowMs > entry.expiresAt.getTime();
}

/**
 * Checks if a store-based paused run has expired
 * @param expiresAt ISO 8601 timestamp string
 * @returns true if now > expiresAt
 * @see {@link PausedRunEntry}
 */
export function isStorePausedRunExpired(expiresAt: string): boolean {
  const expiresTime = new Date(expiresAt).getTime();
  return Date.now() > expiresTime;
}
