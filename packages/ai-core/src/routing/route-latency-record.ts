/** Keeps the recent latencies of a route. */
/**
 * A running average of response times that gives more weight to recent calls (an exponentially
 * weighted moving average).
 *
 * @example
 * ```js
 * const latency = new RouteLatencyRecord(0.3);
 * latency.observe(120);
 * latency.observe(200);
 * latency.value; // 144
 * ```
 * @see {@link SfRunner}
 */
export class RouteLatencyRecord {
  #alpha;
  #value: number | null = null;
  #sampleCount = 0;

  /**
   * @param {number} [alpha=0.3] How much a new sample counts, above 0 and up to 1. Larger values
   * react faster.
   * @throws {RangeError} When `alpha` is outside that range.
   * @see {@link SfRunner}
   */
  constructor(alpha = 0.3) {
    if (alpha <= 0 || alpha > 1) {
      throw new RangeError("the EWMA smoothing factor must be in (0,1]");
    }
    this.#alpha = alpha;
  }

  /**
   * The current average in milliseconds, or `null` before the first sample.
   *
   * @type {number | null}
   * @see {@link SfRunner}
   */
  get valueMs() {
    return this.#value;
  }

  /**
   * How many samples have been added.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  get sampleCount() {
    return this.#sampleCount;
  }

  /**
   * Adds a sample.
   *
   * @param {number} elapsedMs The response time in milliseconds.
   * @see {@link SfRunner}
   */
  observe(elapsedMs: number) {
    this.#value = this.#value === null ? elapsedMs : this.#value * (1 - this.#alpha) + elapsedMs * this.#alpha;
    this.#sampleCount += 1;
  }

  /**
   * Tells whether there are enough samples to trust the average.
   *
   * @param {number} minSamples The fewest samples needed.
   * @returns {boolean} `true` when the average exists and has at least that many samples.
   * @see {@link SfRunner}
   */
  isKnown(minSamples: number) {
    return this.#value !== null && this.#sampleCount >= minSamples;
  }
}
