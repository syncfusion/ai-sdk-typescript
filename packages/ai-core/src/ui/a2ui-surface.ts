// CreateSurface parameter dispatch (catalogId, surfaceId, theme, single-child).

/**
 * The themes a surface can use.
 *
 * @see {@link SfRunner}
 */
export type A2UiThemeKind = "light" | "dark";

/**
 * How the content of a surface is split: one child, or many.
 *
 * @see {@link SfRunner}
 */
export type A2UiContentKind = "single-child" | "multi-child";

/**
 * The content of a surface: one object, or a list of them. Its members are whatever the agent sent.
 *
 * @see {@link SfRunner}
 */
export type A2UiContent = unknown[] | Record<string, unknown>;

/**
 * A surface that is registered: where it is drawn, with which theme, and its children.
 *
 * @see {@link SfRunner}
 */
export interface A2UiSurface {
  /**
   * The id of the surface.
   */
  surfaceId: string;
  /**
   * The catalog that renders it.
   */
  catalogId: string;
  /**
   * The catalog's renderer.
   */
  renderer: object;
  /**
   * light or dark, or null.
   */
  theme: A2UiThemeKind | null;
  /**
   * The CSS variables for the theme. Empty when there is no theme.
   */
  cssVariables: Record<string, string>;
  /**
   * The content type.
   */
  contentType: A2UiContentKind;
  /**
   * Whether unwrapped.
   */
  unwrapped: boolean;
  /**
   * Copies of the content's children.
   */
  children: unknown[];
}

/**
 * The options for creating a surface.
 *
 * @see {@link SfRunner}
 */
export interface A2UiCreateSurfaceParameters {
  /**
   * The id of the catalog.
   */
  catalogId?: string;
  /**
   * The id of the surface.
   */
  surfaceId?: string;
  /**
   * The theme.
   */
  theme?: A2UiThemeKind | null;
  /**
   * The content.
   */
  content?: A2UiContent;
  /**
   * The content type.
   */
  contentType?: A2UiContentKind;
  /**
   * The id of the parent surface.
   */
  parentSurfaceId?: string;
}

/**
 * What happened to a surface.
 *
 * @see {@link SfRunner}
 */
export interface A2UiSurfaceEvent {
  /**
   * The type.
   */
  type: "created" | "updated" | "destroyed";
  /**
   * The id of the surface.
   */
  surfaceId: string;
}

const THEME_VARIABLES: Record<A2UiThemeKind, Record<string, string>> = {
  light: { "--bg-color": "white", "--text-color": "black" },
  dark: { "--bg-color": "black", "--text-color": "white" },
};

/**
 * Maps catalog ids to renderers. The `default` catalog always exists.
 *
 *
 * @example
 * ```ts
 * import { A2UiCatalogRegistry } from "@syncfusion/ai-core/ui";
 *
 * const catalogs = new A2UiCatalogRegistry();
 * catalogs.register("demo", {}); // the renderer object of the host
 * console.log(catalogs.has("demo"), catalogs.has("other")); // true false
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiCatalogRegistry {
  #renderers = new Map<string, object>([["default", { catalogId: "default" }]]);

  /**
   * Registers a renderer for a catalog.
   *
   * @param catalogId The catalog. It must not be empty.
   * @param renderer The renderer for the catalog. It replaces any earlier one.
   * @see {@link SfRunner}
   */
  register(catalogId: string, renderer: object) {
    if (typeof catalogId !== "string" || !catalogId) throw new TypeError("catalogId is required.");
    this.#renderers.set(catalogId, renderer);
  }

  /**
   * Whether the catalog is known.
   *
   * @param catalogId The catalog.
   * @returns `true` when a renderer is registered for the catalog, otherwise `false`.
   * @see {@link SfRunner}
   */
  has(catalogId: string): boolean {
    return this.#renderers.has(catalogId);
  }

  /**
   * Returns the renderer registered for a catalog.
   *
   * @param catalogId The catalog.
   * @returns The renderer of the catalog.
   * @throws {Error} When no renderer is registered for `catalogId`.
   * @see {@link SfRunner}
   */
  findRendererForCatalog(catalogId: string): object {
    const renderer = this.#renderers.get(catalogId);
    if (!renderer) throw new Error(`Unknown catalogId '${catalogId}'.`);
    return renderer;
  }
}

