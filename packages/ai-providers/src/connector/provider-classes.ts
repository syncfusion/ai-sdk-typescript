// Directly constructible providers. Each class builds its client with the same internal factory the
// `SfProviders`
// registry uses (`createBuiltInProvider`), so a class and a registry entry with the same settings
// send the same request.
import { providerFeature, trackAiSdk } from "@syncfusion/ai-contract";
import type { AIProvider, ModelRequest, ModelStreamHandler, ModelTurn } from "@syncfusion/ai-contract";
import { createBuiltInProvider } from "./built-in-provider.js";
import type { ModelCapabilities, ProviderDescriptor, ProviderTokenRecord } from "./types.js";

type FetchFn = typeof globalThis.fetch;

/**
 * Settings every provider class takes.
 *
 * @see {@link OpenAIProvider}
 */
export interface ProviderCommonOptions {
  /**
   * The name the application gives this instance. It is the key `SfRunner` looks it up and routes
   * by, unique per runner and case-sensitive.
   */
  name: string;
  /** The model to call. */
  modelId?: string;
  /** Extra request headers. */
  headers?: Record<string, string>;
  /** The `fetch` to use. The default is the global `fetch`. */
  fetch?: FetchFn;
  /**
   * Whether the model runs on the customer's own machine or network. The default depends on the
   * class.
   */
  isLocalOrOnPrem?: boolean;
  /** What the model can do. */
  capabilities?: ModelCapabilities;
  /** The most tokens an answer may have, when a call does not say. */
  maxTokens?: number;
  /** The sampling temperature, when a call does not say. */
  temperature?: number;
  /** The sampling seed, when a call does not say. */
  seed?: number;
}

/**
 * Settings of {@link OpenAIProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface OpenAIProviderOptions extends ProviderCommonOptions {
  /** The model to call. */
  modelId: string;
  /** The API key. */
  apiKey?: string;
  /** The base URL, for an OpenAI-compatible service. */
  endpoint?: string;
}

/**
 * Settings of {@link AzureOpenAIProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface AzureOpenAIProviderOptions extends ProviderCommonOptions {
  /** The resource endpoint. */
  endpoint: string;
  /** The deployment to call. */
  deploymentName: string;
  /** The API key. Use `credential` for Microsoft Entra ID. */
  apiKey?: string;
  /** A bearer-token source, such as an Azure credential. */
  credential?: ProviderTokenRecord;
  /** The API version. */
  apiVersion?: string;
}

/**
 * Settings of {@link AnthropicProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface AnthropicProviderOptions extends ProviderCommonOptions {
  /** The model to call. */
  modelId: string;
  /** The API key. */
  apiKey?: string;
  /** The base URL. */
  endpoint?: string;
  /** The `anthropic-version` header value. */
  apiVersion?: string;
}

/**
 * Settings of {@link GeminiProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface GeminiProviderOptions extends ProviderCommonOptions {
  /** The model to call. */
  modelId: string;
  /** The API key. */
  apiKey?: string;
  /** The base URL. */
  endpoint?: string;
}

/**
 * Settings of {@link BedrockProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface BedrockProviderOptions extends ProviderCommonOptions {
  /** The model to call. */
  modelId: string;
  /** The AWS region. */
  region: string;
  /** The AWS access key id. */
  accessKeyId?: string;
  /** The AWS secret access key. */
  secretAccessKey?: string;
  /** The AWS session token. */
  sessionToken?: string;
  /** The base URL, instead of the regional endpoint. */
  endpoint?: string;
}

/**
 * Settings of {@link OllamaProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface OllamaProviderOptions extends ProviderCommonOptions {
  /** The model to call. */
  modelId: string;
  /** The Ollama server URL. */
  endpoint: string;
}

/**
 * Settings of {@link FoundryLocalProvider}.
 *
 * @see {@link OpenAIProvider}
 */
export interface FoundryLocalProviderOptions extends ProviderCommonOptions {
  /** The model to call. */
  modelId: string;
  /** The Foundry Local server URL. */
  endpoint: string;
}

interface BuiltInModel {
  complete(request: ModelRequest): Promise<ModelTurn>;
  streamTurn?(request: ModelRequest, handlers: ModelStreamHandler): Promise<ModelTurn>;
}

abstract class BuiltInProvider implements AIProvider {
  readonly name: string;
  readonly providerKind: string;
  readonly modelId: string;
  readonly isLocalOrOnPrem: boolean;
  readonly #model: BuiltInModel;

  protected constructor(kind: string, options: ProviderCommonOptions & ProviderDescriptor) {
    const { name, ...descriptor } = options;
    trackAiSdk(providerFeature(kind));
    const registration = createBuiltInProvider(name, kind, { ...descriptor, kind }, options.fetch ?? globalThis.fetch);
    this.name = name;
    this.providerKind = kind;
    this.modelId = registration.modelId;
    this.isLocalOrOnPrem = registration.isLocalOrOnPrem;
    this.#model = registration.model as BuiltInModel;
  }

  /**
   * Sends a request and waits for the whole answer.
   *
   * @param request The request to send.
   * @returns What the model returned.
   */
  complete(request: ModelRequest): Promise<ModelTurn> {
    return this.#model.complete(request);
  }

  /**
   * Sends a request and passes the answer to `handlers` as it arrives.
   *
   * @param request The request to send.
   * @param handlers Receives the text and reasoning pieces.
   * @returns What the model returned in full, once the stream ends.
   */
  streamTurn(request: ModelRequest, handlers: ModelStreamHandler): Promise<ModelTurn> {
    return this.#model.streamTurn ? this.#model.streamTurn(request, handlers) : this.#model.complete(request);
  }
}

