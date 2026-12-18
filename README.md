# Syncfusion AI SDK for TypeScript

The Syncfusion AI SDK for TypeScript is a provider-neutral library for building, running, testing, and observing AI agents in Node.js applications.

It brings typed tools, model routing, structured output, approvals, guardrails, run records, telemetry, evaluation, and provider integrations into one consistent API.

## Why Syncfusion AI SDK?

- **Type-safe tools** - Define typed tool inputs and outputs with `tool()`, JSON Schema, or Standard Schema validators.
- **Provider-neutral agents** - Use OpenAI, Azure OpenAI, Anthropic, Gemini, Amazon Bedrock, Ollama, or Foundry Local through a shared provider interface.
- **Automatic tool loops** - Run multi-step agents with `SfRunner`, streaming updates, stop conditions, retries, and tool execution.
- **Built-in governance** - Add role-based tool authorization, approval workflows, PII redaction, guardrails, audit sinks, and network safety checks.
- **Observability and evaluation** - Export OpenTelemetry traces, replay runs, calculate costs, score responses, and inspect traces locally.
- **Testable by default** - Use a delegate provider or mock model behavior without making network calls.

## Requirements

- Node.js 20 or later
- npm or another Node.js package manager

The packages are ES modules and browser bundles are not a supported target in this release.

## Installation

Install the core runtime, shared contract, and a provider package:

```shell
npm install @syncfusion/ai-core @syncfusion/ai-contract @syncfusion/ai-providers
```

Add governance and diagnostics when needed:

```shell
npm install @syncfusion/ai-governance @syncfusion/ai-diagnostics
```

## Quick Start

In this example, we use the Azure OpenAI provider to demonstrate how to configure and run an agent using the Syncfusion AI SDK for TypeScript.

### Connect to Azure OpenAI

The SDK calls Azure OpenAI directly from a server-side Node.js process. Use environment variables for credentials; do not expose an Azure OpenAI API key in browser code or a public repository.

Set the following environment variables:

```text
AZURE_OPENAI_ENDPOINT=https://<resource-name>.openai.azure.com
AZURE_OPENAI_DEPLOYMENT=<your-chat-deployment-name>
AZURE_OPENAI_API_KEY=<your-api-key>
AZURE_OPENAI_API_VERSION=2024-10-21
```

Then create the provider and run an agent:

### Run a Tool-Calling Agent

```ts
import { jsonSchema, tool } from "@syncfusion/ai-contract";
import { SfRunner, isStepCount } from "@syncfusion/ai-core";
import { AzureOpenAIProvider } from "@syncfusion/ai-providers";

const getWeather = tool({
  name: "get_weather",
  description: "Get the current weather in a city",
  inputSchema: jsonSchema<{ city: string }>({
    type: "object",
    properties: {
      city: { type: "string" },
    },
    required: ["city"],
  }),
  execute: async ({ city }) => ({
    city,
    temperatureC: 21,
    sky: "sunny",
  }),
});

const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
const deploymentName = process.env.AZURE_OPENAI_DEPLOYMENT;
const apiKey = process.env.AZURE_OPENAI_API_KEY;

if (!endpoint || !deploymentName || !apiKey) {
  throw new Error(
    "Set AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_DEPLOYMENT, and AZURE_OPENAI_API_KEY.",
  );
}

const provider = new AzureOpenAIProvider({
  name: "azure",
  endpoint,
  deploymentName,
  apiKey,
  apiVersion: process.env.AZURE_OPENAI_API_VERSION ?? "2024-10-21",
});

const runner = new SfRunner({
  provider,
  instructions: "You are a helpful weather assistant.",
  tools: [getWeather],
  stopWhen: [isStepCount(5)],
});

const result = await runner.generate("What is the weather in Rome?");
console.log(result.text);
```

### Stream an Agent

```ts
const streaming = runner.stream("What is the weather in Rome?");

for await (const piece of streaming.textStream) {
  process.stdout.write(piece);
}

const finalResult = await streaming.result;
console.log(`\nCompleted in ${finalResult.steps.length} steps`);
```

### Generate Structured Data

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
        sky: { type: "string" },
      },
      required: ["city", "temperatureC", "sky"],
      additionalProperties: false,
    },
  }),
});

