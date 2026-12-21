/** Builds the view model of an A2UI surface. */
import { A2UiCatalogPalette } from "@syncfusion/ai-contract";
import type { GuardrailFinding, RunSpan } from "@syncfusion/ai-contract";
import { A2UiComponentNode, A2UiPolicyDiagnosticCard } from "./a2ui-types.js";
import type { A2UiActionJson, A2UiClientMessage, A2UiMessageJson, A2UiParsedClientMessage, A2UiRawClientMessage, A2UiSurfaceDefinition } from "./a2ui-types.js";
import { isJsonObject } from "./a2ui-json-object.js";
import type { A2UiJsonObject } from "./a2ui-json-object.js";
import { DANGEROUS_HTML_RE, assertSafePointerSegments } from "./a2ui-safety-checks.js";

/**
 * The state of one AI-generated interface (an A2UI surface): its components, its data, and the
 * tools its buttons call.
 *
 * An agent sends a surface as a list of messages (add components, update data, delete the surface).
 * This class reads the
 * messages, and keeps the result so a UI can draw it. Safety comes first: a surface that holds a
 * script tag, an
 * event-handler attribute, or a component that is not in the host's palette is blocked, and a
 * diagnostic card is
 * produced in its place. A button's action is turned back into a message that names the tool to
 * run.
 *
 * @example
 * ```js
 * import { A2UiSurfaceViewModel, A2UiCatalogPalette } from "@syncfusion/ai-ui-core";
 *
 * const palette = new A2UiCatalogPalette("support-desk", ["Card", "Button", "Text"]);
 * const surface = new A2UiSurfaceViewModel(definition, palette);
 * if (surface.isBlocked) console.warn(surface.policyDiagnosticCard.reason);
 * else render(surface.components);
 * ```
 *
 *
 * @see {@link SfRunner}
 */
export class A2UiSurfaceViewModel {
  /**
   * The identifier of the component palette in use.
   *
   * @see {@link SfRunner}
   */
  readonly catalogPaletteId: string;
  /**
   * The guardrail finding recorded when the surface was blocked, or null.
   *
   * @see {@link SfRunner}
   */
  get guardrailFinding(): GuardrailFinding | null {
    return this.#guardrailFinding;
  }

  #guardrailFinding: GuardrailFinding | null;
  /**
   * The guardrail trace span recorded when the surface was blocked, or null.
   *
   * @see {@link SfRunner}
   */
  get guardrailSpan(): RunSpan | null {
    return this.#guardrailSpan;
  }

  #guardrailSpan: RunSpan | null;
  /**
   * Whether the surface was deleted by the model.
   *
   * @see {@link SfRunner}
   */
  get isDeleted(): boolean {
    return this.#isDeleted;
  }

  #isDeleted: boolean;
  /**
   * The explanation of why the surface was blocked, or null.
   *
   * @see {@link SfRunner}
   */
  get policyDiagnosticCard(): A2UiPolicyDiagnosticCard | null {
    return this.#policyDiagnosticCard;
  }

  #policyDiagnosticCard: A2UiPolicyDiagnosticCard | null;
  /**
   * Gets where the surface is shown. It is inline when the definition has none.
   *
   * @see {@link SfRunner}
   */
  readonly renderTarget: string;
  /**
   * The surface identifier.
   *
   * @see {@link SfRunner}
   */
  readonly id: string;
  /**
   * The protocol version. It is 0.9 when the definition has none.
   *
   * @see {@link SfRunner}
   */
  readonly version: string;
  /**
   * The A2UI protocol versions that are supported: `0.9`, `0.9.1`, and `1.0`, with or without a
   * leading `v`.
   *
   * @type {ReadonlyArray<string>}
   * @see {@link SfRunner}
   */
  static readonly SUPPORTED_VERSIONS = Object.freeze(["0.9", "0.9.1", "1.0", "v0.9", "v0.9.1", "v1.0"]);
  #palette: A2UiCatalogPalette | null;
  #components: A2UiComponentNode[] = [];
  #boundToolsByAction = new Map<string, string>();
  #boundToolsByComponent = new Map<string, string>();
  #messages: A2UiMessageJson[] = [];
  #dataModel: A2UiJsonObject = {};

