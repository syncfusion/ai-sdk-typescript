# @syncfusion/ai-diagnostics

Evaluation and observability tools for the Syncfusion AI SDK for TypeScript. Replay saved runs, score agent behavior, estimate model cost, export OpenTelemetry spans, build an offline trace viewer, and inspect traces through a local MCP server.

## Installation

```shell
npm install @syncfusion/ai-core @syncfusion/ai-diagnostics
```

Requires Node.js 20 or later.

## Replay and Evaluate

Replay a stored run and score the regenerated run:

```ts
import type { RunRecord } from "@syncfusion/ai-contract";
import { createDelegateProvider, SfRunner } from "@syncfusion/ai-core";
import {
  replayWithScorers,
  EVAL_PACKS,
} from "@syncfusion/ai-diagnostics";

const provider = createDelegateProvider({
  name: "refund-test",
  modelId: "refund-model",
  complete: async () => ({
    text: "Order 123 was refunded.",
  }),
});

const coreRunner = new SfRunner({
  provider,
  instructions: "Answer refund requests concisely.",
});

// Diagnostics expects runner.run(prompt, context) and a RunRecord result.
// Wrap SfRunner because generate() returns RunResult, not RunRecord.
const runner = {
  run: async (
    prompt: string,
    context: { sourceRunId: string },
  ): Promise<RunRecord> => {
    const result = await coreRunner.generate(prompt, {
      id: `replay-${context.sourceRunId}`,
      runner: {
        id: "refund-example-runner",
        kind: "syncfusion-runner",
      },
    });

    return result.record;
  },
};

const recordedRun: RunRecord = {
  schemaVersion: 1,
  id: "run-123",
  runner: {
    id: "refund-example-runner",
    kind: "syncfusion-runner",
  },
  startedAt: "2026-12-18T08:00:00.000Z",
  status: "completed",
  messages: [
    {
      role: "user",
      text: "Refund order 123",
    },
    {
      role: "assistant",
      text: "Order 123 was refunded.",
    },
  ],
  spans: [],
};

const report = await replayWithScorers(
  recordedRun,
  runner,
  EVAL_PACKS["control-mutation"],
);

console.log(report.passed, report.scores);
```

Individual scorers include:

- `RunStatusSpanScorer`
- `ToolCallEquivalenceScorer`
- `GroundednessScorer`
- `CitationAnchorScorer`
- `PiiLeakAbsenceScorer`
- `A2UiPaletteComplianceScorer`
- `EvalCriteriaJudge`
- `OnlineQualityScorer`

## Replay a Single Run

```ts
import { replay } from "@syncfusion/ai-diagnostics";

await replay(recordedRun, runner, (produced) =>
  produced.status === "completed"
);
```

## Cost and OpenTelemetry

`ModelPricingTable` estimates cost from token counts. `SfOtelExporter` exports run and tool spans to an OpenTelemetry endpoint.

```ts
import {
  ModelPricingTable,
  SfOtelExporter,
} from "@syncfusion/ai-diagnostics";

const pricing = new ModelPricingTable();
const exporter = new SfOtelExporter();
```

## Trace Viewer

```ts
import {
  buildTraceExport,
  renderTraceViewer,
} from "@syncfusion/ai-diagnostics";
```

Use `SfTraceServer` to expose local MCP tools for listing runs, retrieving run details and context reports, finding gaps, and summarizing cost and failures.

## Trace CLI

```shell
syncfusion-ai-eval trace --runs ./runs --out trace.html
```

CLI options:

- `--runs <file|dir>`: Run record JSON file or directory
- `--out <file>`: Output HTML file, default `trace.html`
- `--no-open`: Do not open the browser
- `--no-redact`: Export without trace redaction

By default, exporting a trace requires `@syncfusion/ai-governance` and redacts run data. Use `--no-redact` only when the generated trace is allowed to contain prompts and tool data in full.

For script use, call `runSfEvalCli()` or `runSfEvalCli` from `@syncfusion/ai-diagnostics`.

## Related Packages

- [AI Contract](../ai-contract)
- [AI Core](../ai-core)
- [AI Governance](../ai-governance)
- [AI Providers](../ai-providers)
