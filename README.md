# Install and quick start

## Requirements

Node.js 20 or later. The packages are ES modules. Browser bundles are not a supported target in this release.

## Install

```bash
npm install @syncfusion/ai-contract @syncfusion/ai-core @syncfusion/ai-providers
```

Add `@syncfusion/ai-governance` for guardrails and tool authorization, and `@syncfusion/ai-diagnostics` for trace export and evaluation.

## Run an agent

This agent calls one tool. It needs a local Ollama server; replace the provider settings to use another model.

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

const ollama = new OllamaProvider({ name: "ollama", modelId: "qwen2.5:1.5b", endpoint: "http://127.0.0.1:11434" });

const runner = new SfRunner({
  provider: ollama,
  instructions: "You answer weather questions. Use the get_weather tool.",
  tools: [getWeather],
  stopWhen: [isStepCount(5)],
});

const result = await runner.generate("What is the weather in Rome?");
console.log(result.text);
```

## Next steps

- Package guides: <https://help.syncfusion.com/ai-sdk/typescript/>
- Errors carry a `docsUrl` that links to <https://help.syncfusion.com/ai-sdk/typescript/reference/error-codes>.
