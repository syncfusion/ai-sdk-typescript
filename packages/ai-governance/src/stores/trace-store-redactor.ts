import type { RunRecord } from "@syncfusion/ai-contract";
import { SfGuardrails } from "../guardrails/sf-guardrails.js";

/**
 * Where runs are kept.
 *
 * @see {@link TRACE_REDACTED_ATTRIBUTE}
 */
export interface TraceStore {
  save(run: RunRecord): unknown;
  get(id: string): unknown;
  saveGap?(gap: unknown): unknown;
  saveCacheEntry?(key: unknown, sourceRunId: string): unknown;
  findCache?(key: unknown): unknown;
  saveSchedule?(schedule: unknown): unknown;
  getSchedules?(): unknown[] | Promise<unknown[]>;
}

/**
 * Wraps a store of runs so that every run is cleaned of private data (when trace redaction is on)
 * before it is saved.
 *
 * @example
 * ```js
 * const store = new TraceStoreRedactor(runStore, guardrailsPipeline);
 * await store.save(run);
 * ```
 * @see {@link SfGuardrails}
 */
export class TraceStoreRedactor {
  /**
   * The guardrail pipeline that masks runs before they are saved.
   *
   * @see {@link SfGuardrails}
   */
  pipeline: SfGuardrails;
  /**
   * The store that receives the masked runs.
   *
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  inner: TraceStore;
  /**
   * @param {{save(run: object): Promise<void>, get(id: string): object}} store @param
   * {SfGuardrails} pipeline
   * @see {@link SfGuardrails}
   */
  constructor(store: TraceStore, pipeline: SfGuardrails) {
    this.inner = store;
    this.pipeline = pipeline;
  }

  /**
   * Cleans a run, saves it in the store, and returns the saved run.
   *
   * @param {object} run The run record.
   * @returns {unknown} The result of the store.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  save(run: RunRecord): unknown {
    return this.inner.save(this.pipeline.isTraceStoreRedactionEnabled ? this.pipeline.redactRunForTraceStore(run) : run);
  }

  /**
   * Reads a run from the store.
   *
   * @param {string} id The id of the run.
   * @returns {unknown} The run, as the store gives it.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  get(id: string): unknown {
    return this.inner.get(id);
  }

  /**
   * Saves a gap record in the store.
   *
   * @param {object} gap The gap.
   * @returns {unknown} The result of the store.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  saveGap(gap: unknown): unknown {
    return this.inner.saveGap?.(gap);
  }

  /**
   * Saves a cache entry in the store.
   *
   * @param {object} key The key of the entry.
   * @param {string} sourceRunId The run that produced the entry.
   * @returns {unknown} The result of the store.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  saveCacheEntry(key: unknown, sourceRunId: string): unknown {
    return this.inner.saveCacheEntry?.(key, sourceRunId);
  }

  /**
   * Looks for a cache entry in the store.
   *
   * @param {object} key The key of the entry.
   * @returns {unknown} The result of the store.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  findCache(key: unknown): unknown {
    return this.inner.findCache?.(key);
  }

  /**
   * Saves a schedule in the store.
   *
   * @param {object} schedule The schedule.
   * @returns {unknown} The result of the store.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  saveSchedule(schedule: unknown): unknown {
    return this.inner.saveSchedule?.(schedule);
  }

  /**
   * Reads the schedules from the store.
   *
   * @returns {unknown[] | Promise<unknown[]>} The schedules.
   * @see {@link TRACE_REDACTED_ATTRIBUTE}
   */
  getSchedules(): unknown[] | Promise<unknown[]> {
    return this.inner.getSchedules?.() ?? [];
  }
}
