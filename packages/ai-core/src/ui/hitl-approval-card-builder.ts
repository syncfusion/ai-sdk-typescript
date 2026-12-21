/** Builds the approval card of a tool call that waits for a person. */
import type { A2UiActionJson, A2UiComponentJson, A2UiMessageJson } from "./a2ui-types.js";

/**
 * The states of a tool call card.
 *
 * @see {@link SfRunner}
 */
export type ToolCallCardState = "AwaitingApproval" | "Running" | "Completed" | "Failed" | "Denied";

/**
 * Builds the card that asks a person to approve a tool call, as an A2UI interface, and makes sure a
 * request is answered once.
 *
 * The card shows the tool name and its parameters, with an Approve and a Reject button.
 *
 * @example
 * ```js
 * const card = HitlApprovalCardBuilder.buildApprovalCard("req-1", "send_email",
 *   { to: "a@example.com" });
 * HitlApprovalCardBuilder.validateApprovalCard(card); // true
 * ```
 */
/**
 * The approval card as an A2UI definition.
 *
 * @see {@link SfRunner}
 */
export interface HitlApprovalCard {
  /**
   * The id of the surface.
   */
  surfaceId: string;
  /**
   * The version.
   */
  version: string;
  /**
   * The components.
   */
  components: A2UiComponentJson[];
  /**
   * The messages.
   */
  messages: A2UiMessageJson[];
}

/**
 * Builds the approval card for a tool call and tracks which requests were already resolved.
 *
 *
 * @example
 * ```ts
 * import { HitlApprovalCardBuilder } from "@syncfusion/ai-core/ui";
 *
 * const card = HitlApprovalCardBuilder.buildApprovalCard("req-1", "refund_order", { orderId: 42 });
 * console.log(HitlApprovalCardBuilder.validateApprovalCard(card)); // true
 *
 * const builder = new HitlApprovalCardBuilder();
 * console.log(builder.tryRecordSingleShotDecision("req-1")); // true
 * console.log(builder.tryRecordSingleShotDecision("req-1")); // false
 * ```
 *
 * @see {@link SfRunner}
 */
export class HitlApprovalCardBuilder {
  /**
   * How long to wait for a decision before the request counts as expired, in milliseconds: `45000`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly DEFAULT_TIMEOUT_MS = 45_000;
  #resolvedRequestIds = new Set<string>();

  /**
   * Builds the approval card.
   *
   * @param {string} requestId The id of the approval request.
   * @param {string} toolName The tool that wants to run.
   * @param {Record<string, unknown>} [parameters] The tool's input, shown as rows.
   * @returns {{surfaceId: string, version: string, components: object[]}} The A2UI definition of
   * the card.
   * @see {@link SfRunner}
   */
  static buildApprovalCard(requestId: string, toolName: string, parameters: Record<string, unknown> | null = {}): HitlApprovalCard {
    const paramIds: string[] = [];
    const components: A2UiComponentJson[] = [];
    let idx = 0;
    for (const [k, v] of Object.entries(parameters ?? {})) {
      const curIdx = idx++;
      const rowId = `param_row_${curIdx}`;
      const keyTextId = `param_key_${curIdx}`;
      const valTextId = `param_val_${curIdx}`;
      paramIds.push(rowId);
      components.push({ id: keyTextId, component: "Text", text: k, variant: "caption" });
      components.push({ id: valTextId, component: "Text", text: String(v ?? ""), variant: "body" });
      components.push({
        id: rowId,
        component: "Row",
        children: [keyTextId, valTextId],
        key: k,
        value: String(v ?? ""),
      });
    }
    components.push({ id: "lbl_approve", component: "Text", text: "Approve" });
    components.push({
      id: "btn_approve",
      component: "Button",
      child: "lbl_approve",
      label: "Approve",
      action: "approve",
      onClick: { event: { name: "approve", context: { requestId, toolName } } },
    });
    components.push({ id: "lbl_reject", component: "Text", text: "Reject" });
    components.push({
      id: "btn_reject",
      component: "Button",
      child: "lbl_reject",
      label: "Reject",
      action: "reject",
      onClick: { event: { name: "reject", context: { requestId, toolName } } },
    });
    components.push({ id: "action_row", component: "Row", children: ["btn_approve", "btn_reject"] });
    const bodyChildren = [...paramIds, "action_row"];
    components.push({ id: "card_body", component: "Column", children: bodyChildren });
    components.unshift({
      id: "root",
      component: "Card",
      title: `Approve ${toolName}`,
      requestId,
      child: "card_body",
      children: bodyChildren,
    });
    const surfaceId = `hitl-${requestId}`;
    const messages: A2UiMessageJson[] = [
      {
        version: "v0.9",
        createSurface: { surfaceId, catalogId: "syncfusion-a2ui-catalog" },
      },
      {
        version: "v0.9",
        updateComponents: {
          surfaceId,
          components: JSON.parse(JSON.stringify(components)),
        },
      },
    ];
    return {
      surfaceId,
      version: "v0.9",
      components,
      messages,
    };
  }

  /**
   * Checks that a card has a root card, an Approve button and a Reject button.
   *
   * @param {object} card The card definition.
   * @returns {boolean} `true` when the card is complete.
   * @see {@link SfRunner}
   */
  static validateApprovalCard(card: { components?: A2UiComponentJson[] } | null | undefined): boolean {
    const comps = card?.components;
    if (!Array.isArray(comps)) return false;
    const hasRoot = comps.some((c) => c?.id === "root" && c?.component === "Card");
    const clickEventName = (c: A2UiComponentJson) => (c.onClick as A2UiActionJson | undefined)?.event?.name;
    const hasApprove = comps.some(
      (c) =>
        c?.component === "Button" &&
        (c?.action === "approve" || clickEventName(c) === "approve"),
    );
    const hasReject = comps.some(
      (c) =>
        c?.component === "Button" &&
        (c?.action === "reject" || clickEventName(c) === "reject"),
    );
    return hasRoot && hasApprove && hasReject;
  }

  /**
   * Records that a request was answered. Use it so a double click does not decide twice.
   *
   * @param {string} requestId The id of the approval request.
   * @returns {boolean} `true` the first time, and `false` when the request was already answered.
   * @see {@link SfRunner}
   */
  tryRecordSingleShotDecision(requestId: string): boolean {
    if (this.#resolvedRequestIds.has(requestId)) return false;
    this.#resolvedRequestIds.add(requestId);
    return true;
  }
}
