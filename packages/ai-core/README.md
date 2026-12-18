# @syncfusion/ai-core

The agent runtime for the Syncfusion AI SDK for TypeScript. It provides model calls, typed tools, provider routing and fallback, context assembly, structured output, streaming, approvals, stop conditions, and the run lifecycle.

## Installation

```bash
npm install @syncfusion/ai-core @syncfusion/ai-contract @syncfusion/ai-providers
```

Requires Node.js 20 or later.

## Quick Start

Define a typed tool, create a provider, and run the agent:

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

const runner = new SfRunner({
  provider,
  instructions: "You answer weather questions. Use the get_weather tool.",
  tools: [getWeather],
  stopWhen: [isStepCount(5)],
});

const result = await runner.generate("What is the weather in Rome?");
console.log(result.text, result.usage.totalTokens);
```

## Streaming

```ts
const streaming = runner.stream("What is the weather in Rome?");
for await (const piece of streaming.textStream) process.stdout.write(piece);
console.log((await streaming.result).steps.length, "steps");
```

## Structured Output

```ts
import { Output, SfRunner } from "@syncfusion/ai-core";

const runner = new SfRunner({
  provider,
  outputSchema: Output.object({
    schema: {
      type: "object",
      properties: {
        city: { type: "string" },
        temperatureC: { type: "number" },
      },
      required: ["city", "temperatureC"],
      additionalProperties: false,
    },
  }),
});

const result = await runner.generate("Return JSON for the weather in Paris.");
console.log(result.output);
```

## Routing and Fallback

Pass multiple providers and choose a route order:

```ts
const runner = new SfRunner({
  providers: [primary, backup],
  routing: { order: ["primary", "backup"] },
});
```

Use `isStepCount()`, `hasToolCall()`, `isLoopFinished()`, or `isTokenBudget()` to control when a tool loop ends.

## Approvals

Tools can pause a run before execution:

```ts
const refund = tool({
  name: "refund",
  description: "Refund an order",
  inputSchema: {
    type: "object",
    properties: {
      orderId: {
        type: "string",
        description: "The order ID to refund",
      },
    },
    required: ["orderId"],
    additionalProperties: false,
  },
  requiresApproval: true,
  execute: async () => "refunded",
});

const paused = await runner.generate("Refund order 123", {
  id: "refund-order-123",
});

if (paused.isPaused) {
  const approval = paused.pendingApprovals?.[0];

  if (!approval) {
    throw new Error("The paused run has no pending approval");
  }

  const resumed = await runner.resume({
    runId: paused.record.id,
    toolCallId: approval.toolCallId,
    approved: true,
  });

  console.log(resumed.text);
}
```

## Test a Model

`createDelegateProvider()` wraps a complete or streaming function, so tests and custom model integrations need no network call:

```ts
import { createDelegateProvider, SfRunner } from "@syncfusion/ai-core";

const provider = createDelegateProvider({
  complete: async () => ({ text: "Rome." }),
});

const result = await new SfRunner({ provider }).generate("Capital of Italy?");
console.log(result.text);
```

## Main Features

- **Providers and fallback:** pass one `provider`, or several with `providers` and `routing: { order }`. `runner.getProvider("primary")` returns the instance.
  ```ts
  const runner = new SfRunner({ providers: [primary, backup], routing: { order: ["primary", "backup"] } });
  ```
- **Your own model function:** `createDelegateProvider({ complete })` wraps any function, which is also how tests script a model.
- **Tools with approval:** a tool marked `requiresApproval` pauses the run; resume it with `runner.resume({ runId, toolCallId, approved })`.
- **Structured output:** `Output` constrains the answer to a schema.
- **Stop conditions:** `isStepCount(n)` and the other `stopWhen` helpers end a tool loop.
- **`@syncfusion/ai-core/ui` (experimental):** A2UI, trace panel and JS host view models. These APIs can change in a minor release.

## Related Packages

- [AI Contract](../ai-contract)
- [AI Providers](../ai-providers)
- [AI Governance](../ai-governance)
- [AI Diagnostics](../ai-diagnostics)
