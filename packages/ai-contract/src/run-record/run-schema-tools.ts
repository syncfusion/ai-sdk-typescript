// A copy of contract/schema/run.schema.json without $schema and $id, for getRunRecordProblems.
// Generated; a test fails when it differs.
// Regenerate after a contract sync: node scripts/sync-contract-copies.mjs
import type { JsonSchema } from "./json-schema.js";

/**
 * The `$defs` of the run record schema that describe tools and approvals.
 *
 * @see {@link JsonSchema}
 */
export const RUN_SCHEMA_TOOLS_DEFS: Record<string, JsonSchema> = {
  "tool": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "name",
      "description",
      "inputSchema"
    ],
    "properties": {
      "name": {
        "type": "string",
        "minLength": 1
      },
      "description": {
        "type": "string"
      },
      "inputSchema": {
        "type": "object"
      },
      "requiresApproval": {
        "type": "boolean"
      },
      "kind": {
        "enum": [
          "general",
          "knowledge-retrieval",
          "control-action",
          "dynamic"
        ]
      },
      "controlId": {
        "type": "string",
        "minLength": 1
      },
      "mutability": {
        "enum": [
          "ReadOnly",
          "ViewStateMutation",
          "DataMutation",
          "ExternalExport"
        ]
      },
      "toolReversibility": {
        "enum": [
          "compensatable",
          "irreversible-external"
        ]
      },
      "compensatingToolName": {
        "type": "string",
        "minLength": 1
      },
      "strictToolInputs": {
        "type": "boolean",
        "description": "Default true. When false, the runner does not check this tool's arguments against inputSchema."
      }
    }
  },
  "approvalHunk": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "hunkId",
      "accepted"
    ],
    "properties": {
      "hunkId": {
        "type": "string",
        "minLength": 1
      },
      "accepted": {
        "type": "boolean"
      },
      "label": {
        "type": "string",
        "minLength": 1
      }
    }
  },
  "approval": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "toolCallId",
      "toolName",
      "result"
    ],
    "properties": {
      "toolCallId": {
        "type": "string",
        "minLength": 1
      },
      "toolName": {
        "type": "string",
        "minLength": 1
      },
      "result": {
        "enum": [
          "approved",
          "denied"
        ]
      },
      "expectedBaseStateHash": {
        "type": "string",
        "minLength": 1
      },
      "toolReversibility": {
        "enum": [
          "compensatable",
          "irreversible-external"
        ]
      },
      "compensatingToolName": {
        "type": "string",
        "minLength": 1
      },
      "editedInput": {},
      "denialReason": {
        "type": "string",
        "minLength": 1
      },
      "hunks": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/approvalHunk"
        }
      },
      "reason": {
        "enum": [
          "low_confidence"
        ]
      },
      "confidence": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      },
      "documentId": {
        "type": "string",
        "minLength": 1
      }
    }
  },
  "pendingApproval": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "requestId",
      "toolCallId",
      "toolName"
    ],
    "properties": {
      "requestId": {
        "type": "string",
        "minLength": 1
      },
      "toolCallId": {
        "type": "string",
        "minLength": 1
      },
      "toolName": {
        "type": "string",
        "minLength": 1
      },
      "input": {},
      "expectedBaseStateHash": {
        "type": "string",
        "minLength": 1
      },
      "toolReversibility": {
        "enum": [
          "compensatable",
          "irreversible-external"
        ]
      },
      "compensatingToolName": {
        "type": "string",
        "minLength": 1
      },
      "reason": {
        "enum": [
          "low_confidence",
          "approval_policy"
        ]
      },
      "confidence": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      },
      "documentId": {
        "type": "string",
        "minLength": 1
      }
    }
  }
};
