# Changelog

## Unreleased

Essential Studio 2026 Volume 4 introduces the Syncfusion AI SDK for building AI assistants in TypeScript apps. `@syncfusion/ai-core` is the agent runtime.

* Tool calling and approvals. `SfRunner` validates tool inputs and pauses a run so reviewers can approve, edit, or decline sensitive actions.
* Streaming and JSON output. Stream replies and preview partial JSON. The runner validates the final output against a schema and can request one repair.
* Routing and failover. Set model routing rules, timeouts, and token budgets. Retry eligible failures or switch to a configured backup before output starts streaming.
* Context and history. Resolve context items with masking and sliding-window compaction, and keep conversation threads in a store.
* Generative UI. Render model-generated A2UI v0.9 cards, tables, and forms using components your app supports.

## 36.1.28

First public release of @syncfusion/ai-core.
