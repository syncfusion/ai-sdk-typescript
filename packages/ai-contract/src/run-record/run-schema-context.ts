// A copy of contract/schema/run.schema.json without $schema and $id, for getRunRecordProblems.
// Generated; a test fails when it differs.
// Regenerate after a contract sync: node scripts/sync-contract-copies.mjs
import type { JsonSchema } from "./json-schema.js";

/**
 * The `$defs` of the run record schema that describe context, guardrail findings and UI.
 *
 * @see {@link JsonSchema}
 */
export const RUN_SCHEMA_CONTEXT_DEFS: Record<string, JsonSchema> = {
  "contextItemAudit": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "itemId",
      "sourceKind",
      "name",
      "tokenCount",
      "reason"
    ],
    "properties": {
      "itemId": {
        "type": "string",
        "minLength": 1
      },
      "sourceKind": {
        "enum": [
          "Control",
          "Conversation",
          "Document",
          "UserTenant",
          "Tool"
        ]
      },
      "name": {
        "type": "string",
        "minLength": 1
      },
      "tokenCount": {
        "type": "integer",
        "minimum": 0
      },
      "reason": {
        "enum": [
          "PinnedMention",
          "FocusedControl",
          "RankedFit",
          "CompactedHistory",
          "LowRelevance",
          "BudgetExceeded",
          "MaskedPii",
          "ExcludedByPolicy",
          "ConfidentialLocalOnly",
          "ProviderTimeout"
        ]
      },
      "score": {
        "type": "number",
        "minimum": 0,
        "maximum": 1000
      },
      "maskedFields": {
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1
        }
      }
    }
  },
  "contextReport": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "tokenBudget",
      "totalTokensUsed",
      "requiresLocalModel",
      "contextFingerprint",
      "included",
      "trimmed",
      "masked"
    ],
    "properties": {
      "tokenBudget": {
        "type": "integer",
        "minimum": 0
      },
      "totalTokensUsed": {
        "type": "integer",
        "minimum": 0
      },
      "requiresLocalModel": {
        "type": "boolean"
      },
      "contextFingerprint": {
        "type": "string",
        "pattern": "^[0-9a-f]{64}$"
      },
      "included": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/contextItemAudit"
        }
      },
      "trimmed": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/contextItemAudit"
        }
      },
      "masked": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/contextItemAudit"
        }
      }
    }
  },
  "guardrailFinding": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "ruleId",
      "category",
      "severity",
      "actionTaken",
      "description"
    ],
    "properties": {
      "ruleId": {
        "type": "string",
        "minLength": 1
      },
      "category": {
        "enum": [
          "PII",
          "Secret",
          "PromptInjection",
          "IndirectInjection",
          "MarkdownExfil",
          "SchemaInvalid"
        ]
      },
      "severity": {
        "enum": [
          "Low",
          "Medium",
          "High",
          "Critical"
        ]
      },
      "actionTaken": {
        "enum": [
          "Allow",
          "Mask",
          "Sanitize",
          "RequireApprovalOnTools",
          "BlockRun"
        ]
      },
      "description": {
        "type": "string",
        "minLength": 1
      }
    }
  },
  "uiDefinition": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "surfaceId",
      "version",
      "messages"
    ],
    "properties": {
      "surfaceId": {
        "type": "string",
        "minLength": 1
      },
      "version": {
        "type": "string",
        "minLength": 1
      },
      "renderTarget": {
        "enum": [
          "inline",
          "artifact"
        ]
      },
      "catalogPaletteId": {
        "type": "string",
        "minLength": 1
      },
      "messages": {
        "type": "array",
        "minItems": 1,
        "items": {
          "type": "object"
        }
      }
    }
  }
};
