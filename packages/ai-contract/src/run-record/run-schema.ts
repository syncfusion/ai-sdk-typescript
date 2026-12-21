// A copy of contract/schema/run.schema.json without $schema and $id, for getRunRecordProblems.
// Generated; a test fails when it differs.
// Regenerate after a contract sync: node scripts/sync-contract-copies.mjs
import { RUN_SCHEMA_CONVERSATION_DEFS } from "./run-schema-conversation.js";
import { RUN_SCHEMA_TOOLS_DEFS } from "./run-schema-tools.js";
import { RUN_SCHEMA_CONTEXT_DEFS } from "./run-schema-context.js";
import { RUN_SCHEMA_SPAN_DEFS } from "./run-schema-span.js";
import type { JsonSchema } from "./json-schema.js";

/**
 * The run record schema that {@link getRunRecordProblems} checks against.
 *
 * @see {@link JsonSchema}
 */
export const RUN_SCHEMA: JsonSchema = {
  "title": "Syncfusion AI SDK run",
  "description": "Versioned contract for a chat turn, a scheduled execution, and an eval replay. Schema version 1.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "schemaVersion",
    "id",
    "runner",
    "startedAt",
    "status",
    "messages",
    "spans"
  ],
  "allOf": [
    {
      "if": {
        "properties": {
          "suggestions": {}
        },
        "required": [
          "suggestions"
        ]
      },
      "then": {
        "properties": {
          "status": {
            "const": "completed"
          }
        }
      }
    },
    {
      "if": {
        "properties": {
          "failureReason": {}
        },
        "required": [
          "failureReason"
        ]
      },
      "then": {
        "properties": {
          "status": {
            "const": "failed"
          }
        }
      }
    },
    {
      "if": {
        "properties": {
          "error": {}
        },
        "required": [
          "error"
        ]
      },
      "then": {
        "properties": {
          "status": {
            "const": "failed"
          }
        }
      }
    }
  ],
  "properties": {
    "schemaVersion": {
      "const": 1
    },
    "id": {
      "type": "string",
      "minLength": 1
    },
    "runner": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "kind": {
          "enum": [
            "maf-adapter",
            "syncfusion-runner",
            "ag-ui-adapter",
            "semantic-kernel-adapter",
            "autogen-adapter",
            "langgraph-adapter",
            "llamaindex-adapter",
            "mastra-adapter"
          ]
        }
      }
    },
    "startedAt": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$"
    },
    "status": {
      "enum": [
        "running",
        "completed",
        "failed",
        "cancelled"
      ]
    },
    "failureReason": {
      "enum": [
        "model_error",
        "tool_error",
        "timeout",
        "schema_invalid",
        "quota_exceeded",
        "policy_blocked",
        "verification_failed",
        "interrupted"
      ]
    },
    "error": {
      "type": "object",
      "description": "Why a failed run failed. Present only when status is failed.",
      "additionalProperties": false,
      "required": [
        "code",
        "message"
      ],
      "properties": {
        "code": {
          "type": "string",
          "minLength": 1
        },
        "message": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "statusCode": {
          "type": "integer",
          "minimum": 100,
          "maximum": 599
        },
        "retryable": {
          "type": "boolean"
        }
      }
    },
    "contextFingerprint": {
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "attributes": {
      "type": "object",
      "additionalProperties": {
        "type": "string"
      }
    },
    "contextReport": {
      "$ref": "#/$defs/contextReport"
    },
    "guardrailFindings": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/guardrailFinding"
      }
    },
    "sourceRunId": {
      "type": "string",
      "minLength": 1
    },
    "threadId": {
      "type": "string",
      "minLength": 1
    },
    "tenantId": {
      "type": "string",
      "minLength": 1
    },
    "userId": {
      "type": "string",
      "minLength": 1
    },
    "sessionId": {
      "type": "string",
      "minLength": 1
    },
    "scope": {
      "type": "string",
      "minLength": 1
    },
    "holdsFullTranscript": {
      "type": "boolean",
      "description": "When true, indicates this run contains the full accumulated conversation transcript, not just the latest turn. Used to optimize history assembly: if set, this run's messages can be used directly instead of concatenating with prior runs."
    },
    "pausedAt": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$",
      "description": "ISO 8601 timestamp when run entered PAUSED state, awaiting tool approval. Set only when status=paused or when a run was paused and later transitioned to another state."
    },
    "expiresAt": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$",
      "description": "ISO 8601 timestamp when paused run approval expires (TTL). If now > expiresAt, run should be marked failed with failureReason=timeout during sweep."
    },
    "pauseReason": {
      "enum": [
        "approval_required",
        "manual"
      ],
      "description": "Reason why run entered paused state. approval_required: waiting for tool to be approved by external system. manual: explicitly paused by user or system."
    },
    "lastSequenceNumber": {
      "type": "integer",
      "minimum": 0
    },
    "messages": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/message"
      }
    },
    "approvals": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/approval"
      }
    },
    "pendingApprovals": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/pendingApproval"
      }
    },
    "spans": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/span"
      }
    },
    "uiDefinitions": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/uiDefinition"
      }
    },
    "outcome": {
      "$ref": "#/$defs/outcomeRecord"
    },
    "suggestions": {
      "type": "array",
      "description": "Follow-up prompts the model proposed after the final answer (SPEC-01 D21). Present only on a completed run whose runner was asked for them; absent otherwise.",
      "minItems": 1,
      "maxItems": 10,
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      }
    }
  },
  "$defs": {
    ...RUN_SCHEMA_CONVERSATION_DEFS,
    ...RUN_SCHEMA_TOOLS_DEFS,
    ...RUN_SCHEMA_CONTEXT_DEFS,
    ...RUN_SCHEMA_SPAN_DEFS,
  },
};
