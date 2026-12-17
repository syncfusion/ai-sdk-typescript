// A copy of contract/schema/run.schema.json without $schema and $id, for getRunRecordProblems.
// Generated; a test fails when it differs.
// Regenerate after a contract sync: node scripts/sync-contract-copies.mjs
import type { JsonSchema } from "./json-schema.js";

/**
 * The `$defs` of the run record schema that describe messages, citations and outcomes.
 *
 * @see {@link JsonSchema}
 */
export const RUN_SCHEMA_CONVERSATION_DEFS: Record<string, JsonSchema> = {
  "outcomeRecord": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "state"
    ],
    "properties": {
      "state": {
        "enum": [
          "resolved",
          "assisted",
          "escalated"
        ]
      },
      "qualityScore": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      }
    }
  },
  "documentPageAnchor": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "documentId",
      "pageNumber"
    ],
    "properties": {
      "documentId": {
        "type": "string",
        "minLength": 1
      },
      "pageNumber": {
        "type": "integer",
        "minimum": 1
      },
      "boundingBox": {
        "type": "array",
        "minItems": 4,
        "maxItems": 4,
        "items": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        }
      },
      "sectionId": {
        "type": "string",
        "minLength": 1
      },
      "tableCellRef": {
        "type": "string",
        "minLength": 1
      },
      "polygonPoints": {
        "type": "array",
        "items": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        }
      },
      "secondaryAnchors": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/documentPageAnchor"
        }
      }
    }
  },
  "citationSource": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "citationId",
      "index",
      "title"
    ],
    "properties": {
      "citationId": {
        "type": "string",
        "minLength": 1
      },
      "index": {
        "type": "integer",
        "minimum": 1
      },
      "title": {
        "type": "string",
        "minLength": 1
      },
      "snippet": {
        "type": "string"
      },
      "uri": {
        "type": "string",
        "minLength": 1
      },
      "anchor": {
        "$ref": "#/$defs/documentPageAnchor"
      },
      "score": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      }
    }
  },
  "message": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "role"
    ],
    "properties": {
      "role": {
        "enum": [
          "user",
          "assistant",
          "tool"
        ]
      },
      "text": {
        "type": "string"
      },
      "reasoning": {
        "type": "string",
        "minLength": 1
      },
      "citations": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/citationSource"
        }
      },
      "partial": {
        "type": "boolean"
      },
      "toolCallId": {
        "type": "string",
        "minLength": 1
      },
      "toolName": {
        "type": "string",
        "minLength": 1
      },
      "failed": {
        "type": "boolean"
      }
    }
  }
};
