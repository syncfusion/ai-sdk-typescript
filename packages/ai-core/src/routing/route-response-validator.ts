/** Checks a provider response before it is accepted. */
import type { RouteResponseValidationInput } from "./route-types.js";

/**
 * Checks that a model's answer is usable, so the router can tell a real answer from a broken one.
 *
 * @example
 * ```js
 * RouteResponseValidator.validate({ content: "", finishReason: "stop" }); // { isValid: false,
 *   failureReason: "empty_response" }
 * ```
 * @see {@link SfRunner}
 */
export class RouteResponseValidator {
  /**
   * Tells whether a stream can still move to another deployment.
   *
   * @param {boolean} firstByteSent Whether any part of the answer was already sent to the caller.
   * @returns {boolean} `true` only when nothing was sent yet.
   * @see {@link SfRunner}
   */
  static canFailoverStream(firstByteSent: boolean) {
    return !firstByteSent;
  }

  /**
   * Validates an answer.
   *
   * An answer fails when it is empty, when it stopped on the length limit after only a few tokens,
   * or
   * when JSON was required and it is not valid JSON or lacks a required property.
   *
   * @param {object} [options]
   * @param {string | null} [options.content] The text of the answer.
   * @param {string | null} [options.toolCallsJson] The tool calls, as JSON. An answer with tool
   * calls is not empty.
   * @param {string | null} [options.finishReason] Why the model stopped.
   * @param {number | null} [options.maxTokens] The output limit that was set.
   * @param {number | null} [options.completionTokens] The tokens in the answer.
   * @param {boolean} [options.requiresJson=false] Require valid JSON.
   * @param {string[] | null} [options.requiredJsonProperties] Properties the JSON answer must have.
   * @returns {{isValid: boolean, failureReason: string | null}} The result. `failureReason` is one
   * of `empty_response`, `unexpected_length`, `invalid_json` or `schema_mismatch`.
   * @see {@link SfRunner}
   */
  static validate({
    content = null,
    toolCallsJson = null,
    finishReason = null,
    maxTokens = null,
    completionTokens = null,
    isJsonRequired: requiresJson = false,
    requiredJsonProperties = null,
  }: RouteResponseValidationInput = {}): { isValid: true; failureReason: null } | { isValid: false; failureReason: string } {
    if ((!content || !String(content).trim()) && (!toolCallsJson || !String(toolCallsJson).trim())) {
      const normFinish = String(finishReason ?? "").toLowerCase();
      if (normFinish !== "length" && normFinish !== "content_filter") {
        return { isValid: false, failureReason: "empty_response" };
      }
    }

    if (
      String(finishReason ?? "").toLowerCase() === "length" &&
      maxTokens !== null &&
      maxTokens > 0 &&
      completionTokens !== null &&
      completionTokens < Math.max(1, Math.floor(maxTokens / 10))
    ) {
      return { isValid: false, failureReason: "unexpected_length" };
    }

    if (requiresJson || (Array.isArray(requiredJsonProperties) && requiredJsonProperties.length > 0)) {
      if (!content || !String(content).trim()) {
        return { isValid: false, failureReason: "invalid_json" };
      }
      try {
        const parsed = JSON.parse(content);
        if (Array.isArray(requiredJsonProperties) && requiredJsonProperties.length > 0) {
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return { isValid: false, failureReason: "schema_mismatch" };
          }
          for (const req of requiredJsonProperties) {
            if (!Object.prototype.hasOwnProperty.call(parsed, req)) {
              return { isValid: false, failureReason: "schema_mismatch" };
            }
          }
        }
      } catch {
        return { isValid: false, failureReason: "invalid_json" };
      }
    }

    return { isValid: true, failureReason: null };
  }
}
