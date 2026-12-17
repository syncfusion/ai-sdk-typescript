/**
 * Reads newline-delimited JSON from text pieces. Blank lines are skipped.
 *
 * @see {@link ProviderTokenRecord}
 */
export class NdjsonParser {
  #buffer = "";

  /**
   * Adds a chunk of the response body and returns the complete, non-empty lines it finishes.
   *
   * @see {@link ProviderTokenRecord}
   */
  push(chunk: string): string[] {
    this.#buffer += chunk;
    const lines = this.#buffer.split("\n");
    this.#buffer = lines.pop() ?? "";
    return lines.map((line) => line.trim()).filter((line) => line.length > 0);
  }

  /**
   * Returns the last line left in the buffer, if it is not empty.
   *
   * @see {@link ProviderTokenRecord}
   */
  end(): string[] {
    const last = this.#buffer.trim();
    this.#buffer = "";
    return last.length > 0 ? [last] : [];
  }
}
