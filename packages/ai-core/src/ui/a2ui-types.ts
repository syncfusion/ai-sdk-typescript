/** Types of A2UI messages, surfaces, errors and host themes. */
import type { GuardrailFinding, RunSpan } from "@syncfusion/ai-contract";
import type { A2UiJsonObject } from "./a2ui-json-object.js";

/**
 * The tool call an agent attached to a component, in either of the shapes an agent may send.
 *
 * @see {@link SfRunner}
 */
export interface A2UiActionJson {
  /**
   * The id.
   */
  id?: string;
  /**
   * The name.
   */
  name?: string;
  /**
   * The name of the tool.
   */
  toolName?: string;
  /**
   * The event.
   */
  event?: {
    /**
     * The name of the event.
     */
    name?: string;
    /**
     * The name of the tool the event runs.
     */
    toolName?: string;
    /**
     * The context of the event.
     */
    context?: {
      /**
       * The name of the tool the event runs.
       */
      toolName?: string;
    };
  };
}

/**
 * One component as an agent sent it. Every member is optional because the agent is not trusted.
 *
 * @see {@link SfRunner}
 */
export interface A2UiComponentJson {
  /**
   * The id.
   */
  id?: string;
  /**
   * The component.
   */
  component?: string;
  /**
   * The component type.
   */
  componentType?: string;
  /**
   * The bind.
   */
  bind?: {
    /**
     * The JSON Pointer of the data the component shows or edits.
     */
    path?: string;
  };
  /**
   * The action.
   */
  action?: string | A2UiActionJson;
  /**
   * The children.
   */
  children?: string[];
  [prop: string]: unknown;
}

/**
 * One A2UI message as an agent sent it. Every member is optional because the agent is not trusted.
 *
 * @see {@link SfRunner}
 */
export interface A2UiMessageJson {
  /**
   * The version.
   */
  version?: string;
  /**
   * The delete surface.
   */
  deleteSurface?: unknown;
  /**
   * The create surface.
   */
  createSurface?: A2UiJsonObject;
  /**
   * The update data model.
   */
  updateDataModel?: {
    /**
     * The whole data model, when it is replaced.
     */
    dataModel?: A2UiJsonObject;
    /**
     * The new value at `path`.
     */
    value?: unknown;
    /**
     * The JSON Pointer of the value to change.
     */
    path?: string;
  };
  /**
   * The update components.
   */
  updateComponents?: {
    /**
     * The id of the surface to update.
     */
    surfaceId?: string;
    /**
     * The components of the surface.
     */
    components?: A2UiComponentJson[];
  };
}

/**
 * The definition of a surface: its id, version and the messages that build it.
 *
 * @see {@link SfRunner}
 */
export interface A2UiSurfaceDefinition {
  /**
   * The id of the surface.
   */
  surfaceId: string;
  /**
   * The version.
   */
  version?: string;
  /**
   * The render target.
   */
  renderTarget?: string;
  /**
   * The id of the catalog palette.
   */
  catalogPaletteId?: string;
  /**
   * The messages.
   */
  messages?: A2UiJsonObject[];
}

/**
 * The action half of a message that came back from a surface.
 *
 * @see {@link SfRunner}
 */
export interface A2UiRawClientAction {
  /**
   * The id.
   */
  id?: string;
  /**
   * The id of the action.
   */
  actionId?: string;
  /**
   * The name.
   */
  name?: string;
  /**
   * The id of the surface.
   */
  surfaceId?: string;
  /**
   * The id of the component.
   */
  componentId?: string;
  /**
   * The id of the source component.
   */
  sourceComponentId?: string;
  /**
   * The name of the tool.
   */
  toolName?: string;
  /**
   * The context.
   */
  context?: A2UiJsonObject & { toolName?: string };
}

/**
 * A message that came back from a surface, in either of its two shapes.
 *
 * @see {@link SfRunner}
 */
