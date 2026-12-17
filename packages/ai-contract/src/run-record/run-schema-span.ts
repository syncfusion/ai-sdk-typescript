// A copy of contract/schema/run.schema.json without $schema and $id, for getRunRecordProblems.
// Generated; a test fails when it differs.
// Regenerate after a contract sync: node scripts/sync-contract-copies.mjs
import type { JsonSchema } from "./json-schema.js";

/**
 * The `$defs` of the run record schema that describe spans.
 *
 * @see {@link JsonSchema}
 */
export const RUN_SCHEMA_SPAN_DEFS: Record<string, JsonSchema> = {
  "span": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "kind",
      "startOffset",
      "state"
    ],
    "properties": {
      "kind": {
        "enum": [
          "model",
          "tool",
          "approval",
          "cache-hit",
          "cache-miss",
          "sandbox",
          "skill",
          "guardrail",
          "context",
          "router",
          "subagent",
          "verification"
        ]
      },
      "startOffset": {
        "type": "number",
        "minimum": 0
      },
      "state": {
        "enum": [
          "ok",
          "error",
          "cancelled"
        ]
      },
      "toolName": {
        "type": "string",
        "minLength": 1
      },
      "provider": {
        "type": "string",
        "minLength": 1
      },
      "modelId": {
        "type": "string",
        "minLength": 1
      },
      "sessionId": {
        "type": "string",
        "minLength": 1
      },
      "startMs": {
        "type": "number",
        "minimum": 0,
        "description": "Milliseconds from the run start to when this span's operation began. Written only when the runner is given a clock; omitted otherwise. Unlike startOffset (an ordinal), it is a time and spans may overlap."
      },
      "durationMs": {
        "type": "number",
        "minimum": 0
      },
      "exitCode": {
        "type": "integer"
      },
      "includedTokens": {
        "type": "integer",
        "minimum": 0
      },
      "trimmedTokens": {
        "type": "integer",
        "minimum": 0
      },
      "maskedCount": {
        "type": "integer",
        "minimum": 0
      },
      "attributes": {
        "type": "object",
        "additionalProperties": {
          "type": "string"
        }
      },
      "sourceRunId": {
        "type": "string",
        "minLength": 1
      },
      "tokenCounts": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "input": {
            "type": "integer",
            "minimum": 0
          },
          "output": {
            "type": "integer",
            "minimum": 0
          },
          "cachedInput": {
            "type": "integer",
            "minimum": 0
          },
          "cacheWriteInput": {
            "type": "integer",
            "minimum": 0
          },
          "reasoningOutput": {
            "type": "integer",
            "minimum": 0
          }
        }
      },
      "finishReason": {
        "enum": [
          "stop",
          "length",
          "tool_calls",
          "content_filter",
          "error",
          "other"
        ],
        "description": "RG-08: why the model call stopped, normalized. Model spans only."
      },
      "rawFinishReason": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "RG-08: the provider's native finish reason. Model spans only."
      }
    },
    "allOf": [
      {
        "if": {
          "properties": {
            "kind": {
              "const": "sandbox"
            }
          },
          "required": [
            "kind"
          ]
        },
        "then": {
          "properties": {
            "provider": {},
            "sessionId": {},
            "durationMs": {}
          },
          "required": [
            "provider",
            "sessionId",
            "durationMs"
          ]
        }
      },
      {
        "if": {
          "properties": {
            "kind": {
              "const": "context"
            }
          },
          "required": [
            "kind"
          ]
        },
        "then": {
          "properties": {
            "durationMs": {},
            "includedTokens": {},
            "trimmedTokens": {},
            "maskedCount": {}
          },
          "required": [
            "durationMs",
            "includedTokens",
            "trimmedTokens",
            "maskedCount"
          ]
        }
      },
      {
        "if": {
          "properties": {
            "kind": {
              "const": "router"
            }
          },
          "required": [
            "kind"
          ]
        },
        "then": {
          "properties": {
            "provider": {},
            "modelId": {}
          },
          "required": [
            "provider",
            "modelId"
          ]
        }
      },
      {
        "if": {
          "properties": {
            "kind": {
              "const": "skill"
            }
          },
          "required": [
            "kind"
          ]
        },
        "then": {
          "properties": {
            "toolName": {}
          },
          "required": [
            "toolName"
          ]
        }
      },
      {
        "if": {
          "properties": {
            "kind": {
              "enum": [
                "tool",
                "approval",
                "cache-hit",
                "cache-miss",
                "sandbox",
                "skill",
                "guardrail",
                "context",
                "router",
                "subagent",
                "verification"
              ]
            }
          },
          "required": [
            "kind"
          ]
        },
        "then": {
          "properties": {
            "finishReason": {
              "const": null
            },
            "rawFinishReason": {
              "const": null
            }
          }
        }
      }
    ]
  }
};
