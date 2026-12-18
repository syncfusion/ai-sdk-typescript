/**
 * One server-sent event.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Reads server-sent events from text pieces. A piece may end anywhere, including inside a line or
 * between CR and LF.
 *
 * @see {@link ProviderTokenRecord}
 */
export class SseParser {
  #buffer = "";
  #event = "";
  #data: string[] = [];

  /**
   * Adds a chunk of the response body and returns the events that it completes.
   *
   * @see {@link ProviderTokenRecord}
   */
  push(chunk: string): SseEvent[] {
    this.#buffer += chunk;
    const events: SseEvent[] = [];
    const lineEnd = /\r\n|\n|\r/g;
    let start = 0;
    for (let match = lineEnd.exec(this.#buffer); match !== null; match = lineEnd.exec(this.#buffer)) {
      // A CR at the very end may be the first half of CRLF: wait for the next piece.
      if (match[0] === "\r" && match.index + 1 === this.#buffer.length) break;
      this.#line(this.#buffer.slice(start, match.index), events);
      start = match.index + match[0].length;
    }
    this.#buffer = this.#buffer.slice(start);
    return events;
  }

  /**
   * Ends the stream. A last line without a newline, and an event without its blank line, still
   * count.
   *
   * @see {@link ProviderTokenRecord}
   */
  end(): SseEvent[] {
    const events: SseEvent[] = [];
    if (this.#buffer.length > 0) this.#line(this.#buffer, events);
    this.#buffer = "";
    this.#line("", events);
    return events;
  }

  #line(line: string, events: SseEvent[]) {
    if (line === "") {
      if (this.#data.length > 0 || this.#event !== "") events.push({ event: this.#event, data: this.#data.join("\n") });
      this.#event = "";
      this.#data = [];
      return;
    }
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "data") this.#data.push(value);
    else if (field === "event") this.#event = value;
  }
}
