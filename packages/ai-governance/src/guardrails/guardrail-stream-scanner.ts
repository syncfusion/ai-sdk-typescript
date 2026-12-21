import { PresidioAnonymizer } from "../pii/presidio-anonymizer.js";
import type { PresidioEntitySpan } from "../pii/presidio-anonymizer.js";

/**
 * Looks for private data in text that arrives piece by piece, such as a model answer that is
 * streamed, and reports each finding once.
 *
 * It keeps the end of the stream, so data that is split across two pieces is still found.
 *
 *
 * @example
 * ```js
 * const scanner = new GuardrailStreamScanner();
 * for await (const piece of stream) {
 *   const found = scanner.feed(piece);
 *   if (found.length) stopStream();
 * }
 * ```
 * @see {@link PresidioEntitySpan}
 * @see {@link PresidioAnonymizer}
 */
export class GuardrailStreamScanner {
  #windowSize: number;
  #buffer = "";
  #emitted = new Set<string>();

  /**
   * @param {number} [windowSize=64] How many characters to keep from the end of the stream. At
   * least 32.
   * @see {@link GuardrailStreamScanner}
   */
  constructor(windowSize = 64) {
    this.#windowSize = Math.max(32, windowSize);
  }

  /**
   * The size of the window, in characters.
   *
   * @type {number}
   * @see {@link GuardrailStreamScanner}
   */
  get windowSize() {
    return this.#windowSize;
  }

  /**
   * Adds a piece of the stream and reports private data that is new.
   *
   * @param {string} chunk The next piece of text.
   * @returns {Array<{start: number, end: number, entityType: string, score: number, rawValue:
   * string}>} The data that was found now and not reported before.
   * @see {@link GuardrailStreamScanner}
   * @see {@link PresidioEntitySpan}
   */
  feed(chunk: string | null | undefined): PresidioEntitySpan[] {
    if (!chunk) return [];
    this.#buffer += String(chunk);
    const detected = PresidioAnonymizer.detectEntities(this.#buffer);
    const newlyFound: PresidioEntitySpan[] = [];
    for (const span of detected) {
      const key = `${span.entityType}:${span.rawValue}`;
      if (!this.#emitted.has(key)) {
        this.#emitted.add(key);
        newlyFound.push(span);
      }
    }
    if (this.#buffer.length > this.#windowSize * 2) {
      this.#buffer = this.#buffer.slice(this.#buffer.length - this.#windowSize);
    }
    return newlyFound;
  }

  /**
   * Forgets what was read, to start a new stream.
   *
   * @see {@link GuardrailStreamScanner}
   */
  reset() {
    this.#buffer = "";
    this.#emitted.clear();
  }
}
