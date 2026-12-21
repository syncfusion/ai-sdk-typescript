/**
 * Which tool the model must call: `auto` (default), `none`, `required`, or one named tool.
 *
 * @see {@link ToolChoiceKind}
 * @see {@link ModelCallSettings}
 */
export type ToolChoice = Exclude<ToolChoiceKind, "tool"> | { readonly type: "tool"; readonly toolName: string };

/**
 * The ways a request can steer tool use: `auto`, `none`, `required`, or `tool` for one named tool.
 *
 * @see {@link ToolChoice}
 */
export type ToolChoiceKind = "auto" | "none" | "required" | "tool";
