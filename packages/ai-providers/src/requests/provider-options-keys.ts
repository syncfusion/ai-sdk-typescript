// Keys the SDK owns per provider. Provider options may not set them.
const OPENAI_RESERVED: ReadonlyArray<string> = Object.freeze(["model", "messages", "tools", "tool_choice", "stream", "stream_options"]);

/**
 * Top-level request keys that `providerOptions.<kind>` cannot set, by provider kind.
 *
 * @see {@link ProviderTokenRecord}
 */
export const RESERVED_PROVIDER_OPTION_KEYS: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
  openai: OPENAI_RESERVED,
  "foundry-local": OPENAI_RESERVED,
  azure: OPENAI_RESERVED,
  anthropic: Object.freeze(["model", "messages", "system", "tools", "tool_choice", "stream"]),
  gemini: Object.freeze(["contents", "systemInstruction", "tools", "toolConfig"]),
  bedrock: Object.freeze(["messages", "system", "toolConfig"]),
  ollama: Object.freeze(["model", "messages", "tools", "stream"]),
});

/**
 * Other kinds whose options a provider reads first, so its own key wins.
 *
 * @see {@link ProviderTokenRecord}
 */
export const PROVIDER_OPTION_ALIASES: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
  azure: Object.freeze(["openai"]),
  "foundry-local": Object.freeze(["openai"]),
});
