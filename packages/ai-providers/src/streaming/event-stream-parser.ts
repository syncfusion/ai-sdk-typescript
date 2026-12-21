export const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * The CRC-32 (IEEE) of a byte range, as the AWS event stream uses it.
 *
 * @see {@link ProviderTokenRecord}
 */
export function crc32(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let crc = 0xffffffff;
  for (let i = start; i < end; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * One AWS event-stream frame: its string headers and its payload.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface EventStreamFrame {
  headers: Record<string, string>;
  payload: Uint8Array;
}

export const MAX_FRAME_BYTES = 24 * 1024 * 1024;

export const PRELUDE_BYTES = 12;

export const TRAILER_BYTES = 4;

/**
 * Reads AWS event-stream frames from byte pieces. A frame may be split across pieces. Both
 * checksums are verified.
 *
 * @see {@link ProviderTokenRecord}
 */
export class EventStreamParser {
  #buffer = new Uint8Array(0);

  /**
   * @throws {Error} A plain `Error` when a checksum or a length is wrong; the caller maps it to
   * `provider.stream_malformed`.
   * @see {@link ProviderTokenRecord}
   */
  push(chunk: Uint8Array): EventStreamFrame[] {
    const joined = new Uint8Array(this.#buffer.length + chunk.length);
    joined.set(this.#buffer, 0);
    joined.set(chunk, this.#buffer.length);
    this.#buffer = joined;
    const frames: EventStreamFrame[] = [];
    while (this.#buffer.length >= PRELUDE_BYTES) {
      const view = new DataView(this.#buffer.buffer, this.#buffer.byteOffset, this.#buffer.byteLength);
      const total = view.getUint32(0);
      const headersLength = view.getUint32(4);
      if (crc32(this.#buffer, 0, 8) !== view.getUint32(8)) throw new Error("the prelude checksum of an event-stream frame is wrong");
      if (total > MAX_FRAME_BYTES || total < PRELUDE_BYTES + TRAILER_BYTES + headersLength) throw new Error(`an event-stream frame has the impossible length ${total}`);
      if (this.#buffer.length < total) break;
      if (crc32(this.#buffer, 0, total - TRAILER_BYTES) !== view.getUint32(total - TRAILER_BYTES)) throw new Error("the checksum of an event-stream frame is wrong");
      frames.push({
        headers: readHeaders(this.#buffer, PRELUDE_BYTES, PRELUDE_BYTES + headersLength),
        payload: this.#buffer.slice(PRELUDE_BYTES + headersLength, total - TRAILER_BYTES),
      });
      this.#buffer = this.#buffer.slice(total);
    }
    return frames;
  }

  /**
   * The bytes of a frame that never completed.
   *
   * @see {@link ProviderTokenRecord}
   */
  get pending(): number {
    return this.#buffer.length;
  }
}

export function readHeaders(bytes: Uint8Array, start: number, end: number): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const headers: Record<string, string> = {};
  let at = start;
  while (at < end) {
    const nameLength = bytes[at];
    const name = decoder.decode(bytes.subarray(at + 1, at + 1 + nameLength));
    at += 1 + nameLength;
    const type = bytes[at];
    at += 1;
    if (type === 0 || type === 1) {
      headers[name] = type === 0 ? "true" : "false";
    } else if (type === 2) {
      at += 1;
    } else if (type === 3) {
      at += 2;
    } else if (type === 4) {
      at += 4;
    } else if (type === 5 || type === 8) {
      at += 8;
    } else if (type === 6 || type === 7) {
      const length = view.getUint16(at);
      if (type === 7) headers[name] = decoder.decode(bytes.subarray(at + 2, at + 2 + length));
      at += 2 + length;
    } else if (type === 9) {
      at += 16;
    } else {
      throw new Error(`an event-stream header has the unknown type ${type}`);
    }
    if (at > end) throw new Error("an event-stream header runs past the end of its frame");
  }
  return headers;
}