export interface A2UiRawClientMessage {
  /**
   * The id of the surface.
   */
  surfaceId?: string;
  /**
   * The name of the linked tool.
   */
  linkedToolName?: string;
  /**
   * The id of the action.
   */
  actionId?: string;
  /**
   * The name.
   */
  name?: string;
  /**
   * The id.
   */
  id?: string;
  /**
   * The id of the component.
   */
  componentId?: string;
  /**
   * The id of the source component.
   */
  sourceComponentId?: string;
  /**
   * The data model.
   */
  dataModel?: unknown;
  /**
   * The updated data model.
   */
  updatedDataModel?: unknown;
  /**
   * The surfaces.
   */
  surfaces?: Record<string, unknown>;
  /**
   * The context.
   */
  context?: A2UiJsonObject & { toolName?: string };
  /**
   * The action.
   */
  action?: A2UiRawClientAction;
}

/**
 * A client message in the one standard shape.
 *
 * @see {@link SfRunner}
 */
export interface A2UiParsedClientMessage {
  /**
   * The id of the surface.
   */
  surfaceId: string;
  /**
   * The id of the action.
   */
  actionId: string;
  /**
   * The id of the component.
   */
  componentId: string;
  /**
   * The updated data model.
   */
  updatedDataModel: unknown;
  /**
   * The name of the linked tool.
   */
  linkedToolName: string | null;
}

/**
 * The message sent to the agent when a person uses a component.
 *
 * @see {@link SfRunner}
 */
export interface A2UiClientMessage {
  /**
   * The version.
   */
  version: string;
  /**
   * The id.
   */
  id: string;
  /**
   * The action.
   */
  action: {
    /**
     * The id of the action.
     */
    id: string;
    /**
     * The id of the surface the action came from.
     */
    surfaceId: string;
    /**
     * The id of the component the action came from.
     */
    componentId: string;
    /**
     * The name of the tool the action runs.
     */
    toolName?: string;
  };
  /**
   * The data model.
   */
  dataModel: A2UiJsonObject;
}

/**
 * An error from an AI-generated interface: a message, an `Error`, or an error object.
 *
 * @see {@link SfRunner}
 */
export type A2UiErrorInput =
  | string
  | Error
  | { code?: string; Code?: string; message?: string; Message?: string; componentType?: string; component?: string };

/**
 * The guardrail record built for a surface error.
 *
 * @see {@link SfRunner}
 */
export interface A2UiErrorRecord {
  /**
   * The id of the run.
   */
  runId: string;
  /**
   * The id of the surface.
   */
  surfaceId: string;
  /**
   * The guardrail span.
   */
  guardrailSpan: RunSpan;
  /**
   * The guardrail finding.
   */
  guardrailFinding: GuardrailFinding;
  /**
   * The diagnostic card.
   */
  diagnosticCard: A2UiPolicyDiagnosticCard;
}

/**
 * A host theme: the resolved design tokens of the application around the surface.
 *
 * @see {@link SfRunner}
 */
export interface A2UiHostTheme {
  /**
   * The mode.
   */
  mode: "light" | "dark";
  /**
   * The primary color.
   */
  primaryColor: string;
  /**
   * The primary hover color.
   */
  primaryHoverColor: string;
  /**
   * The surface background.
   */
  surfaceBackground: string;
  /**
   * The page background.
   */
  pageBackground: string;
  /**
   * The text color.
   */
  textColor: string;
  /**
   * The muted text color.
   */
  mutedTextColor: string;
  /**
   * The border color.
   */
  borderColor: string;
  /**
   * The font family.
   */
  fontFamily: string;
  /**
   * The border radius.
   */
  borderRadius: string;
  /**
   * The chart palette colors.
   */
  chartPaletteColors: string[];
}

/**
 * Optional host theme values. Anything left out is taken from the defaults.
 *
 * @see {@link SfRunner}
 */
export type A2UiHostThemeOverrides = Partial<Omit<A2UiHostTheme, "mode">> & { mode?: "light" | "dark" };

/**
 * Red, green and blue, each from 0 to 255.
 *
 * @see {@link SfRunner}
 */
export type A2UiRgbTuple = [number, number, number];

