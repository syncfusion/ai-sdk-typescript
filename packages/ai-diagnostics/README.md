# @syncfusion/ai-diagnostics

See and check agent runs, for the Syncfusion® AI SDK for TypeScript: replay saved runs, score them with evaluation packs, sample completed runs, estimate cost, export OpenTelemetry spans and inspect traces locally.

## Install

```bash
npm install @syncfusion/ai-core @syncfusion/ai-diagnostics
```

Requires Node.js 20 or later.

## Main features

- **Scorers:** `RunStatusSpanScorer`, `ToolCallEquivalenceScorer`, `GroundednessScorer`, `CitationAnchorScorer`, `PiiLeakAbsenceScorer`, `OnlineQualityScorer` (samples production runs).
- **Cost:** `ModelPricingTable` estimates cost per run from token counts.
- **OpenTelemetry:** `SfOtelExporter` exports spans; user text is not exported.
- **Local trace server:** `SfTraceServer` is an MCP server with `traces_list_runs`, `traces_get_run_detail`, `traces_get_context_report`, `traces_list_gaps` and `traces_summarize_cost_and_failures`.
- **CLI:** `syncfusion-ai-eval` scores runs, and `syncfusion-ai-eval trace` exports saved runs to an offline HTML viewer. Use `runSfEvalCli` from a script.

The guide walks through catching a regression: score a changed run against a baseline, export its spans, and browse both in the local trace server.