/**
 * Stores live surfaces by id.
 *
 *
 * @example
 * ```ts
 * import { A2UiSurfaceRegistry } from "@syncfusion/ai-core/ui";
 *
 * const surfaces = new A2UiSurfaceRegistry();
 * console.log(surfaces.get("s1")); // undefined
 * console.log(surfaces.unregister("s1")); // false
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiSurfaceRegistry {
  #surfaces = new Map<string, A2UiSurface>();

  /**
   * Stores a surface. Throws if the id is taken.
   *
   * @param surfaceId The surface's id. It must not be in use.
   * @param surface The surface.
   * @see {@link SfRunner}
   */
  register(surfaceId: string, surface: A2UiSurface) {
    if (this.#surfaces.has(surfaceId)) throw new Error(`Surface '${surfaceId}' is already registered.`);
    this.#surfaces.set(surfaceId, surface);
  }

  /**
   * Gets a surface, or null.
   *
   * @param surfaceId The surface.
   * @returns The result.
   * @see {@link SfRunner}
   */
  get(surfaceId: string): A2UiSurface | undefined {
    return this.#surfaces.get(surfaceId);
  }

  /**
   * Removes a surface.
   *
   * @param surfaceId The surface.
   * @returns `true` when it succeeds, otherwise `false`.
   * @see {@link SfRunner}
   */
  unregister(surfaceId: string): boolean {
    return this.#surfaces.delete(surfaceId);
  }

  /**
   * Number of live surfaces.
   *
   * @see {@link SfRunner}
   */
  get size() {
    return this.#surfaces.size;
  }
}

/**
 * Returns the lone child of a single-child content value, or `null` when the content is an array of
 * several children.
 *
 * @example
 * ```ts
 * import { extractSingleChild } from "@syncfusion/ai-core/ui";
 *
 * console.log(extractSingleChild([{ id: "root" }])); // { id: 'root' }
 * console.log(extractSingleChild([1, 2])); // null
 * ```
 *
 * @param content The content.
 *
 * @see {@link SfRunner}
 */
export function extractSingleChild(content: unknown): unknown {
  if (Array.isArray(content)) return content.length === 1 ? content[0] : null;
  return content;
}

function isNonEmpty(content: unknown): boolean {
  if (Array.isArray(content)) return content.length > 0;
  return content !== null && typeof content === "object" && Object.keys(content).length > 0;
}

