import { validateToolInput, type JsonValue, type SchemaNode, type ToolSchema } from "../tools/tool-input-schema.js";

/**
 * Every field of `T` made optional, all the way down. Marks a value that can still change and may
 * be missing parts.
 *
 * @see {@link StructuredUpdate}
 */
export type StructuredDeepPartial<T> = T extends (infer Item)[]
  ? StructuredDeepPartial<Item>[]
  : T extends object
    ? { [Key in keyof T]?: StructuredDeepPartial<T[Key]> }
    : T;

/**
 * One update of a structured streaming run. Only `complete` has passed validation; `partial` and
 * `element` values are untrusted.
 *
 * @see {@link StructuredDeepPartial}
 * @see {@link SfRunner}
 */
export type StructuredUpdate<T> =
  | { kind: "partial"; attempt: number; afterChunk: number; value: StructuredDeepPartial<T>; completePaths: string[] }
  | { kind: "element"; attempt: number; afterChunk: number; path: string; index: number; value: JsonValue }
  | { kind: "complete"; value: T }
  | { kind: "failed"; violations: string[]; failureReason?: string };

/**
 * What the parser can read from the text so far: the value with open structures closed, and the
 * pointers whose values are finished.
 *
 * @see {@link StructuredDeepPartial}
 */
export interface TolerantSnapshot {
  /**
   * The value.
   */
  value: JsonValue;
  /**
   * The complete paths.
   */
  completePaths: string[];
}

interface Parsed {
  value: JsonValue;
  done: boolean;
}

const partialValues = new WeakSet<object>();

/**
 * True for a value taken from a `partial` or `element` update. The runner refuses such a value as
 * tool input.
 *
 * @param value The value.
 * @see {@link StructuredDeepPartial}
 */
export function isPartialStructuredValue(value: object | undefined): boolean {
  return value !== undefined && partialValues.has(value);
}

