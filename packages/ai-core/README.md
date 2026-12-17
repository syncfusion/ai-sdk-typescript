# @syncfusion/ai-core

The agent runner of the Syncfusion® AI SDK for TypeScript: model calls, tools with approval, provider routing and fallback, context assembly, structured output, streaming and the run lifecycle.

## Install

```bash
npm install @syncfusion/ai-core @syncfusion/ai-contract @syncfusion/ai-providers
```

Requires Node.js 20 or later.

## Quickstart: a weather agent

A typed tool, `generate`, `stream` and `stopWhen`.

```ts
import { jsonSchema, tool } from "@syncfusion/ai-contract";
import { SfRunner, isStepCount } from "@syncfusion/ai-core";
import { OllamaProvider } from "@syncfusion/ai-providers";

const getWeather = tool({
  name: "get_weather",
  description: "Get the current weather in a city",
  inputSchema: jsonSchema<{ city: string }>({ type: "object", properties: { city: { type: "string" } }, required: ["city"] }),
  execute: async ({ city }) => ({ city, temperatureC: 21, sky: "sunny" }),
});

const provider = new OllamaProvider({ name: "ollama", modelId: "qwen2.5:1.5b", endpoint: "http://127.0.0.1:11434" });

// The loop ends when the model answers, or after 5 steps.
const runner = new SfRunner({
  provider,
  instructions: "You answer weather questions. Use the get_weather tool.",
  tools: [getWeather],
  stopWhen: [isStepCount(5)],
});

// generate: wait for the whole answer.
const result = await runner.generate("What is the weather in Rome?");
console.log(result.text, result.usage.totalTokens);

// stream: read the text as it is written, then the same result.
const streaming = runner.stream("What is the weather in Rome?");
for await (const piece of streaming.textStream) process.stdout.write(piece);
console.log((await streaming.result).steps.length, "steps");
```

## Main features

- **Providers and fallback:** pass one `provider`, or several with `providers` and `routing: { order }`. `runner.getProvider("primary")` returns the instance.
  ```ts
  const runner = new SfRunner({ providers: [primary, backup], routing: { order: ["primary", "backup"] } });
  ```
- **Your own model function:** `createDelegateProvider({ complete })` wraps any function, which is also how tests script a model.
- **Tools with approval:** a tool marked `requiresApproval` pauses the run; resume it with `runner.resume({ runId, toolCallId, approved })`.
- **Structured output:** `Output` constrains the answer to a schema.
- **Stop conditions:** `isStepCount(n)` and the other `stopWhen` helpers end a tool loop.
- **`@syncfusion/ai-core/ui` (experimental):** A2UI, trace panel and JS host view models. These APIs can change in a minor release.
