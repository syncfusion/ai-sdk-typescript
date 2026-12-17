// Coded SDK errors. Every code is listed in contract/schema/error-codes.json;
// a test fails when source throws a code that is missing there.

/**
 * The error codes the SDK can throw, from `contract/schema/error-codes.json`.
 *
 * @see {@link AIErrorCode}
 */
export const AI_ERROR_CODES = Object.freeze([
  "provider.credentials_missing",
  "provider.auth_rejected",
  "provider.rate_limited",
  "provider.model_not_found",
  "provider.unreachable",
  "provider.kind_unknown",
  "provider.gateway_string_blocked",
  "proxy.client_key_forbidden",
  "tool.schema_invalid",
  "tool.handler_failed",
  "proxy.request_too_large",
  "proxy.input_too_long",
  "proxy.rate_limited",
  "proxy.too_many_concurrent_runs",
  "runner.input_too_long",
  "runner.token_budget_exceeded",
  "guardrail.not_evaluated",
  "eval.pack_unknown",
  "pricing.invalid",
  "tool.input_invalid",
  "tool.schema_unsupported_keyword",
  "provider.stream_malformed",
  "structured.partial_not_allowed",
  "runner.instructions_failed",
  "provider.server_error",
  "provider.content_filtered",
  "provider.context_length_exceeded",
  "provider.invalid_request",
  "runner.timeout",
  "runner.policy_blocked",
  "runner.quota_exceeded",
  "runner.verification_failed",
  "runner.interrupted",
  "runner.step_hook_failed",
  "runner.context_invalid",
  "runner.aborted",
  "provider.timeout",
  "provider.stream_timeout",
  "provider.call_failed",
  "tool.timeout",
  "tool.denied",
  "tool.not_found",
  "tool.duplicate_name",
  "structured.output_invalid",
  "runner.provider_config_invalid",
  "tool.invalid_name",
  "provider.not_registered",
  "thread.store_missing",
  "structured.invalid_schema",
] as const);

/**
 * A code from {@link AI_ERROR_CODES}.
 *
 * @see {@link AI_ERROR_CODES}
 * @see {@link getAIErrorDocsPath}
 * @see {@link AIErrorOptions}
 */
export type AIErrorCode = (typeof AI_ERROR_CODES)[number];