function markPartial(value: JsonValue): void {
  if (typeof value !== "object" || value === null) return;
  partialValues.add(value);
  for (const child of Array.isArray(value) ? value : Object.values(value)) markPartial(child);
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" };

/**
 * Reads the JSON text received so far. An open string is closed where it stands and is not
 * complete; a key with no value
 * yet is dropped; a number, `true`, `false` or `null` is complete only once a character follows it;
 * an unfinished escape is
 * dropped. An object or array is complete when its closing token has arrived. `completePaths` are
 * RFC 6901 pointers in
 * completion order, children before their container; the root is `""`. Returns `null` when nothing
 * can be shown yet.
 *
 * @param text The text.
 * @see {@link StructuredDeepPartial}
 */
export function tolerantSnapshot(text: string): TolerantSnapshot | null {
  let i = 0;
  const complete: string[] = [];
  const n = text.length;
  const skip = () => {
    while (i < n && /\s/.test(text[i] as string)) i++;
  };
  const esc = (key: string) => key.replaceAll("~", "~0").replaceAll("/", "~1");
  const readString = (): { text: string; done: boolean } => {
    i++;
    let out = "";
    while (i < n) {
      const ch = text[i] as string;
      if (ch === '"') {
        i++;
        return { text: out, done: true };
      }
      if (ch !== "\\") {
        out += ch;
        i++;
        continue;
      }
      const next = text[i + 1];
      if (next === undefined) break;
      if (next === "u") {
        if (i + 6 > n) break;
        out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
        i += 6;
      } else {
        out += ESCAPES[next] ?? next;
        i += 2;
      }
    }
    i = n;
    return { text: out, done: false };
  };
  const read = (path: string): Parsed | null => {
    skip();
    if (i >= n) return null;
    const ch = text[i] as string;
    let result: Parsed;
    if (ch === "{" || ch === "[") {
      const isObject = ch === "{";
      const members: Record<string, JsonValue> = {};
      const items: JsonValue[] = [];
      const open = (): Parsed => ({ value: isObject ? members : items, done: false });
      i++;
      for (;;) {
        skip();
        if (i >= n) return open();
        if (text[i] === (isObject ? "}" : "]")) {
          i++;
          break;
        }
        if (text[i] === ",") {
          i++;
          continue;
        }
        let key = String(items.length);
        if (isObject) {
          if (text[i] !== '"') return open();
          const name = readString();
          if (!name.done) return open();
          key = name.text;
          skip();
          if (i >= n || text[i] !== ":") return open();
          i++;
        }
        const child = read(`${path}/${esc(key)}`);
        if (child === null) return open();
        if (isObject) members[key] = child.value;
        else items.push(child.value);
        if (!child.done) return open();
      }
      result = { value: isObject ? members : items, done: true };
    } else if (ch === '"') {
      const s = readString();
      result = { value: s.text, done: s.done };
    } else {
      const start = i;
      while (i < n && /[-+0-9.eEa-z]/.test(text[i] as string)) i++;
      if (i >= n) return null;
      result = { value: JSON.parse(text.slice(start, i)) as JsonValue, done: true };
    }
    if (result.done) complete.push(path);
    return result;
  };
  const root = read("");
  return root === null ? null : { value: root.value, completePaths: complete };
}

/**
 * Names of the properties of an object schema whose value is an array: their finished items are
 * emitted as `element` updates.
 *
 * @param schema The schema.
 * @see {@link SchemaNode}
 */
export function arrayPropertyNames(schema: SchemaNode): string[] {
  return Object.entries(schema.properties ?? {})
    .filter(([, property]) => typeof property === "object" && property.type === "array")
    .map(([name]) => name);
}

/**
 * Turns the text pieces of one answer attempt into `partial` and `element` updates.
 *
 * @see {@link StructuredUpdate}
 */
export class StructuredAttempt {
  /**
   * The attempt.
   *
   * @see {@link StructuredDeepPartial}
   */
  readonly attempt: number;
  #arrays: string[];
  #text = "";
  #chunks = 0;
  #previous = "";
  #seen = new Set<string>();

  /**
   * Creates a new StructuredAttempt.
   *
   * @param attempt The attempt.
   * @param arrays The arrays.
   * @see {@link StructuredDeepPartial}
   */
  constructor(attempt: number, arrays: string[]) {
    this.attempt = attempt;
    this.#arrays = arrays;
  }

  /**
   * The text.
   *
   * @see {@link StructuredDeepPartial}
   */
  get text(): string {
    return this.#text;
  }

  /**
   * Pushes.
   *
   * @param piece The piece.
   * @returns The push, in order.
   * @see {@link StructuredUpdate}
   */
  push(piece: string): StructuredUpdate<Record<string, JsonValue>>[] {
    this.#text += piece;
    this.#chunks += 1;
    const snapshot = tolerantSnapshot(this.#text);
    if (snapshot === null) return [];
    const updates: StructuredUpdate<Record<string, JsonValue>>[] = [];
    const root = snapshot.value as Record<string, JsonValue>;
    for (const path of snapshot.completePaths.filter((p) => !this.#seen.has(p))) {
      const match = /^\/([^/]+)\/(\d+)$/.exec(path);
      const name = match?.[1]?.replaceAll("~1", "/").replaceAll("~0", "~");
      if (!match || name === undefined || !this.#arrays.includes(name)) continue;
      const items = root[name] as JsonValue[];
      const index = Number(match[2]);
      markPartial(items[index] as JsonValue);
      updates.push({ kind: "element", attempt: this.attempt, afterChunk: this.#chunks, path: `/${match[1]}`, index, value: items[index] as JsonValue });
    }
    for (const path of snapshot.completePaths) this.#seen.add(path);
    const key = JSON.stringify(snapshot);
    if (key === this.#previous) return updates;
    this.#previous = key;
    markPartial(snapshot.value);
    updates.push({ kind: "partial", attempt: this.attempt, afterChunk: this.#chunks, value: root, completePaths: snapshot.completePaths });
    return updates;
  }
}

/**
 * The final update for an attempt's text, checked with the same validator as tool arguments.
 *
 * @param text The text.
 * @param schema The schema.
 * @see {@link ToolSchema}
 * @see {@link StructuredUpdate}
 */
export function finalStructuredUpdate<T>(text: string, schema: ToolSchema): StructuredUpdate<T> {
  let parsed: JsonValue;
  try {
    parsed = JSON.parse(text) as JsonValue;
  } catch {
    return { kind: "failed", violations: ["/ is not valid JSON"] };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return { kind: "failed", violations: ["/ must be object"] };
  const violations = validateToolInput(schema, parsed);
  return violations.length ? { kind: "failed", violations } : { kind: "complete", value: parsed as T };
}
