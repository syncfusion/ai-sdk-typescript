/**
 * The definition of a generated UI surface: its id, version, render target and A2UI messages.
 *
 * @see {@link ModelTurn}
 * @see {@link RunRecord}
 */
export interface UIDefinition {
  /**
   * The id of the surface.
   */
  surfaceId: string;
  /**
   * The version of the A2UI protocol the messages follow.
   */
  version: string;
  /**
   * Where to show the surface: `inline` in the chat or as an `artifact`. Absent means the host
   * decides.
   */
  renderTarget?: "inline" | "artifact";
  /**
   * The id of the component palette the surface uses.
   */
  catalogPaletteId?: string;
  /**
   * The A2UI messages that build the surface.
   */
  messages: Record<string, unknown>[];
}