/**
 * The explanation that a person sees in place of an AI-generated interface that was blocked.
 *
 * It names the surface, the component that was not allowed, and why. The default rule id is
 * `a2ui.catalog.whitelist`, which means the component is not in the host's palette.
 *
 *
 *
 * @example
 * ```ts
 * import { A2UiPolicyDiagnosticCard } from "@syncfusion/ai-core/ui";
 *
 * const card = new A2UiPolicyDiagnosticCard({
 *   id: "s1",
 *   disallowedComponentType: "Marquee",
 *   reason: "Not in the palette.",
 * });
 * console.log(card.ruleId); // a2ui.catalog.whitelist
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiPolicyDiagnosticCard {
  /**
   * The component type that was refused.
   *
   * @see {@link SfRunner}
   */
  readonly disallowedComponentType: string;
  /**
   * A readable explanation.
   *
   * @see {@link SfRunner}
   */
  readonly reason: string;
  /**
   * The rule that blocked it. Defaults to a2ui.catalog.whitelist.
   *
   * @see {@link SfRunner}
   */
  readonly ruleId: string;
  /**
   * The surface that was blocked.
   *
   * @see {@link SfRunner}
   */
  readonly surfaceId: string;
  /**
   * @param {object} options
   * @param {string} options.surfaceId The blocked surface.
   * @param {string} options.disallowedComponentType The component type that was not allowed.
   * @param {string} options.reason A short explanation that is safe to show.
   * @param {string} [options.ruleId="a2ui.catalog.whitelist"] The guardrail rule that blocked it.
   * @see {@link SfRunner}
   */
  constructor({ id: surfaceId, disallowedComponentType, reason, ruleId = "a2ui.catalog.whitelist" }: { id: string; disallowedComponentType: string; reason: string; ruleId?: string }) {
    this.surfaceId = surfaceId;
    this.disallowedComponentType = disallowedComponentType;
    this.reason = reason;
    this.ruleId = ruleId;
  }
}

/**
 * One component in an AI-generated interface, such as a button or a text field, with the data and
 * the tool it is bound to.
 *
 *
 * @example
 * ```ts
 * import { A2UiComponentNode } from "@syncfusion/ai-core/ui";
 *
 * const node = new A2UiComponentNode({ id: "save-button", type: "Button", actionId: "save" });
 * console.log(node.type, node.actionId); // Button save
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiComponentNode {
  /**
   * The action the component triggers, or null.
   *
   * @see {@link SfRunner}
   */
  readonly actionId: string | null;
  /**
   * JSON Pointer to the data this component shows or edits, or null.
   *
   * @see {@link SfRunner}
   */
  readonly bindingPath: string | null;
  /**
   * Identifiers of child components, or null.
   *
   * @see {@link SfRunner}
   */
  readonly children: string[] | null;
  /**
   * The component type, such as Button.
   *
   * @see {@link SfRunner}
   */
  readonly type: string;
  /**
   * The component identifier.
   *
   * @see {@link SfRunner}
   */
  readonly id: string;
  /**
   * The tool the action runs, or null.
   *
   * @see {@link SfRunner}
   */
  readonly linkedToolName: string | null;
  /**
   * The component as it was received, or null.
   *
   * @see {@link SfRunner}
   */
  readonly rawNode: A2UiComponentJson | null;
  /**
   * @param {object} options
   * @param {string} options.id The component id.
   * @param {string} options.componentType The component type, for example `Button`.
   * @param {string | null} [options.bindingPath] The JSON Pointer of the data the component shows
   * or edits.
   * @param {string | null} [options.actionId] The id of the action the component raises, for
   * example when it is clicked.
   * @param {string | null} [options.linkedToolName] The tool that runs for that action.
   * @param {string[] | null} [options.children] The ids of the child components.
   * @param {object | null} [options.rawNode] The component as the agent sent it.
   * @see {@link SfRunner}
   */
  constructor({
    id,
    type: componentType,
    bindingPath = null,
    actionId = null,
    linkedToolName = null,
    children = null,
    rawNode = null,
  }: {
    id: string;
    type: string;
    bindingPath?: string | null;
    actionId?: string | null;
    linkedToolName?: string | null;
    children?: string[] | null;
    rawNode?: A2UiComponentJson | null;
  }) {
    this.id = id;
    this.type = componentType;
    this.bindingPath = bindingPath;
    this.actionId = actionId;
    this.linkedToolName = linkedToolName;
    this.children = children;
    this.rawNode = rawNode;
  }
}
