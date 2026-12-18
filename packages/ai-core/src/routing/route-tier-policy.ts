/** Maps a task kind to a policy tier. */
/**
 * Maps a prompt's difficulty to the kind of model that should answer it.
 *
 * By default `simple` uses `cheap`, `medium` uses `fast` and `complex` uses `best`.
 *
 * @example
 * ```ts
 * import { RouteTierPolicy } from "@syncfusion/ai-core/router";
 *
 * const policy = new RouteTierPolicy();
 * policy.set({ Easy: "fast", Hard: "best" });
 * console.log(policy.getAlias("easy")); // fast
 * console.log(policy.getAlias("unknown")); // best
 * ```
 *
 * @see {@link SfRunner}
 */
export class RouteTierPolicy {
  /**
   * The default mapping from difficulty to model alias.
   *
   * @type {{simple: string, medium: string, complex: string}}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_ALIASES_BY_TIER = Object.freeze({
    simple: "cheap",
    medium: "fast",
    complex: "best",
  });

  #map: Record<string, string> = { ...RouteTierPolicy.DEFAULT_ALIASES_BY_TIER };

  /**
   * Replaces the mapping.
   *
   * @param {Record<string, string>} map Difficulty names (any case) mapped to model aliases.
   * @see {@link SfRunner}
   */
  set(map: Record<string, string>) {
    this.#map = {};
    for (const [k, v] of Object.entries(map ?? {})) {
      this.#map[k.toLowerCase()] = v;
    }
  }

  /**
   * Looks up the alias for a difficulty.
   *
   * @param {string} tier The difficulty, such as `medium`.
   * @returns {string} The alias. Unknown difficulties get `best`.
   * @see {@link SfRunner}
   */
  getAlias(tier: string) {
    const key = String(tier ?? "").toLowerCase();
    return this.#map[key] ?? (RouteTierPolicy.DEFAULT_ALIASES_BY_TIER as Record<string, string>)[key] ?? "best";
  }
}
