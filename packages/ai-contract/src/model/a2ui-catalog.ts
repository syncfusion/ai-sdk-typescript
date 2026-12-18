/**
 * Describes which A2UI components a host can render, so an agent only proposes interfaces the
 * host can actually show.
 *
 * Create one with {@link A2UiCatalogPalette#toCapabilities} and send it to the agent. The
 * component list is sorted so two hosts with the same palette produce identical capabilities.
 *
 * @example
 * ```ts
 * import { A2UiCatalogCapabilities } from "@syncfusion/ai-contract";
 *
 * const capabilities = new A2UiCatalogCapabilities({
 *   id: "demo-palette",
 *   allowedComponents: ["Text", "Button"],
 * });
 * console.log(capabilities.supportedSchemaVersion, capabilities.allowedComponents);
 * // 0.9 [ 'Button', 'Text' ]
 * ```
 *
 * @see {@link A2UiCatalogPalette}
 */
export class A2UiCatalogCapabilities {
  /**
   * The identifier of the palette these capabilities come from.
   *
   * @see {@link A2UiCatalogCapabilities}
   */
  paletteId: string;
  /**
   * The A2UI schema version the host understands.
   *
   * @see {@link A2UiCatalogCapabilities}
   */
  supportedSchemaVersion: string;
  /**
   * The component names the host can render, sorted.
   *
   * @see {@link A2UiCatalogCapabilities}
   */
  allowedComponents: string[];
  /**
   * @param {object} options
   * @param {string} options.id The identifier of the palette these capabilities come from.
   * @param {string} [options.supportedSchemaVersion="0.9"] The A2UI schema version the host
   * understands.
   * @param {Iterable<string>} [options.allowedComponents=[]] The component names the host can
   * render. Defaults to none.
   * @see {@link A2UiCatalogCapabilities}
   */
  constructor({ id: paletteId, supportedSchemaVersion = "0.9", allowedComponents = [] }: { id: string; supportedSchemaVersion?: string; allowedComponents?: Iterable<string> }) {
    this.paletteId = paletteId;
    this.supportedSchemaVersion = supportedSchemaVersion;
    this.allowedComponents = [...allowedComponents].sort();
  }
}

/**
 * A named set of A2UI component types that a host agrees to render.
 *
 * The palette is the host's side of the A2UI agreement: an agent-generated interface is only
 * shown when every component in it is in the palette.
 *
 * @example
 * ```js
 * import { A2UiCatalogPalette } from "@syncfusion/ai-contract";
 *
 * const palette = new A2UiCatalogPalette("support-desk", ["Card", "Button", "Text"]);
 * palette.isComponentAllowed("Card"); // true
 * palette.isComponentAllowed("Video"); // false
 * ```
 *
 * @see {@link A2UiCatalogCapabilities}
 */
export class A2UiCatalogPalette {
  /**
   * The identifier of the palette.
   *
   * @see {@link A2UiCatalogPalette}
   */
  id: string;
  /**
   * The component names the palette allows.
   *
   * @see {@link A2UiCatalogPalette}
   */
  allowedComponents: ReadonlySet<string>;
  /**
   * @param {string} paletteId A non-empty identifier for the palette.
   * @param {Iterable<string>} [allowedComponents] The component names the palette allows.
   * @throws {TypeError} When `paletteId` is empty or not a string.
   * @see {@link A2UiCatalogPalette}
   */
  constructor(paletteId: string, allowedComponents: Iterable<string> = []) {
    if (!paletteId || typeof paletteId !== "string") {
      throw new TypeError("A2UiCatalogPalette requires a non-empty paletteId.");
    }
    this.id = paletteId;
    this.allowedComponents = new Set(allowedComponents);
  }

  /**
   * Tells whether a component type may be rendered.
   *
   * @param {string} componentType The component name to check.
   * @returns {boolean} `true` when the name is a non-empty string in the palette.
   * @see {@link A2UiCatalogPalette}
   */
  isComponentAllowed(componentType: unknown): boolean {
    return typeof componentType === "string" && componentType.length > 0 && this.allowedComponents.has(componentType);
  }

  /**
   * Converts the palette to the capabilities object that is sent to an agent.
   *
   * @param {string} [supportedSchemaVersion="0.9"] The A2UI schema version the host understands.
   * @returns {A2UiCatalogCapabilities} The capabilities for this palette.
   * @see {@link A2UiCatalogPalette}
   */
  toCapabilities(supportedSchemaVersion = "0.9") {
    const normalized = String(supportedSchemaVersion || "0.9").trim().replace(/^[vV]/, "");
    return new A2UiCatalogCapabilities({
      id: this.id,
      supportedSchemaVersion: normalized,
      allowedComponents: [...this.allowedComponents],
    });
  }
}
