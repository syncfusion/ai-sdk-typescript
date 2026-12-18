# @syncfusion/ai-providers

Model connectors for the Syncfusion AI SDK for TypeScript. Provider classes implement the shared `AIProvider` contract from `@syncfusion/ai-contract`, so agent code can use the same `SfRunner` API across hosted and local models.

## Installation

```shell
npm install @syncfusion/ai-core @syncfusion/ai-providers
```

Requires Node.js 20 or later.

## Quick Start

```ts
import { SfRunner } from "@syncfusion/ai-core";
import { OllamaProvider, OpenAIProvider } from "@syncfusion/ai-providers";

const local = new OllamaProvider({
  name: "ollama",
  modelId: "qwen2.5:1.5b",
  endpoint: "http://127.0.0.1:11434",
});

const cloud = new OpenAIProvider({
  name: "openai",
  modelId: "gpt-4o-mini",
  apiKey: process.env.OPENAI_API_KEY,
});

const localRunner = new SfRunner({ provider: local });
const result = await localRunner.generate("What is an AI agent?");
console.log(result.text);
```

Switching providers changes only provider setup; tools and runner options remain unchanged.

## Supported Providers

- `OpenAIProvider`
- `AzureOpenAIProvider`
- `AnthropicProvider`
- `GeminiProvider`
- `BedrockProvider`
- `OllamaProvider`
- `FoundryLocalProvider`

Provider options are specific to each class. A model turn can also return provider metadata, including provider-specific response details.

## Routing and Fallback

Pass multiple providers and control the route order:

```ts
const resilient = new SfRunner({
  providers: [cloud, local],
  routing: { order: ["openai", "ollama"] },
});
```

## Embeddings

```ts
import {
  embed,
  embedMany,
  cosineSimilarity,
  createOpenAIEmbeddingModel,
} from "@syncfusion/ai-providers";

const model = createOpenAIEmbeddingModel({
  modelId: "text-embedding-3-small",
  apiKey: process.env.OPENAI_API_KEY,
});

const one = await embed({ model, value: "A typed tool" });
const many = await embedMany({
  model,
  values: ["TypeScript", "AI agents"],
});

console.log(cosineSimilarity(one.embedding, many.embeddings[0]));
```

The package also exports `createAzureOpenAIEmbeddingModel()` for Azure OpenAI embeddings.

## HTTP Errors

Provider HTTP failures are normalized to SDK errors. Retry behavior is configured through the runner rather than by directly mutating provider responses.

## Related Packages

- [AI Contract](../ai-contract)
- [AI Core](../ai-core)
- [AI Governance](../ai-governance)
- [AI Diagnostics](../ai-diagnostics)

See the [Connecting AI Models guide](https://help.syncfusion.com/ai-sdk/typescript/ai-models/connecting-models).