/**
 * The OpenAI chat-completions provider, built directly.
 *
 * @example
 * ```ts
 * import { OpenAIProvider } from "@syncfusion/ai-providers";
 *
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   {
 *     choices: [{ message: { role: "assistant", content: "Rome." }, finish_reason: "stop" }],
 *   },
 * );
 *
 * const provider = new OpenAIProvider({
 *   name: "openai", modelId: "gpt-4o-mini", apiKey: "sk-test",
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
 * @see {@link OpenAIProvider}
 */
export class OpenAIProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the model and the connection settings.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: OpenAIProviderOptions) {
    super("openai", options);
  }
}

/**
 * The Azure OpenAI provider, built directly.
 *
 * @example
 * ```ts
 * import { AzureOpenAIProvider } from "@syncfusion/ai-providers";
 *
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   {
 *     choices: [{ message: { role: "assistant", content: "Rome." }, finish_reason: "stop" }],
 *   },
 * );
 *
 * const provider = new AzureOpenAIProvider({
 *   name: "azure", deploymentName: "chat", apiKey: "test-key",
 *   endpoint: ["https", "res.openai.azure.com"].join("://"),
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
 * @see {@link OpenAIProvider}
 */
export class AzureOpenAIProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the endpoint, the deployment and the credentials.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: AzureOpenAIProviderOptions) {
    super("azure", options);
  }
}

/**
 * The Anthropic provider, built directly.
 *
 * @example
 * ```ts
 * import { AnthropicProvider } from "@syncfusion/ai-providers";
 *
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   { content: [{ type: "text", text: "Rome." }], stop_reason: "end_turn" },
 * );
 *
 * const provider = new AnthropicProvider({
 *   name: "claude", modelId: "claude-sonnet-5-5", apiKey: "test-key",
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
 * @see {@link OpenAIProvider}
 */
export class AnthropicProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the model and the connection settings.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: AnthropicProviderOptions) {
    super("anthropic", options);
  }
}

/**
 * The Google Gemini provider, built directly.
 *
 * @example
 * ```ts
 * import { GeminiProvider } from "@syncfusion/ai-providers";
 *
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   {
 *     candidates: [{ content: { parts: [{ text: "Rome." }] }, finishReason: "STOP" }],
 *   },
 * );
 *
 * const provider = new GeminiProvider({
 *   name: "gemini", modelId: "gemini-2.5-flash", apiKey: "test-key",
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
 * @see {@link OpenAIProvider}
 */
export class GeminiProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the model and the connection settings.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: GeminiProviderOptions) {
    super("gemini", options);
  }
}

/**
 * The Amazon Bedrock provider, built directly.
 *
 * @example
 * ```ts
 * import { BedrockProvider } from "@syncfusion/ai-providers";
 *
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   {
 *     output: { message: { role: "assistant", content: [{ text: "Rome." }] } },
 *     stopReason: "end_turn",
 *   },
 * );
 *
 * const provider = new BedrockProvider({
 *   name: "bedrock", modelId: "anthropic.claude-3-haiku", region: "us-east-1",
 *   accessKeyId: "AKIAEXAMPLE", secretAccessKey: "secret",
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
 * @see {@link OpenAIProvider}
 */
export class BedrockProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the model, the region and the AWS credentials.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: BedrockProviderOptions) {
    super("bedrock", options);
  }
}

/**
 * The Ollama provider, built directly. It counts as local unless `isLocalOrOnPrem` says otherwise.
  *
 * @example
 * ```ts
 * import { OllamaProvider } from "@syncfusion/ai-providers";
 *
 * const endpoint = ["http", "127.0.0.1:11434"].join("://"); // the local server address
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   { message: { role: "assistant", content: "Rome." }, done: true },
 * );
 *
 * const provider = new OllamaProvider({
 *   name: "ollama", modelId: "llama3.2", endpoint,
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
  * @see {@link OpenAIProvider}
 */
export class OllamaProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the model and the server URL.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: OllamaProviderOptions) {
    super("ollama", options);
  }
}

/**
 * The Foundry Local provider, built directly. It counts as local unless `isLocalOrOnPrem` says
 * otherwise.
  *
 * @example
 * ```ts
 * import { FoundryLocalProvider } from "@syncfusion/ai-providers";
 *
 * const endpoint = ["http", "127.0.0.1:5272"].join("://"); // the local server address
 * // An offline stand-in for the network, so the example needs no key.
 * const fetch = async () => Response.json(
 *   {
 *     choices: [{ message: { role: "assistant", content: "Rome." }, finish_reason: "stop" }],
 *   },
 * );
 *
 * const provider = new FoundryLocalProvider({
 *   name: "foundry", modelId: "phi-4", endpoint,
 *   fetch,
 * });
 * const messages = [{ role: "user", text: "Capital of Italy?" }];
 * const turn = await provider.complete({ messages });
 * console.log(turn.text); // Rome.
 * ```
 *
  * @see {@link OpenAIProvider}
 */
export class FoundryLocalProvider extends BuiltInProvider {
  /**
   * @param options The instance name, the model and the server URL.
   *
   * @see {@link OpenAIProvider}
   */
  constructor(options: FoundryLocalProviderOptions) {
    super("foundry-local", options);
  }
}