  static #normalizeVersion(version: string | undefined) {
    const raw = String(version || "0.9").trim();
    return raw.replace(/^[vV]/, "");
  }

  /**
   * @param {object} definition The surface definition.
   * @param {string} definition.surfaceId The surface id.
   * @param {string} [definition.version="0.9"] The A2UI version.
   * @param {"inline" | "artifact"} [definition.renderTarget="inline"] Where the surface is shown:
   * in the conversation, or in the artifact workspace.
   * @param {string} [definition.catalogPaletteId] The id of the palette the surface was made for.
   * @param {object[]} [definition.messages] The A2UI messages that build the surface.
   * @param {A2UiCatalogPalette | null} [palette] The palette that decides which components are
   * allowed. Without one, every component is allowed.
   * @throws {TypeError} When the definition has no `surfaceId`.
   * @throws {Error} When the version is not supported.
   * @see {@link SfRunner}
   */
  constructor(definition: A2UiSurfaceDefinition, palette: A2UiCatalogPalette | null = null) {
    if (!definition?.surfaceId) {
      throw new TypeError("A2UiSurfaceViewModel requires a definition with a surfaceId.");
    }
    this.id = definition.surfaceId;
    const normalized = A2UiSurfaceViewModel.#normalizeVersion(definition.version);
    if (!["0.9", "0.9.1", "1.0"].includes(normalized)) {
      throw new Error(
        `Unsupported A2UI protocol version '${definition.version}'. Supported versions: 0.9, 0.9.1, 1.0.`,
      );
    }
    this.version = normalized;
    this.renderTarget = definition.renderTarget ?? "inline";
    this.catalogPaletteId = definition.catalogPaletteId ?? palette?.id ?? "syncfusion-a2ui-catalog";
    this.#palette = palette;
    this.#isDeleted = false;
    this.#policyDiagnosticCard = null;
    this.#guardrailSpan = null;
    this.#guardrailFinding = null;
    this.#messages = Array.isArray(definition.messages) ? (JSON.parse(JSON.stringify(definition.messages)) as A2UiMessageJson[]) : [];
    this.#processMessages(this.#messages);
  }

  /**
   * Whether the surface was blocked by a safety rule. A blocked surface has no components.
   *
   * @type {boolean}
   * @see {@link SfRunner}
   */
  get isBlocked() {
    return this.#policyDiagnosticCard !== null;
  }

  /**
   * A copy of the components of the surface, in order.
   *
   * @type {A2UiComponentNode[]}
   * @see {@link SfRunner}
   */
  get components(): A2UiComponentNode[] {
    return [...this.#components];
  }

  /**
   * A copy of the map from an action id to the tool it runs.
   *
   * @type {Map<string, string>}
   * @see {@link SfRunner}
   */
  get boundToolsByAction() {
    return new Map(this.#boundToolsByAction);
  }

  /**
   * The A2UI messages that build the surface.
   *
   * @see {@link SfRunner}
   */
  get messages(): A2UiMessageJson[] {
    return JSON.parse(JSON.stringify(this.#messages));
  }

  /**
   * Returns the A2UI messages that build the surface.
   *
   * @returns The to a2 ui messages, in order.
   * @see {@link SfRunner}
   */
  toA2UiMessages(): A2UiMessageJson[] {
    return JSON.parse(JSON.stringify(this.#messages));
  }

  /**
   * Returns the surface's A2UI messages as JSON.
   *
   * @see {@link SfRunner}
   */
  getMessagesJson() {
    return JSON.stringify({ messages: this.#messages });
  }

  /**
   * Returns a copy of the surface's data.
   *
   * @returns {object} The data model.
   * @see {@link SfRunner}
   */
  getDataModel(): A2UiJsonObject {
    return JSON.parse(JSON.stringify(this.#dataModel));
  }

  /**
   * Reads one value from the surface's data.
   *
   * @param {string} pointer A JSON Pointer such as `/customer/name`. `/` or an empty value returns
   * the whole data model.
   * @returns {unknown} A copy of the value, or `undefined` when the path does not exist.
   * @throws {Error} When the pointer contains `__proto__`, `constructor` or `prototype`.
   * @see {@link SfRunner}
   */
  getPointerValue(pointer: string | null | undefined): unknown {
    if (!pointer || pointer === "/") return this.getDataModel();
    const segments = String(pointer)
      .replace(/^\//, "")
      .split("/")
      .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
    assertSafePointerSegments(segments);
    let current: unknown = this.#dataModel;
    for (const seg of segments) {
      if (isJsonObject(current) && Object.prototype.hasOwnProperty.call(current, seg)) {
        current = current[seg];
      } else {
        return undefined;
      }
    }
    return current === undefined ? undefined : JSON.parse(JSON.stringify(current));
  }

  /**
   * Writes one value into the surface's data, creating the objects on the path when needed.
   *
   * @param {string} pointer A JSON Pointer such as `/customer/name`. It must start with `/`.
   * @param {unknown} value The value. `undefined` is stored as `null`.
   * @throws {Error} When the pointer does not start with `/`, or contains `__proto__`,
   * `constructor` or `prototype`.
   * @see {@link SfRunner}
   */
  setPointerValue(pointer: string | null | undefined, value: unknown) {
    if (!pointer || !String(pointer).startsWith("/")) {
      throw new Error("JSON Pointer must start with '/'.");
    }
    const segments = String(pointer)
      .slice(1)
      .split("/")
      .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
    assertSafePointerSegments(segments);
    let current: A2UiJsonObject = this.#dataModel;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i];
      if (!Object.prototype.hasOwnProperty.call(current, seg) || !isJsonObject(current[seg])) {
        current[seg] = {};
      }
      current = current[seg] as A2UiJsonObject;
    }
    current[segments.at(-1)!] = value === undefined ? null : JSON.parse(JSON.stringify(value));
  }

  /**
   * Finds the tool that an action or a component is bound to.
   *
   * @param {string} actionId The action id.
   * @param {string | null} [componentId] The component id, used when the action has no tool.
   * @returns {string | null} The tool name, or `null` when nothing is bound.
   * @see {@link SfRunner}
   */
  resolveBoundToolName(actionId: string | null | undefined, componentId: string | null = null): string | null {
    if (actionId && this.#boundToolsByAction.has(actionId)) {
      return this.#boundToolsByAction.get(actionId) ?? null;
    }
    if (componentId && this.#boundToolsByComponent.has(componentId)) {
      return this.#boundToolsByComponent.get(componentId) ?? null;
    }
    return null;
  }

  /**
   * Finds a component by its id.
   *
   * @param {string} componentId The component id.
   * @returns {A2UiComponentNode | null} The component, or `null` when it does not exist.
   * @see {@link SfRunner}
   */
  getComponent(componentId: string | null | undefined): A2UiComponentNode | null {
    return this.#components.find((c) => c.id === componentId) ?? null;
  }

  /**
   * Lists the column names of a table component.
   *
   * @param {string} componentId The component id.
   * @returns {string[]} The column field names, or an empty array when the component has no
   * columns.
   * @see {@link SfRunner}
   */
  getColumns(componentId: string | null | undefined): string[] {
    const comp = this.getComponent(componentId);
    const cols = comp?.rawNode?.columns;
    if (!Array.isArray(cols)) return [];
    return cols
      .map((c: unknown) => {
        if (typeof c === "string") return c;
        const name = isJsonObject(c) ? (c.field ?? c.headerText) : undefined;
        return typeof name === "string" ? name : "";
      })
      .filter((s) => s.length > 0);
  }

  /**
   * Reads the data that a component is bound to.
   *
   * @param {string} componentId The component id.
   * @returns {unknown} The value, or `undefined` when the component has no binding.
   * @see {@link SfRunner}
   */
  getComponentBoundValue(componentId: string | null | undefined): unknown {
    const comp = this.getComponent(componentId);
    return comp?.bindingPath ? this.getPointerValue(comp.bindingPath) : undefined;
  }

  /**
   * Changes the data that a component is bound to, for example when the person types in a field.
   *
   * @param {string} componentId The component id.
   * @param {unknown} value The new value.
   * @returns {boolean} `true` when the component has a binding and the value was written.
   * @see {@link SfRunner}
   */
  updateComponentValue(componentId: string | null | undefined, value: unknown): boolean {
    const comp = this.getComponent(componentId);
    if (!comp?.bindingPath) return false;
    this.setPointerValue(comp.bindingPath, value);
    return true;
  }

  /**
   * Builds the message to send to the agent when the person uses a component, for example when they
   * click a button.
   *
   * @param {string} actionId The action that was raised.
   * @param {string} componentId The component that raised it.
   * @returns {{version: string, surfaceId: string, action: {id: string, surfaceId: string,
   * componentId: string, toolName?: string}, dataModel: object}}
   *   The message, with the tool to run and the current data.
   * @see {@link SfRunner}
   */
  buildClientMessage(actionId: string, componentId: string): A2UiClientMessage {
    const toolName = this.resolveBoundToolName(actionId, componentId);
    return {
      version: this.version,
      id: this.id,
      action: {
        id: actionId,
        surfaceId: this.id,
        componentId,
        ...(toolName ? { toolName } : {}),
      },
      dataModel: this.getDataModel(),
    };
  }

  /**
   * Reads a message that came back from a surface, in either of its two shapes, into one standard
   * shape.
   *
   * @param {object} message The message.
   * @param {Map<string, A2UiSurfaceViewModel> | Record<string, A2UiSurfaceViewModel> | null}
   * [knownSurfaces] The mounted surfaces. When the
   *   message names a surface, the tool and the data are filled in from it.
   * @returns {{surfaceId: string, actionId: string, componentId: string, updatedDataModel: unknown,
   * linkedToolName: string | null}} The parsed message.
   * @see {@link SfRunner}
   */
  static parseClientMessage(
    message: A2UiRawClientMessage | null | undefined,
    knownSurfaces: Map<string, A2UiSurfaceViewModel> | Record<string, A2UiSurfaceViewModel> | null = null,
  ): A2UiParsedClientMessage {
    let surfaceId = message?.surfaceId ?? "";
    let actionId = "";
    let componentId = "";
    let linkedToolName: string | null = message?.linkedToolName ?? null;

    if (message?.action && typeof message.action === "object") {
      if (!surfaceId && message.action.surfaceId) surfaceId = message.action.surfaceId;
      actionId = message.action.id || message.action.actionId || message.action.name || "";
      componentId = message.action.componentId || message.action.sourceComponentId || "";
      if (!linkedToolName) {
        linkedToolName = message.action.toolName || message.action.context?.toolName || null;
      }
    } else {
      actionId = message?.actionId || message?.name || message?.id || "";
      componentId = message?.componentId || message?.sourceComponentId || "";
      if (!linkedToolName && message?.context?.toolName) {
        linkedToolName = message.context.toolName;
      }
    }

    let updatedDataModel: unknown = message?.dataModel ?? message?.updatedDataModel;
    if (
      updatedDataModel === undefined &&
      surfaceId &&
      message?.surfaces &&
      typeof message.surfaces === "object" &&
      message.surfaces[surfaceId] !== undefined
    ) {
      updatedDataModel = message.surfaces[surfaceId];
    }
    if (updatedDataModel === undefined && message?.action?.context && typeof message.action.context === "object") {
      updatedDataModel = message.action.context;
    } else if (updatedDataModel === undefined && message?.context && typeof message.context === "object") {
      updatedDataModel = message.context;
    }

    const surface = knownSurfaces instanceof Map ? knownSurfaces.get(surfaceId) : knownSurfaces?.[surfaceId];
    if (surface) {
      if (!linkedToolName) linkedToolName = surface.resolveBoundToolName(actionId, componentId);
      if (updatedDataModel === undefined) updatedDataModel = surface.getDataModel();
    }

    return {
      surfaceId,
      actionId,
      componentId,
      updatedDataModel,
      linkedToolName,
    };
  }

  #processMessages(messages: A2UiMessageJson[]) {
    for (const msg of messages) {
      const raw = JSON.stringify(msg ?? {});
      if (DANGEROUS_HTML_RE.test(raw)) {
        this.#blockSurface("<script>", `Blocked raw script injection on surface '${this.id}'.`);
        return;
      }
      if (!msg || typeof msg !== "object") continue;

      if (msg.deleteSurface) {
        this.#isDeleted = true;
        this.#components = [];
        continue;
      }

      if (msg.updateDataModel && typeof msg.updateDataModel === "object") {
        if (msg.updateDataModel.dataModel && typeof msg.updateDataModel.dataModel === "object") {
          this.#dataModel = JSON.parse(JSON.stringify(msg.updateDataModel.dataModel));
        } else if (msg.updateDataModel.value !== undefined) {
          if (typeof msg.updateDataModel.path === "string" && msg.updateDataModel.path) {
            this.setPointerValue(msg.updateDataModel.path, msg.updateDataModel.value);
          } else if (msg.updateDataModel.value && typeof msg.updateDataModel.value === "object") {
            this.#dataModel = JSON.parse(JSON.stringify(msg.updateDataModel.value));
          }
        }
      }

      if (Array.isArray(msg.updateComponents?.components)) {
        for (const comp of msg.updateComponents.components) {
          if (!comp || typeof comp !== "object") continue;
          const id = comp.id ?? "";
          const compType = comp.componentType ?? comp.component ?? "";

          if (this.#palette && !this.#palette.isComponentAllowed(compType)) {
            this.#blockSurface(
              compType,
              `Blocked unapproved A2UI component '${compType}' on surface '${this.id}'.`,
            );
            return;
          }

          let bindingPath = comp.bind?.path ?? null;
          if (!bindingPath) {
            for (const v of Object.values(comp)) {
              if (isJsonObject(v) && typeof v.path === "string") {
                bindingPath = v.path;
                break;
              }
            }
          }

          let actionId: string | null = null;
          let linkedToolName: string | null = null;
          const extractActionFromProp = (actObj: A2UiActionJson | string | undefined) => {
            if (!actObj || typeof actObj !== "object") return;
            const aId = actObj.event?.name ?? actObj.id ?? actObj.name ?? null;
            const tName =
              actObj.event?.toolName ??
              actObj.toolName ??
              actObj.event?.context?.toolName ??
              actObj.event?.name ??
              null;
            if (!actionId && aId) actionId = aId;
            if (!linkedToolName && tName) linkedToolName = tName;
            if (aId && tName) {
              this.#boundToolsByAction.set(aId, tName);
            }
            if (id && tName) {
              this.#boundToolsByComponent.set(id, tName);
            }
          };

          if (comp.action && typeof comp.action === "object") {
            extractActionFromProp(comp.action);
          }
          for (const [propKey, propVal] of Object.entries(comp)) {
            if (["action", "id", "component", "componentType", "children", "bind"].includes(propKey)) continue;
            if (
              propVal &&
              typeof propVal === "object" &&
              (propKey.startsWith("on") ||
                ["clicked", "created", "documentChange"].includes(propKey) ||
                (propVal as A2UiActionJson).event !== undefined)
            ) {
              extractActionFromProp(propVal as A2UiActionJson);
            }
          }

          this.#components.push(
            new A2UiComponentNode({
              id,
              type: compType,
              bindingPath,
              actionId,
              linkedToolName,
              children: Array.isArray(comp.children) ? [...comp.children] : null,
              rawNode: JSON.parse(JSON.stringify(comp)),
            }),
          );
        }
      }
    }
  }

  #blockSurface(disallowedComponent: string, reason: string) {
    this.#components = [];
    this.#policyDiagnosticCard = new A2UiPolicyDiagnosticCard({
      id: this.id,
      disallowedComponentType: disallowedComponent,
      reason,
    });
    this.#guardrailSpan = { kind: "guardrail", startOffset: 0, state: "error" };
    this.#guardrailFinding = {
      ruleId: "a2ui.catalog.whitelist",
      category: "SchemaInvalid",
      severity: "High",
      actionTaken: "Sanitize",
      description: reason,
    };
  }
}
