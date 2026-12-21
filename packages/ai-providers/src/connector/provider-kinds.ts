/**
 * The model providers the SDK can talk to directly, without an extra package:
 * `openai`, `azure`, `anthropic`, `gemini`, `bedrock`, `ollama` and `foundry-local`.
 *
 * Use these names as the `kind` of a provider you register with {@link OpenAIProvider}. `ollama`
 * and `foundry-local` run on your own machine, so they count as local models.
 *
 * @type {ReadonlyArray<string>}
 *
 * @see {@link OpenAIProvider}
 */
export const BUILTIN_PROVIDER_KINDS = Object.freeze([
  "openai",
  "azure",
  "anthropic",
  "gemini",
  "bedrock",
  "ollama",
  "foundry-local",
]);

export const LOCAL_PROVIDER_KINDS = new Set(["ollama", "foundry-local", "on-device"]);
