# @syncfusion/ai-contract

The shared types of the Syncfusion® AI SDK for TypeScript: run records, messages, typed tools, JSON patches, feedback records and the `run.schema.json` they validate against. Every other `@syncfusion/ai-*` package builds on it.

## Install

```bash
npm install @syncfusion/ai-contract
```

Requires Node.js 20 or later.

## Define a typed tool

```ts
import { jsonSchema, tool } from "@syncfusion/ai-contract";

const weather = tool({
  name: "get_weather",
  description: "Weather for a city.",
  inputSchema: jsonSchema<{ city: string; unit?: "c" | "f" }>({
    type: "object",
    properties: { city: { type: "string" }, unit: { type: "string", enum: ["c", "f"] } },
    required: ["city"],
  }),
  execute: ({ city }) => `Sunny in ${city}`, // city is typed
});
```

`inputSchema` can also be a Standard Schema validator (Zod 3.24 or later and others). Pass the tool to the runner as `tools: [weather]`, or as a tool set `tools: { weather }` where the key names the tool.

## What it gives you

- **Run records:** `RunRecord`, `RunMessage` and the run update events, validated by `run.schema.json`.
- **Tools:** `tool()`, `jsonSchema()`, `ToolDeclaration`, approval and reversibility fields.
- **Provider model type:** `AIProvider`, the one interface `SfRunner` and the provider classes share.
- **Errors:** `AI_ERROR_CODES` and typed SDK errors.
- **Telemetry control:** `Telemetry.disable()` turns off the anonymous development-time usage events (seven events, sent only when `NODE_ENV` is `development`, never with prompts, tool names, model ids, endpoints or keys). Call it before first use.
