/** Buffers the operations of a streamed A2UI message. */
/**
 * A queue of interface updates that are drawn one frame at a time, so a fast stream does not freeze
 * the page.
 *
 *
 * @example
 * ```ts
 * import { A2UiStreamOperationBuffer } from "@syncfusion/ai-core/ui";
 *
 * const buffer = new A2UiStreamOperationBuffer();
 * buffer.enqueue('{"op":"update"}');
 * console.log(buffer.dequeueNextFrame()); // {"op":"update"}
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiStreamOperationBuffer {
  /**
   * How long to wait between frames, in milliseconds: `50`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_FRAME_INTERVAL_MS = 50;
  #queue: string[] = [];

  /**
   * Adds an update to the queue.
   *
   * @param {string} opJson The update, as JSON text.
   * @see {@link SfRunner}
   */
  enqueue(opJson: string) {
    this.#queue.push(opJson);
  }

  /**
   * The number of updates that are waiting.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  get count() {
    return this.#queue.length;
  }

  /**
   * Takes the next update, to draw in the next frame.
   *
   * @returns {string | null} The update, or `null` when the queue is empty.
   * @see {@link SfRunner}
   */
  dequeueNextFrame(): string | null {
    return this.#queue.shift() ?? null;
  }
}
