# @syncfusion/ai-contract

The shared contract for the Syncfusion AI SDK for TypeScript. It defines typed tools, model requests, run records, provider metadata, structured schemas, run events, governance types, and telemetry types used across the SDK.

## Installation

```shell
npm install @syncfusion/ai-contract
```

Requires Node.js 20 or later.

## Define a Typed Tool

```ts
import { jsonSchema, tool } from "@syncfusion/ai-contract";

const weather = tool({
  name: "get_weather",
  description: "Get the weather for a city",
  inputSchema: jsonSchema<{ city: string; unit?: "c" | "f" }>({
    type: "object",
    properties: {
      city: { type: "string" },
      unit: { type: "string", enum: ["c", "f"] },
    },
    required: ["city"],
  }),
  execute: async ({ city, unit = "c" }) => ({
    city,
    unit,
    temperature: 21,
  }),
});
```

`inputSchema` accepts JSON Schema nodes or Standard Schema validators such as Zod. Pass tools as an array or named tool set:

```ts
tools: [weather]
tools: { weather }
```

## Main Features

- **Tools:** `tool()`, `jsonSchema()`, Standard Schema conversion, approval fields, reversibility metadata, and typed execution results.
- **Run records:** `RunRecord`, `RunMessage`, run events, run spans, steps, usage, outcomes, and JSON patch operations.
- **Provider contracts:** `AIProvider`, model requests and responses, provider options, model metadata, and token counts.
- **Structured models:** schema nodes, output metadata, citations, feedback reasons, and UI definitions.
- **Governance types:** tenant identity, guardrail findings, PII types, context reports, and tool authorization policies.
- **Errors:** `AIError`, `AI_ERROR_CODES`, credential redaction, and documentation URLs.
- **Telemetry:** OpenTelemetry names and attributes, pricing, telemetry control, and anonymous development-time event helpers.

## Package Role

`@syncfusion/ai-contract` is the foundation package. Other SDK packages consume these types but do not require it to be replaced when switching model providers.

- [AI Core](../ai-core)
- [AI Providers](../ai-providers)
- [AI Governance](../ai-governance)
- [AI Diagnostics](../ai-diagnostics)