const result = await runner.generate("Return the weather in Paris.");
console.log(result.output);
```

### Test Without Network Calls

```ts
import { createDelegateProvider, SfRunner } from "@syncfusion/ai-core";

const provider = createDelegateProvider({
  complete: async () => ({
    text: "The weather is sunny.",
  }),
});

const runner = new SfRunner({ provider });
const result = await runner.generate("What is the weather?");

console.log(result.text);
```

## Models and Providers

Connect the same runner to a hosted or local model provider. Switching providers does not change the agent implementation. Azure OpenAI requires the deployed model name in `deploymentName`; `modelId` is optional and is not used as the Azure deployment name.

```ts
import {
  AzureOpenAIProvider,
  OpenAIProvider,
  OllamaProvider,
} from "@syncfusion/ai-providers";

const azure = new AzureOpenAIProvider({
  name: "azure",
  endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
  deploymentName: process.env.AZURE_OPENAI_DEPLOYMENT!,
  apiKey: process.env.AZURE_OPENAI_API_KEY!,
  apiVersion: process.env.AZURE_OPENAI_API_VERSION ?? "2024-10-21",
});

const openAI = new OpenAIProvider({
  name: "openai",
  modelId: "gpt-4o-mini",
  apiKey: process.env.OPENAI_API_KEY,
});

const local = new OllamaProvider({
  name: "ollama",
  modelId: "qwen2.5:1.5b",
  endpoint: "http://127.0.0.1:11434",
});
```

Supported provider classes include:

- `OpenAIProvider`
- `AzureOpenAIProvider`
- `AnthropicProvider`
- `GeminiProvider`
- `BedrockProvider`
- `OllamaProvider`
- `FoundryLocalProvider`

The provider package also includes embedding models and embedding helpers.

See the [Connecting AI Models guide](https://help.syncfusion.com/ai-sdk/typescript/ai-models/connecting-models) for setup details.

## Routing and Fallback

Use more than one provider and control the route order:

```ts
const runner = new SfRunner({
  providers: [azure, openAI, local],
  routing: {
    order: ["azure", "openai", "ollama"],
  },
});
```

## Governance

`@syncfusion/ai-governance` adds policy and safety controls for applications that execute tools or process sensitive content.

- Role-based tool authorization
- Human approval for sensitive tool calls
- Guardrails and prompt-injection screening
- PII detection and redaction
- Network and SQL safety checks
- Compliance audit sinks
- Optional external policy engine integration

```ts
import { ToolAuthorizationEnforcer } from "@syncfusion/ai-governance";

const runner = new SfRunner({
  provider,
  identity: {
    tenantId: "acme",
    userId: "alice",
    roles: new Set(["analyst"]),
    claims: {},
  },
  authorization: new ToolAuthorizationEnforcer([
    {
      toolName: "delete_records",
      requiredRoles: new Set(["admin"]),
    },
  ]),
  tools: [deleteRecords],
});
```

## Diagnostics and Evaluation

`@syncfusion/ai-diagnostics` helps teams inspect and evaluate agent behavior:

- Replay and score saved runs
- Evaluate tool calls and groundedness
- Detect PII leaks
- Estimate model cost
- Export OpenTelemetry spans
- View traces in a local HTML viewer or MCP trace server

## Package Overview

| Package | Purpose |
| --- | --- |
| [`@syncfusion/ai-contract`](./packages/ai-contract) | Shared types, run records, tools, JSON Schema, errors, and telemetry contracts |
| [`@syncfusion/ai-core`](./packages/ai-core) | Agent runner, routing, context, structured output, streaming, approvals, and run lifecycle |
| [`@syncfusion/ai-providers`](./packages/ai-providers) | OpenAI, Azure OpenAI, Anthropic, Gemini, Bedrock, Ollama, and Foundry Local providers |
| [`@syncfusion/ai-governance`](./packages/ai-governance) | Authorization, approvals, guardrails, PII, audit, SSRF, and SQL safety |
| [`@syncfusion/ai-diagnostics`](./packages/ai-diagnostics) | Evaluation, cost estimation, trace export, replay, and trace inspection |

## Documentation

- [AI SDK for TypeScript documentation](https://help.syncfusion.com/ai-sdk/typescript/)
- [Error codes](https://help.syncfusion.com/ai-sdk/typescript/reference/error-codes)
