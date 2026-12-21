/** Fills the placeholders of a prompt from the context. */
/**
 * Fills `{{placeholders}}` in a text with values, including the current date and time.
 *
 * Placeholders use dotted paths such as `{{user.name}}`. Two built-in values are always available:
 * `{{system.current_time}}` (an ISO 8601 UTC time) and `{{system.current_date}}` (`YYYY-MM-DD`).
 *
 * @example
 * ```js
 * import { ContextPlaceholderResolver } from "@syncfusion/ai-core/context";
 *
 * ContextPlaceholderResolver.resolve("Hello {{user.name}}, today is {{system.current_date}}.",
 *   { user: { name: "Ada" } });
 * ```
 * @see {@link SfRunner}
 */
export class ContextPlaceholderResolver {
  /**
   * Replaces the placeholders in `template`.
   *
   * @param {string} template The text with placeholders. An empty value returns `""`.
   * @param {object} [context] The values, as nested objects or as keys with dots.
   * @param {"KeepLiteral" | "TagUnresolved" | "ThrowError"} [unresolvedMode="KeepLiteral"] What to
   * do with
   * a placeholder that has no value: leave it as it is, replace it with `[UNRESOLVED:path]`, or
   * throw.
   * @param {Date | string | number | null} [nowUtc] The time to use for the `system.*` values. The
   * default is now.
   * @returns {string} The text with the values filled in. Objects are written as JSON.
   * @throws {Error} In `ThrowError` mode, listing every placeholder that is missing.
   * @see {@link SfRunner}
   */
  static resolve(
    template: unknown,
    context: Record<string, unknown> | null | undefined = {},
    unresolvedMode: "KeepLiteral" | "ThrowError" | "TagUnresolved" | string = "KeepLiteral",
    nowUtc: Date | string | number | null = null,
  ): string {
    if (!template) return "";
    const missing: string[] = [];
    const currentNow = nowUtc instanceof Date ? nowUtc : nowUtc ? new Date(nowUtc) : new Date();

    const resolved = String(template).replace(/\{\{\s*([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*)\s*\}\}/g, (match, path) => {
      const val = ContextPlaceholderResolver.#resolvePath(path, context, currentNow);
      if (val !== undefined && val !== null) {
        return typeof val === "object" ? JSON.stringify(val) : String(val);
      }
      if (unresolvedMode === "ThrowError") {
        missing.push(path);
        return match;
      }
      return unresolvedMode === "TagUnresolved" ? `[UNRESOLVED:${path}]` : match;
    });

    if (missing.length > 0) {
      throw new Error(`Missing required placeholder variables: ${missing.join(", ")}`);
    }
    return resolved;
  }

  static #resolvePath(path: string, context: unknown, nowDate: Date): unknown {
    if (path === "system.current_time") {
      return nowDate.toISOString();
    }
    if (path === "system.current_date") {
      return nowDate.toISOString().slice(0, 10);
    }
    if (!context || typeof context !== "object") return undefined;
    const root = context as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(root, path) && root[path] !== undefined) {
      return root[path];
    }
    const segments = path.split(".");
    let cur: unknown = root;
    for (const seg of segments) {
      if (cur && typeof cur === "object" && Object.prototype.hasOwnProperty.call(cur, seg)) {
        cur = (cur as Record<string, unknown>)[seg];
      } else {
        return undefined;
      }
    }
    return cur;
  }
}