/**
 * Creates, updates and destroys surfaces, dispatching catalogId, surfaceId, theme and content
 * shape.
 *
 *
 * @example
 * ```ts
 * import { A2UiCatalogRegistry, A2UiSurfaceController } from "@syncfusion/ai-core/ui";
 *
 * const catalogs = new A2UiCatalogRegistry();
 * catalogs.register("demo", {});
 * const controller = new A2UiSurfaceController({ catalogs });
 *
 * controller.createSurface({
 *   catalogId: "demo",
 *   surfaceId: "s1",
 *   content: [{ id: "root", type: "Text" }],
 *   contentType: "components",
 * });
 * console.log(controller.getSurface("s1").surfaceId); // s1
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiSurfaceController {
  #catalogs: A2UiCatalogRegistry; #registry: A2UiSurfaceRegistry; #listeners = new Set<(event: A2UiSurfaceEvent) => void>();

  /**
   * Creates a new A2UiSurfaceController.
   *
   * @see {@link SfRunner}
   */
  constructor({ catalogs = new A2UiCatalogRegistry(), registry = new A2UiSurfaceRegistry() }: { catalogs?: A2UiCatalogRegistry; registry?: A2UiSurfaceRegistry } = {}) {
    this.#catalogs = catalogs;
    this.#registry = registry;
  }

  /**
   * The surface registry.
   *
   * @see {@link SfRunner}
   */
  get registry(): A2UiSurfaceRegistry {
    return this.#registry;
  }

  /**
   * Validates createSurface parameters.
   *
   * @see {@link SfRunner}
   */
  validateCreateSurfaceParameters({ catalogId, surfaceId, theme, content }: A2UiCreateSurfaceParameters = {}) {
    if (typeof catalogId !== "string" || !catalogId) throw new TypeError("catalogId is required.");
    if (!this.#catalogs.has(catalogId)) throw new Error(`Unknown catalogId '${catalogId}'.`);
    if (typeof surfaceId !== "string" || !surfaceId) throw new TypeError("surfaceId is required.");
    if (this.#registry.get(surfaceId)) throw new Error(`Surface '${surfaceId}' is already registered.`);
    if (theme !== undefined && theme !== null && theme !== "light" && theme !== "dark") throw new TypeError("theme must be 'light', 'dark' or null.");
    if (!isNonEmpty(content)) throw new TypeError("content must be a non-empty object or array.");
  }

  /**
   * Subscribes to `{ type: "created" | "updated" | "destroyed", surfaceId }`. Returns an
   * unsubscribe function.
   *
   * @param listener Called with the event type and the surface id.
   * @see {@link SfRunner}
   */
  subscribe(listener: (event: A2UiSurfaceEvent) => void) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit(type: A2UiSurfaceEvent["type"], surfaceId: string) {
    for (const listener of [...this.#listeners]) listener({ type, surfaceId });
  }

  #build(base: Omit<A2UiSurface, "contentType" | "unwrapped" | "children">, content: A2UiContent, contentType: A2UiContentKind | undefined): A2UiSurface {
    const single = contentType === "single-child" || (contentType === undefined && !Array.isArray(content));
    const children = single ? [extractSingleChild(content)] : [...(content as unknown[])];
    return { ...base, contentType: single ? "single-child" : "multi-child", unwrapped: single, children };
  }

  /**
   * Creates and registers a surface. A null theme inherits from parentSurfaceId.
   *
   * @returns The surface.
   * @see {@link SfRunner}
   */
  createSurface({ catalogId, surfaceId, theme = null, content, contentType, parentSurfaceId }: A2UiCreateSurfaceParameters = {}): A2UiSurface {
    this.validateCreateSurfaceParameters({ catalogId, surfaceId, theme, content });
    const renderer = this.#catalogs.findRendererForCatalog(catalogId as string);
    const effectiveTheme = theme ?? (parentSurfaceId ? this.#registry.get(parentSurfaceId)?.theme ?? null : null);
    const surface = this.#build(
      { surfaceId: surfaceId as string, catalogId: catalogId as string, renderer, theme: effectiveTheme, cssVariables: effectiveTheme ? { ...THEME_VARIABLES[effectiveTheme] } : {} },
      content as A2UiContent,
      contentType,
    );
    this.#registry.register(surface.surfaceId, surface);
    this.#emit("created", surface.surfaceId);
    return surface;
  }

  /**
   * Replaces the content, keeping the surface id, catalog and theme.
   *
   * @param surfaceId The surface. It must exist.
   * @param content The content: a non-empty object or array.
   * @param contentType single-child for one child, or null to treat any content that is not an
   * array as one child.
   * @see {@link SfRunner}
   */
  updateSurface(surfaceId: string, content: A2UiContent, contentType?: A2UiContentKind): A2UiSurface {
    const current = this.#registry.get(surfaceId);
    if (!current) throw new Error(`Unknown surface '${surfaceId}'.`);
    if (!isNonEmpty(content)) throw new TypeError("content must be a non-empty object or array.");
    const { children, unwrapped, ...base } = current;
    const next = this.#build(base, content, contentType);
    this.#registry.unregister(surfaceId);
    this.#registry.register(surfaceId, next);
    this.#emit("updated", surfaceId);
    return next;
  }

  /**
   * Removes a surface and tells subscribers.
   *
   * @param surfaceId The surface.
   * @returns `true` when it succeeds, otherwise `false`.
   * @see {@link SfRunner}
   */
  destroySurface(surfaceId: string): boolean {
    const removed = this.#registry.unregister(surfaceId);
    if (removed) this.#emit("destroyed", surfaceId);
    return removed;
  }

  /**
   * Gets a surface, or null.
   *
   * @param surfaceId The surface.
   * @returns The surface.
   * @see {@link SfRunner}
   */
  getSurface(surfaceId: string): A2UiSurface | undefined {
    return this.#registry.get(surfaceId);
  }
}
