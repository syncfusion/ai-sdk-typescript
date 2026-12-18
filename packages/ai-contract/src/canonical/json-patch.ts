import { canonicalizeJson } from "./canonical-json.js";

const FORBIDDEN_PATCH_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);

function parseJsonPointer(pointer: string | null | undefined): string[] {
  const s = String(pointer ?? "");
  if (s === "") return [];
  if (!s.startsWith("/")) {
    throw new Error(`Invalid JSON Pointer '${s}': must start with '/'.`);
  }
  const parts = s
    .slice(1)
    .split("/")
    .map((seg) => seg.replace(/~1/g, "/").replace(/~0/g, "~"));
  for (const seg of parts) {
    if (FORBIDDEN_PATCH_SEGMENTS.has(seg)) {
      throw new Error(`Forbidden JSON Pointer segment '${seg}' in '${s}'.`);
    }
  }
  return parts;
}

function getAtJsonPointer(root: unknown, segments: string[]): unknown {
  let cur: unknown = root;
  for (const seg of segments) {
    if (Array.isArray(cur)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) {
        throw new Error(`JSON Pointer array index '${seg}' out of bounds.`);
      }
      cur = cur[idx];
    } else if (cur && typeof cur === "object") {
      if (!Object.prototype.hasOwnProperty.call(cur, seg)) {
        throw new Error(`JSON Pointer segment '${seg}' not found.`);
      }
      cur = (cur as Record<string, unknown>)[seg];
    } else {
      throw new Error(`Cannot traverse segment '${seg}' on scalar value.`);
    }
  }
  return cur;
}

function setAtJsonPointer(root: unknown, segments: string[], value: unknown, insertArray = true): unknown {
  const clonedVal = value === undefined ? null : JSON.parse(JSON.stringify(value));
  if (segments.length === 0) return clonedVal;
  const parent = getAtJsonPointer(root, segments.slice(0, -1));
  const last = segments[segments.length - 1] as string;
  if (Array.isArray(parent)) {
    if (last === "-") {
      parent.push(clonedVal);
    } else {
      const idx = Number(last);
      const maxIdx = insertArray ? parent.length : parent.length - 1;
      if (!Number.isInteger(idx) || idx < 0 || idx > maxIdx) {
        throw new Error(`Invalid array index '${last}' in JSON Patch.`);
      }
      if (insertArray) parent.splice(idx, 0, clonedVal);
      else parent[idx] = clonedVal;
    }
  } else if (parent && typeof parent === "object") {
    (parent as Record<string, unknown>)[last] = clonedVal;
  } else {
    throw new Error(`Target parent for '${last}' is not an object or array.`);
  }
  return root;
}

function removeAtJsonPointer(root: unknown, segments: string[]): unknown {
  if (segments.length === 0) throw new Error("Cannot remove root document.");
  const parent = getAtJsonPointer(root, segments.slice(0, -1));
  const last = segments[segments.length - 1] as string;
  if (Array.isArray(parent)) {
    const idx = Number(last);
    if (!Number.isInteger(idx) || idx < 0 || idx >= parent.length) {
      throw new Error(`Invalid array index '${last}' in JSON Patch remove.`);
    }
    parent.splice(idx, 1);
  } else if (parent && typeof parent === "object" && Object.prototype.hasOwnProperty.call(parent, last)) {
    delete (parent as Record<string, unknown>)[last];
  } else {
    throw new Error(`JSON Pointer property '${last}' does not exist.`);
  }
  return root;
}

/**
 * Applies a list of RFC 6902 JSON Patch operations to a document and returns the patched copy.
 *
 * The input document is never changed: the patch works on a deep copy. All six operations are
 * supported (`add`, `remove`, `replace`, `move`, `copy`, `test`). Paths are RFC 6901 JSON
 * Pointers, and the segments `__proto__`, `constructor` and `prototype` are refused so a patch
 * cannot change object prototypes.
 *
 * @param {unknown} document The JSON document to patch. `null` or `undefined` is treated as `{}`.
 * @param {JsonPatchOperation[]} [operations] The
 *   operations to apply, in order.
 * @returns {unknown} The patched copy of the document.
 * @throws {Error} When a pointer is malformed or points at something that does not exist, when an
 *   operation is unknown, when `move` or `copy` has no `from`, or when a `test` fails.
 *
 * @example
 * ```js
 * import { applyJsonPatch } from "@syncfusion/ai-contract";
 *
 * const result = applyJsonPatch(
 *   { name: "Ada", tags: ["a"] },
 *   [
 *     { op: "replace", path: "/name", value: "Grace" },
 *     { op: "add", path: "/tags/-", value: "b" },
 *   ],
 * );
 * // { name: "Grace", tags: ["a", "b"] }
 * ```
 * @see {@link JsonPatchOperation}
 */
export function applyJsonPatch(document: unknown, operations: JsonPatchOperation[] = []): unknown {
  let root = JSON.parse(JSON.stringify(document ?? {}));
  for (const op of operations ?? []) {
    const verb = String(op?.op ?? "").trim().toLowerCase();
    const segments = parseJsonPointer(op?.path ?? "");
    switch (verb) {
      case "add":
        root = setAtJsonPointer(root, segments, op.value, true);
        break;
      case "replace":
        getAtJsonPointer(root, segments);
        root = setAtJsonPointer(root, segments, op.value, false);
        break;
      case "remove":
        root = removeAtJsonPointer(root, segments);
        break;
      case "move": {
        if (typeof op.from !== "string") throw new Error("RFC 6902 'move' requires 'from'.");
        const fromSegs = parseJsonPointer(op.from);
        const val = getAtJsonPointer(root, fromSegs);
        root = removeAtJsonPointer(root, fromSegs);
        root = setAtJsonPointer(root, segments, val, true);
        break;
      }
      case "copy": {
        if (typeof op.from !== "string") throw new Error("RFC 6902 'copy' requires 'from'.");
        const fromSegs = parseJsonPointer(op.from);
        const val = getAtJsonPointer(root, fromSegs);
        root = setAtJsonPointer(root, segments, val, true);
        break;
      }
      case "test": {
        const actual = getAtJsonPointer(root, segments);
        if (canonicalizeJson(actual) !== canonicalizeJson(op.value)) {
          throw new Error(`RFC 6902 'test' failed at '${op.path}'.`);
        }
        break;
      }
      default:
        throw new Error(`Unsupported RFC 6902 operation '${op?.op}'.`);
    }
  }
  return root;
}

/**
 * One RFC 6902 JSON Patch operation.
 *
 * @see {@link applyJsonPatch}
 */
export interface JsonPatchOperation {
  /**
   * The operation to apply.
   */
  op: "add" | "replace" | "remove" | "move" | "copy" | "test";
  /**
   * A JSON Pointer to the target location.
   */
  path: string;
  /**
   * A JSON Pointer to the source location. Used by `move` and `copy`.
   */
  from?: string;
  /**
   * The value to write or compare. Used by `add`, `replace` and `test`.
   */
  value?: unknown;
}
