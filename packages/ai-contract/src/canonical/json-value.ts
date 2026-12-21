/**
 * A parsed JSON value.
 *
 * @see {@link ToolResult}
 * @see {@link ProviderOptions}
 * @see {@link ProviderMetadata}
 */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
