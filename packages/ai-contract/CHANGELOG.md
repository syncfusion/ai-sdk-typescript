# Changelog

## Unreleased

Essential Studio 2026 Volume 4 introduces the Syncfusion AI SDK for building AI assistants in TypeScript apps. `@syncfusion/ai-contract` is the shared foundation that the other packages build on.

* Run records. One `RunRecord` shape, with messages, spans, usage and error codes, shared by the runtime, the tests and the tools.
* Tool declarations. Describe a tool with `tool()` and an input schema, and mark it as needing approval for sensitive actions.
* Model types. The request and turn types that every provider implements.
* Governance types. Tenant identity, tool authorization, PII and guardrail pipeline types, and the context report.
* Telemetry names. OpenTelemetry span names, attributes, and the pricing table type.

## 36.1.28

First public release of @syncfusion/ai-contract.
