/** Evaluates the expressions of an A2UI surface. */
import { isJsonObject } from "./a2ui-json-object.js";
import { a2uiRegexTest } from "./a2ui-safety-checks.js";

/**
 * Evaluates the small expression language that an AI-generated interface uses for data binding and
 * validation.
 *
 * Expressions are written as `${...}` inside a text. They can read data with a JSON Pointer
 * (`/user/name`) and call
 * a fixed set of safe functions such as `required`, `regex`, `length`, `numeric`, `email`,
 * `formatCurrency`, `formatDate`,
 * `pluralize`, `openUrl` (only `http`, `https` and `mailto`), the logical functions `and`, `or` and
 * `not`, and the
 * comparisons `eq`, `gt`, `contains` and `startsWith`. Nothing else runs, so an agent cannot
 * execute code on the page.
 *
 * @example
 * ```js
 * import { A2UiExpressionEvaluator } from "@syncfusion/ai-ui-core";
 *
 * const data = { user: { name: "Ada" }, total: 12.5 };
 * const template = "Hello ${/user/name}, you owe ${formatCurrency(/total, '$')}";
 * A2UiExpressionEvaluator.interpolate(template, data);
 * // "Hello Ada, you owe $12.50"
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiExpressionEvaluator {
  /**
   * The deepest level of nested expressions that is allowed: `10`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly MAX_EXPRESSION_DEPTH = 10;
  static #BLOCKED_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);
  static #EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  /**
   * Reads a value from a data model with a JSON Pointer.
   *
   * @param {unknown} root The data model.
   * @param {string} pointer A JSON Pointer such as `/user/name`. A pointer that starts with `./` is
   * read from `relativeContext`.
   * @param {unknown} [relativeContext] The object that a relative pointer starts from.
   * @returns {unknown} The value, or `null` when the path does not exist.
   * @throws {Error} When the pointer contains `__proto__`, `constructor` or `prototype`.
   * @see {@link SfRunner}
   */
  static resolveJsonPointer(root: unknown, pointer: string | null | undefined, relativeContext: unknown = null): unknown {
    if (!pointer || pointer === "/") return root;
    const s = String(pointer);
    let current: unknown = s.startsWith("./") ? (relativeContext ?? root) : root;
    const trimmed = s.startsWith("./") ? s.slice(2) : s.replace(/^\/+/, "");

    for (const rawSeg of trimmed.split("/").filter(Boolean)) {
      const seg = rawSeg.replace(/~1/g, "/").replace(/~0/g, "~");
      if (A2UiExpressionEvaluator.#BLOCKED_SEGMENTS.has(seg.toLowerCase())) {
        throw new Error(`Blocked prototype-pollution pointer segment '${seg}'.`);
      }
      if (Array.isArray(current)) {
        const idx = Number.parseInt(seg, 10);
        if (Number.isNaN(idx) || idx < 0 || idx >= current.length) return null;
        current = current[idx];
      } else if (isJsonObject(current)) {
        if (!Object.prototype.hasOwnProperty.call(current, seg)) return null;
        current = current[seg];
      } else {
        return null;
      }
    }
    return current ?? null;
  }

  /**
   * Replaces each `${...}` in a text with the value of its expression.
   *
   * @param {string} template The text.
   * @param {unknown} dataModel The data model.
   * @param {number} [depth=0] The nesting level, used to limit recursion.
   * @returns {string} The text. A value that is missing becomes an empty text.
   * @throws {Error} When expressions are nested deeper than
   * `A2UiExpressionEvaluator.MAX_EXPRESSION_DEPTH`, or an expression is not valid.
   * @see {@link SfRunner}
   */
  static interpolate(template: string | null | undefined, dataModel: unknown, depth = 0): string {
    if (!template) return "";
    if (depth > A2UiExpressionEvaluator.MAX_EXPRESSION_DEPTH) {
      throw new Error(`Maximum expression depth (${A2UiExpressionEvaluator.MAX_EXPRESSION_DEPTH}) exceeded.`);
    }
    return String(template).replace(/\$\{([^}]+)\}/g, (_, expr: string) => {
      const val = A2UiExpressionEvaluator.evaluateExpression(expr.trim(), dataModel, depth + 1);
      return val === null || val === undefined ? "" : String(val);
    });
  }

  /**
   * Evaluates one expression, such as a JSON Pointer or a function call.
   *
   * @param {string} expr The expression, without the `${` and `}`.
   * @param {unknown} dataModel The data model.
   * @param {number} [depth=0] The nesting level.
   * @returns {unknown} The value.
   * @throws {Error} When the expression is nested too deep, or calls a function that is not
   * allowed.
   * @see {@link SfRunner}
   */
  static evaluateExpression(expr: string | null | undefined, dataModel: unknown, depth = 0): unknown {
    if (depth > A2UiExpressionEvaluator.MAX_EXPRESSION_DEPTH) {
      throw new Error(`Maximum expression depth (${A2UiExpressionEvaluator.MAX_EXPRESSION_DEPTH}) exceeded.`);
    }
    const trimmed = String(expr ?? "").trim();
    if (trimmed.startsWith("/") || trimmed.startsWith("./")) {
      return A2UiExpressionEvaluator.resolveJsonPointer(dataModel, trimmed);
    }
    const openParen = trimmed.indexOf("(");
    if (openParen > 0 && trimmed.endsWith(")")) {
      const fnName = trimmed.slice(0, openParen).trim();
      const argsRaw = trimmed.slice(openParen + 1, -1);
      const args = A2UiExpressionEvaluator.#splitArgs(argsRaw).map((a) =>
        A2UiExpressionEvaluator.#evalArg(a, dataModel, depth + 1),
      );
      return A2UiExpressionEvaluator.invokeFunction(fnName, ...args);
    }
    return A2UiExpressionEvaluator.#evalArg(trimmed, dataModel, depth);
  }

  /**
   * Calls one of the allowed functions.
   *
   * @param {string} name The function name, for example `required` or `formatCurrency`.
   * @param {...unknown} args The arguments.
   * @returns {unknown} The result.
   * @throws {Error} When the function is unknown, or `openUrl` gets a URL with a scheme other than
   * `http`, `https` or `mailto`.
   * @see {@link SfRunner}
   */
  static invokeFunction(name: string, ...args: unknown[]): unknown {
    const s0 = args.length > 0 && args[0] !== null && args[0] !== undefined ? String(args[0]) : "";
    const s1 = args.length > 1 && args[1] !== null && args[1] !== undefined ? String(args[1]) : "";

    switch (name) {
      case "required":
        return s0.trim().length > 0;
      case "regex":
        return a2uiRegexTest(s1, s0);
      case "length":
        if (args.length === 1) return s0.length;
        if (args.length === 2) return s0.length >= Number(args[1]);
        return s0.length >= Number(args[1]) && s0.length <= Number(args[2]);
      case "numeric": {
        const n = Number(s0);
        return (
          !Number.isNaN(n) &&
          (args.length < 2 || n >= Number(args[1])) &&
          (args.length < 3 || n <= Number(args[2]))
        );
      }
      case "email":
        return A2UiExpressionEvaluator.#EMAIL_RE.test(s0);
      case "formatString":
        return s0.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i) + 1] ?? ""));
      case "formatNumber":
        return Number(args[0] ?? 0).toFixed(2);
      case "formatCurrency":
        return `${s1 || "$"}${Number(args[0] ?? 0).toFixed(2)}`;
      case "formatDate": {
        const d = new Date(s0);
        return Number.isNaN(d.getTime()) ? s0 : d.toISOString().slice(0, 10);
      }
      case "pluralize":
        return Number(args[0]) === 1 ? s1 : args.length > 2 ? String(args[2]) : `${s1}s`;
      case "openUrl": {
        if (/^(https?:|mailto:)/i.test(s0.trim())) return s0;
        throw new Error(`Disallowed URL scheme in openUrl: '${s0}'.`);
      }
      case "and":
        return args.every(Boolean);
      case "or":
        return args.some(Boolean);
      case "not":
        return !args[0];
      case "eq":
      case "equals":
        return s0 === s1;
      case "neq":
      case "notEquals":
        return s0 !== s1;
      case "gt":
      case "greaterThan":
        return Number(args[0]) > Number(args[1]);
      case "lt":
      case "lessThan":
        return Number(args[0]) < Number(args[1]);
      case "gte":
      case "greaterThanOrEqual":
        return Number(args[0]) >= Number(args[1]);
      case "lte":
      case "lessThanOrEqual":
        return Number(args[0]) <= Number(args[1]);
      case "add":
        return Number(args[0] ?? 0) + Number(args[1] ?? 0);
      case "subtract":
        return Number(args[0] ?? 0) - Number(args[1] ?? 0);
      case "multiply":
        return Number(args[0] ?? 0) * Number(args[1] ?? 0);
      case "divide": {
        const denom = Number(args[1] ?? 0);
        return Math.abs(denom) < 1e-12 ? 0 : Number(args[0] ?? 0) / denom;
      }
      case "contains":
        return s0.includes(s1);
      case "startsWith":
        return s0.startsWith(s1);
      case "endsWith":
        return s0.endsWith(s1);
      case "upper":
        return s0.toUpperCase();
      case "lower":
        return s0.toLowerCase();
      default:
        throw new Error(`Unknown A2UI function '${name}'.`);
    }
  }

  static #splitArgs(raw: string | null | undefined): string[] {
    if (!raw || !raw.trim()) return [];
    const list: string[] = [];
    let depth = 0;
    let quote = "";
    let start = 0;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (quote) {
        if (ch === quote && raw[i - 1] !== "\\") quote = "";
        continue;
      }
      if (ch === "'" || ch === '"') quote = ch;
      else if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      else if (ch === "," && depth === 0) {
        list.push(raw.slice(start, i).trim());
        start = i + 1;
      }
    }
    list.push(raw.slice(start).trim());
    return list;
  }

  static #evalArg(arg: string, dataModel: unknown, depth: number): unknown {
    if (!arg) return "";
    if ((arg.startsWith("'") && arg.endsWith("'")) || (arg.startsWith('"') && arg.endsWith('"'))) {
      return arg.slice(1, -1);
    }
    if (arg === "true") return true;
    if (arg === "false") return false;
    if (/^-?\d+(?:\.\d+)?$/.test(arg)) return Number(arg);
    if (arg.startsWith("/") || arg.startsWith("./") || arg.includes("(")) {
      return A2UiExpressionEvaluator.evaluateExpression(arg, dataModel, depth);
    }
    return arg;
  }
}
