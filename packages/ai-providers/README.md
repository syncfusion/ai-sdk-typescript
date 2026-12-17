# @syncfusion/ai-providers

The model connectors of the Syncfusion® AI SDK for TypeScript: OpenAI, Azure OpenAI, Anthropic, Gemini, Amazon Bedrock, Ollama and Foundry Local, one provider class each, plus embeddings.

## Install

```bash
npm install @syncfusion/ai-core @syncfusion/ai-providers
```

Requires Node.js 20 or later.

## Quick start

Build a provider and pass it to the runner. Switching model vendors changes only the provider.

```ts
import { SfRunner } from "@syncfusion/ai-core";
import { OllamaProvider, OpenAIProvider } from "@syncfusion/ai-providers";

const local = new OllamaProvider({ name: "ollama", modelId: "qwen2.5:1.5b", endpoint: "http://127.0.0.1:11434" });
const cloud = new OpenAIProvider({ name: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY });

const runner = new SfRunner({ provider: local });
// Or fall back from one provider to the next:
const resilient = new SfRunner({ providers: [cloud, local], routing: { order: ["openai", "ollama"] } });
```

## Main features

- **Provider classes:** `OpenAIProvider`, `AzureOpenAIProvider`, `AnthropicProvider`, `GeminiProvider`, `BedrockProvider`, `OllamaProvider`, `FoundryLocalProvider`.
- **Provider options:** per-provider settings go in `providerOptions`, keyed by provider `kind`; a model turn returns `providerMetadata`.
- **Embeddings:** `embed`, `embedMany`, `cosineSimilarity`, and the `createOpenAIEmbeddingModel` and `createAzureOpenAIEmbeddingModel` creators.
- **Errors and retries:** HTTP failures are classified into typed errors, with retry settings on the runner.

Learn more in the [connecting AI models guide](https://help.syncfusion.com/ai-sdk/typescript/ai-models/connecting-models)
